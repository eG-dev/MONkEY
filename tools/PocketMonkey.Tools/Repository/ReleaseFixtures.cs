using System.Text.Json;
using System.Text.Json.Nodes;
using static PocketMonkey.Tools.Repository.WorkflowChecks;

namespace PocketMonkey.Tools.Repository;

internal static class ReleaseFixtures
{
    internal static void Check(JsonNode release, Action<string, bool> execute)
    {
        var tag = Value(release, "jobs.identity.steps.tag_rules.run");
        const string rules = """
            gh() {
              if [[ "$2" == --paginate ]]; then
                echo '[[{"id":123,"target":"tag","enforcement":"active"}]]'
              else
                echo '{"conditions":{"ref_name":{"include":["refs/tags/v*"],"exclude":[]}},"rules":[{"type":"creation"},{"type":"update"},{"type":"deletion"}]}'
              fi
            }
            """;
        execute(rules + "\n" + tag, true);

        foreach (var missing in new[] { "creation", "update", "deletion", "refs/tags/v*" })
        {
            execute(rules.Replace(missing, "other") + "\n" + tag, false);
        }

        execute(rules.Replace("[]", "[\"refs/tags/v1*\"]") + "\n" + tag, false);

        var draft = Value(release, "jobs.draft.steps.0.run");
        const string draftMock = """
            gh() {
              if [[ "$1" == api ]]; then echo "$RELEASES"
              elif [[ "$1 $2" == 'release create' ]]; then printf '%s\n' "$@" >created
              else return 1; fi
            }
            RELEASE_TAG=v1.0.0 PREVIOUS_TAG=v0.9.0
            rm -f created
            """;

        foreach (var prerelease in new[] { "true", "false" })
        {
            var script = draftMock + $"\nPRERELEASE={prerelease}\n";
            execute(script + "RELEASES='[[]]'\n" + draft + "\ngrep -Fx v0.9.0 created\n" +
                (prerelease == "true" ? "grep -Fx -- --prerelease created" : "! grep -Fx -- --prerelease created"), true);
            var existing = "RELEASES='[[{\"tag_name\":\"v1.0.0\",\"draft\":true,\"prerelease\":" + prerelease + "}]]'\n";
            execute(script + existing + draft + "\ntest ! -e created", true);
            execute(script + existing.Replace("\"draft\":true", "\"draft\":false") + draft, false);
            execute(script + existing + $"PRERELEASE={(prerelease == "true" ? "false" : "true")}\n" + draft, false);
        }

        var access = Value(release, "jobs.publish.steps.access.run");
        const string approval = """
            curl() { return 0; }
            gh() {
              case "$2" in
                */environments/release) echo true ;;
                */approvals) echo '[{"state":"approved","environments":[{"name":"Release"}],"comment":"Reviewed"}]' ;;
                view) echo '{"isDraft":true,"isPrerelease":false}' ;;
                *) return 1 ;;
              esac
            }
            ARTIFACT_ID=1 BUNDLE_DIGEST=$(printf '%064d' 0) BUNDLE_ATTEMPT=1 PRERELEASE=false
            """;
        execute(approval + "\n" + access, true);
        execute(approval.Replace("approved", "rejected") + "\n" + access, false);
        execute(approval.Replace("BUNDLE_ATTEMPT=1", "BUNDLE_ATTEMPT=2") + "\n" + access, false);
        execute(approval.Replace("return 0", "return 22") + "\n" + access, false);

        CheckAliases(Value(release, "jobs.publish.steps.aliases.run"), execute);
        CheckManifests(Value(release, "jobs.publish.steps.push.run"), execute);
    }

    private static void CheckAliases(string aliases, Action<string, bool> execute)
    {
        const string mock = """
            function docker() {
              case "$1" in
                login|logout|tag) return 0 ;;
                push) alias=${2##*:}; printf '%s\n' "$alias" >> pushes; touch "pushed-$alias" ;;
                *) return 1 ;;
              esac
            }
            function curl() {
              local output= headers= url= version= digest= status=200 follow=false
              while test "$#" -gt 0; do
                case "$1" in
                  --output) output=$2; shift 2 ;;
                  --dump-header) headers=$2; shift 2 ;;
                  --location|-L) follow=true; shift ;;
                  --write-out|--header|--user) shift 2 ;;
                  http*) url=$1; shift ;;
                  *) shift ;;
                esac
              done
              case "$url" in
                *ghcr.io/token*) printf '{"token":"fixture"}' ;;
                */blobs/*)
                  # GHCR returns an empty 307 response before serving the config.
                  if ! "$follow"; then return 0; fi
                  jq -nc --arg v "$(cat active-version)" '{config:{Labels:{"org.opencontainers.image.version":$v}}}' ;;
                */manifests/*)
                  local alias=${url##*/}
                  version=$(jq -r --arg a "$alias" '.[$a] // empty' <<< "$ALIASES")
                  digest=$EXISTING_DIGEST
                  if test -f "pushed-$alias"; then version=$VERSION; digest=$DIGEST; fi
                  if test "$version" = error; then status=403
                  elif test -z "$version"; then status=404
                  else printf '%s' "$version" > active-version
                  fi
                  printf '{"config":{"digest":"sha256:%064d"}}' 0 > "$output"
                  printf 'Docker-Content-Digest: %s\r\n' "$digest" > "$headers"
                  printf '%s' "$status"
                  ;;
                *) return 1 ;;
              esac
            }
            mkdir -p alias-test/verified
            cd alias-test
            printf '[{"Id":"fixture"}]' >verified/image.json
            rm -f pushed-* pushes
            DIGEST=$(printf 'sha256:%064d' 1)
            IMAGE=ghcr.io/fixture/image VERSION=1.0.1
            """;
        foreach (var (version, same, advance, success) in new[]
        {
            ("", false, true, true),
            ("1.0.0", false, true, true),
            ("1.0.12", false, false, true),
            ("1.0.1", true, false, true),
            ("1.0.1", false, false, false),
            ("invalid", false, false, false),
            ("1.1.0", false, false, false),
            ("error", false, false, false)
        })
        {
            var state = JsonSerializer.Serialize(new Dictionary<string, string> { ["1.0"] = version, ["1"] = version, ["latest"] = version });
            var digest = same ? "$DIGEST" : "$(printf 'sha256:%064d' 2)";
            var check = advance ? "test \"$(cat pushes)\" = $'1.0\\n1\\nlatest'" : "test ! -f pushes";
            execute(mock + $"\nALIASES='{state}' EXISTING_DIGEST={digest}\n" + aliases + "\n" + check, success);
        }
    }

    private static void CheckManifests(string push, Action<string, bool> execute)
    {
        var methods = push[push.IndexOf("accept=", StringComparison.Ordinal)..push.IndexOf("status=$(manifest)", StringComparison.Ordinal)];
        const string mock = """
            manifest() {
              if [[ -z "$1" ]]; then
                printf 'Docker-Content-Digest: %s\r\n' "$TOP" > manifest.headers
                echo "$MANIFEST" > manifest.json
                echo 200
              else
                echo "$CHILD" > runtime-manifest.json
                echo "$STATUS"
              fi
            }
            """;
        var config = "sha256:" + new string('1', 64);
        var index = "sha256:" + new string('2', 64);
        var runtime = "sha256:" + new string('3', 64);
        var single = JsonSerializer.Serialize(new { config = new { digest = config } });
        var platform = new { digest = runtime, platform = new { os = "linux", architecture = "amd64" } };
        var manifest = JsonSerializer.Serialize(new { manifests = new[] { platform } });
        var ambiguous = JsonSerializer.Serialize(new { manifests = new[] { platform, platform } });

        foreach (var (top, expected, json, child, status, success) in new[]
        {
            (index, index, manifest, single, 200, true),
            (index, config, manifest, single, 200, false),
            (index, index, ambiguous, single, 200, false),
            (index, index, "{\"manifests\":[]}", single, 200, false),
            (index, index, manifest, single, 404, false),
            (index, index, manifest, "{}", 200, false),
            (runtime, config, single, single, 200, true),
            (runtime, runtime, single, single, 200, true),
            (runtime, index, single, single, 200, false)
        })
        {
            var settings = $"TOP={top} expected_id={expected} MANIFEST='{json}' CHILD='{child}' STATUS={status}";
            execute(methods + "\n" + mock + "\n" + settings + "\ntest \"$(manifest)\" = 200\nverify_manifest\n", success);
        }
    }
}
