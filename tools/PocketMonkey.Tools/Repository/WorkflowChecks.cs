using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using static PocketMonkey.Tools.Repository.RepositoryChecks;

namespace PocketMonkey.Tools.Repository;

internal static class WorkflowChecks
{
    internal static void Run()
    {
        var ci = Read("ci");
        var wiki = Read("wiki-publish");
        var demo = Read("demo-pages");
        var release = Read("ghcr-release");

        CheckCi(ci);
        CheckWiki(wiki);
        CheckDemo(demo);
        CheckRelease(release);

        CheckMutations(ci, CheckCi,
            ("jobs.candidate.needs", "unverified"),
            ("jobs.builds.if", "false"),
            ("jobs.repository.steps.0.continue-on-error", "true"),
            ("jobs.candidate.steps.suite.if", "always()"),
            ("jobs.e2e.steps.verify-production.run", "true"),
            ("jobs.image.steps.0.run", "true"),
            ("jobs.repository.steps.0.uses", "actions/checkout@main"));

        CheckMutations(wiki, CheckWiki,
            ("permissions.packages", "write"),
            ("on.pull_request_target", "true"),
            ("jobs.publish.if", "true"),
            ("jobs.publish.steps.0.run", "${{ secrets.WIKI_PUBLISH_TOKEN }}"),
            ("jobs.publish.steps.0.continue-on-error", "true"));

        CheckMutations(demo, CheckDemo,
            ("jobs.deploy.if", "true"),
            ("jobs.build.permissions", "write-all"),
            ("jobs.deploy.permissions.contents", "write"),
            ("jobs.deploy.steps.0.uses", "actions/checkout@v7"));

        CheckMutations(release, CheckRelease,
            ("jobs.verify.permissions.packages", "write"),
            ("jobs.publish.environment.name", "unprotected"),
            ("jobs.publish.needs", "draft"),
            ("jobs.publish.steps.assets.run", "docker build ."),
            ("jobs.publish.steps.push.run", "docker push latest"),
            ("jobs.identity.steps.0.uses", "actions/checkout@v7"),
            ("jobs.publish.steps.aliases.if", "true"),
            ("jobs.publish.concurrency.queue", "other"),
            ("jobs.attest.steps.actions/download-artifact.with.artifact-ids", "untrusted"),
            ("jobs.publish.steps.download.with.artifact-ids", "untrusted"),
            ("jobs.publish.steps.provenance.run", Value(release, "jobs.publish.steps.provenance.run").Replace("--source-digest", "--ignored")),
            ("jobs.publish.steps.provenance.run", Value(release, "jobs.publish.steps.provenance.run").Replace("ghcr-release.yml", "other.yml")),
            ("jobs.publish.steps.access.run", Value(release, "jobs.publish.steps.access.run").Replace(".state == \"approved\"", "true")));

        WorkflowFixtures.Run(ci, release);
        Console.WriteLine("Verified CI, Wiki, demo and release gates using local fixtures.");
    }

    private static void CheckMutations(JsonObject original, Action<JsonNode> check, params (string Path, string Value)[] mutations)
    {
        foreach (var (path, value) in mutations)
        {
            var changed = original.DeepClone();
            var separator = path.LastIndexOf('.');
            At(changed, path[..separator])[path[(separator + 1)..]] = value;
            Reject(() => check(changed), $"unsafe change to {path}");
        }
    }

    private static JsonObject Read(string name) => ReadYaml(File.ReadAllText($".github/workflows/{name}.yml"));

    private static JsonNode At(JsonNode root, string path)
    {
        foreach (var part in path.Split('.'))
        {
            root = root switch
            {
                JsonArray steps when int.TryParse(part, out var index) => steps.ElementAtOrDefault(index),
                JsonArray steps when part.StartsWith("actions/") => steps.SingleOrDefault(step => step!["uses"]?.ToString().StartsWith(part + "@") == true),
                JsonArray steps => steps.FirstOrDefault(step => step!["id"]?.ToString() == part),
                _ => root[part]
            } ?? throw new InvalidDataException($"Missing workflow value {path}.");
        }

        return root;
    }

    internal static string Value(JsonNode root, string path) => At(root, path).ToString();

    private static void Equal(JsonNode root, string path, string expected) =>
        Require(Value(root, path) == expected, $"Unexpected {path}. Expected {expected}.");

    private static void Exact(JsonNode root, string path, params string[] expected)
    {
        var node = At(root, path);
        var values = node is JsonArray array
            ? array.Select(item => item!.ToString())
            : node is JsonObject mapping
                ? mapping.Select(pair => pair.Key)
                : throw new InvalidDataException($"Invalid workflow value at {path}.");
        Require(values.Order().SequenceEqual(expected.Order()), $"Unexpected {path}. Expected {string.Join(", ", expected)}.");
    }

    private static void Permissions(JsonNode job, string read, string write)
    {
        string[] reads = read.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        string[] writes = write.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        Exact(job, "permissions", [.. reads, .. writes]);

        foreach (var permission in reads.Concat(writes))
        {
            Equal(job, "permissions." + permission, reads.Contains(permission) ? "read" : "write");
        }
    }

    private static void ContainsAll(string text, params string[] parts)
    {
        foreach (var part in parts)
        {
            Require(text.Contains(part), $"Missing operation {part}.");
        }
    }

    private static void Ordered(string text, params string[] parts)
    {
        var offset = 0;
        foreach (var part in parts)
        {
            var index = text.IndexOf(part, offset, StringComparison.Ordinal);
            Require(index >= 0, $"Missing or premature operation {part}.");
            offset = index + part.Length;
        }
    }

    private static string Steps(JsonNode jobs, string name) =>
        string.Join("\n", At(jobs, name + ".steps").AsArray().Select(step => (step!["run"] ?? step["uses"])?.ToString()));

    private static JsonNode Validate(JsonNode workflow, bool pinned, params string[] names)
    {
        Permissions(workflow, "contents", "");
        Exact(workflow, "jobs", names);
        var jobs = workflow["jobs"]!;

        foreach (var (name, value) in jobs.AsObject())
        {
            var job = value!;
            Require(job["continue-on-error"] == null, $"Failures must block {name}.");
            Require(job["if"] == null || name is "image" or "deploy" || names.Length == 1, $"Unexpected condition in {name}.");

            if (job["permissions"] != null && (!pinned || names.Length == 1 || name is "identity" or "verify"))
            {
                Permissions(job, "contents", "");
            }

            if (job["steps"] is not JsonArray steps)
            {
                continue;
            }

            foreach (var item in steps)
            {
                var step = item!;
                Require(step["continue-on-error"] == null, $"Cannot ignore failures in {name}.");

                if (step["uses"] != null)
                {
                    Require(Regex.IsMatch(step["uses"]!.ToString(), pinned ? @"@[a-f0-9]{40}$" : @"@v\d+(\.\d+){0,2}$"),
                        $"Unexpected action reference in {name}.");
                }

                if (step["if"] != null && name != "image" && !(name == "publish" && step["id"]?.ToString() == "aliases"))
                {
                    Require(name == "e2e" && step["if"]!.ToString() == "always()" && step["uses"]?.ToString().StartsWith("actions/upload-artifact@") == true,
                        $"Conditional step in {name}.");
                }
            }
        }

        return jobs;
    }

    private static void CheckCi(JsonNode ci)
    {
        var jobs = Validate(ci, false, "repository", "builds", "candidate", "e2e", "image");
        Require(!ci.ToJsonString().Contains("secrets."), "CI must remain secret-free.");
        Exact(ci, "on", "pull_request", "push", "workflow_call", "workflow_dispatch");
        Exact(ci, "on.push", "branches");
        Exact(ci, "on.push.branches", "main");
        Exact(ci, "on.pull_request", "types");
        Exact(ci, "on.pull_request.types", "opened", "synchronize", "reopened", "labeled", "unlabeled");
        Require(jobs["builds"]!["needs"] == null && jobs["repository"]!["needs"] == null, "Run checks and builds independently.");
        ContainsAll(Steps(jobs, "repository"), "RestoreLockedMode=true", "-- check-about", "-- check-prerelease", "-- verify-workflows",
            "-- test-migration-layout", "-- check-wiki", "-- check-docs", "dotnet run --file scripts/CheckCatalogs.cs");
        Ordered(Steps(jobs, "builds"), "restore PocketMonkey.slnx --locked-mode", "NuGetAuditMode=all", "NU1903,NU1904", "prepare-about",
            "dotnet build PocketMonkey.slnx -c Release --no-restore");
        Exact(jobs, "candidate.needs", "repository", "builds");
        Ordered(Steps(jobs, "candidate"), "build-image", "docker save", "deployment-json", "actions/upload-artifact@");
        Equal(jobs, "candidate.outputs.artifact_id", "${{ steps.candidate.outputs.artifact-id }}");
        Equal(jobs, "candidate.outputs.shards", "${{ steps.suite.outputs.shards }}");
        Equal(jobs, "candidate.steps.suite.env.FULL_E2E", "${{ contains(github.event.pull_request.labels.*.name, 'full-e2e') }}");
        Equal(jobs, "candidate.steps.suite.env.EXPORT_IMAGE", "${{ inputs.export_image }}");
        Equal(jobs, "candidate.steps.suite.env.RELEASE_TAG", "${{ inputs.release_tag }}");
        Equal(jobs, "e2e.needs", "candidate");
        Equal(jobs, "e2e.strategy.matrix.shard", "${{ fromJSON(needs.candidate.outputs.shards) }}");
        Ordered(Steps(jobs, "e2e"), "actions/setup-dotnet@", "dotnet build PocketMonkey.slnx -c Release -p:RestoreLockedMode=true",
            "/driver/package/cli.js run-server", "actions/download-artifact@", "sha256sum --check", "docker load", "-- test --shard \"$SHARD\"");
        Equal(jobs, "e2e.steps.verify-production.env.MONKEY_BROWSER_ENDPOINT", "ws://127.0.0.1:3000/");
        Exact(jobs, "image.needs", "candidate", "e2e");
        Equal(jobs, "image.if", "${{ always() }}");
        Require(At(jobs, "image.steps").AsArray().Count == 3 && At(jobs, "image.steps.0")["if"] == null, "Image gate must run first.");
        Equal(jobs, "image.steps.0.run", "test \"$CANDIDATE_RESULT\" = success && test \"$E2E_RESULT\" = success");
        Equal(jobs, "image.steps.0.env.CANDIDATE_RESULT", "${{ needs.candidate.result }}");
        Equal(jobs, "image.steps.0.env.E2E_RESULT", "${{ needs.e2e.result }}");
        Equal(jobs, "image.steps.1.if", "${{ inputs.export_image }}");

        foreach (var name in new[] { "image", "e2e" })
        {
            var download = At(jobs, name + ".steps.actions/download-artifact");
            Equal(download, "with.artifact-ids", "${{ needs.candidate.outputs.artifact_id }}");
            Equal(download, "with.path", ".local/rehearsal");
        }

        Equal(jobs, "image.steps.verified.if", "${{ success() && inputs.export_image }}");
        Ordered(Value(jobs, "image.steps.verified.uses"), "actions/upload-artifact@");
        Equal(jobs, "image.steps.verified.with.path", ".local/rehearsal");
        Equal(jobs, "image.steps.verified.with.if-no-files-found", "error");
        Equal(jobs, "image.steps.verified.with.name", "verified-image-${{ github.run_attempt }}");
        Equal(jobs, "image.outputs.artifact_id", "${{ steps.verified.outputs.artifact-id }}");
        Equal(ci, "on.workflow_call.outputs.artifact_id.value", "${{ jobs.image.outputs.artifact_id }}");
    }

    private static void CheckDemo(JsonNode demo)
    {
        var jobs = Validate(demo, true, "build", "deploy");
        Exact(demo, "on", "push", "workflow_dispatch");
        Exact(demo, "on.push.branches", "main");
        Require(!demo.ToJsonString().Contains("secrets."), "The demo needs no repository secrets.");
        Require(jobs["build"]!["permissions"] == null, "The demo build must inherit read-only permissions.");
        Equal(jobs, "build.steps.actions/checkout.with.persist-credentials", "false");
        Ordered(Steps(jobs, "build"), "actions/checkout@", "actions/setup-dotnet@", "dotnet run --file scripts/BuildDemo.cs",
            "actions/upload-pages-artifact@");
        Equal(jobs, "build.steps.actions/upload-pages-artifact.with.path", ".local/pages");
        Equal(jobs, "deploy.if", "github.ref == 'refs/heads/main' && github.repository == 'eG-dev/MONkEY'");
        Equal(jobs, "deploy.needs", "build");
        Permissions(jobs["deploy"]!, "", "pages id-token");
        Equal(jobs, "deploy.environment.name", "github-pages");
        Require(At(jobs, "deploy.steps").AsArray().Count == 1, "Only deploy the built Pages artifact.");
        Exact(jobs, "deploy.steps.0", "id", "uses");
        Ordered(Value(jobs, "deploy.steps.0.uses"), "actions/deploy-pages@");
    }

    private static void CheckWiki(JsonNode wiki)
    {
        var jobs = Validate(wiki, true, "publish");
        Exact(wiki, "on", "push", "workflow_dispatch");
        Exact(wiki, "on.push.branches", "main");
        Equal(wiki, "concurrency.cancel-in-progress", "false");
        Equal(jobs, "publish.if", "github.ref == 'refs/heads/main' && github.repository == 'eG-dev/MONkEY'");
        Equal(jobs, "publish.steps.actions/checkout.with.persist-credentials", "false");
        Equal(jobs, "publish.steps.actions/checkout.with.fetch-depth", "0");
        var steps = At(jobs, "publish.steps").AsArray();
        var last = steps[^1]!;
        Require(Regex.Matches(wiki.ToJsonString(), @"secrets\.").Count == 1, "Only the last Wiki step may use credentials.");
        Exact(last, "env", "WIKI_PUBLISH_TOKEN");
        Equal(last, "env.WIKI_PUBLISH_TOKEN", "${{ secrets.WIKI_PUBLISH_TOKEN }}");
        var validation = string.Join("\n", steps.SkipLast(1).Select(step => step!["run"]?.ToString()));
        ContainsAll(validation, "RestoreLockedMode=true", "-- check-wiki", "-- check-docs", "-- verify-workflows", "-- wiki");
        Require(!validation.Contains("--publish") && !Value(last, "run").Contains("set -x"), "Unsafe Wiki publication.");
        Ordered(Value(last, "run"), "git ls-remote --exit-code origin refs/heads/main",
            "\"$current\" != \"$GITHUB_SHA\"", "PocketMonkey.Tools.dll wiki --publish");
    }

    private static void CheckRelease(JsonNode release)
    {
        var jobs = Validate(release, true, "identity", "verify", "attest", "draft", "publish");
        Exact(release, "on", "push", "workflow_dispatch");
        Exact(release, "on.push.tags", "v*");
        Equal(release, "concurrency.cancel-in-progress", "false");
        Ordered(Value(jobs, "identity.steps.identity.run"), "GITHUB_REF_PROTECTED", "Directory.Build.props", "merge-base --is-ancestor");
        Equal(jobs, "verify.needs", "identity");
        Equal(jobs, "verify.uses", "./.github/workflows/ci.yml");
        Require(jobs["verify"]!["secrets"] == null, "Verification must not receive secrets.");
        Equal(jobs, "verify.with.export_image", "true");
        Equal(jobs, "verify.with.release_tag", "${{ github.ref_name }}");
        Exact(jobs, "attest.needs", "identity", "verify");
        Permissions(jobs["attest"]!, "actions contents", "attestations id-token");
        Equal(jobs, "attest.steps.actions/download-artifact.with.artifact-ids", "${{ needs.verify.outputs.artifact_id }}");
        Equal(jobs, "attest.steps.actions/download-artifact.with.path", "${{ runner.temp }}/release-candidate");
        Ordered(Steps(jobs, "attest"), "actions/download-artifact@", "actions/attest-build-provenance@", "actions/upload-artifact@");
        Equal(jobs, "attest.steps.actions/attest-build-provenance.with.subject-path", "${{ runner.temp }}/release-bundle.tar");
        Ordered(Value(jobs, "attest.steps.bundle.uses"), "actions/upload-artifact@");
        Equal(jobs, "attest.outputs.artifact_id", "${{ steps.bundle.outputs.artifact-id }}");
        Equal(jobs, "attest.outputs.digest", "${{ steps.identity.outputs.digest }}");
        Equal(jobs, "attest.outputs.attempt", "${{ steps.identity.outputs.attempt }}");
        Exact(jobs, "draft.needs", "identity", "verify", "attest");
        Permissions(jobs["draft"]!, "", "contents");
        Exact(jobs, "publish.needs", "identity", "verify", "attest", "draft");
        Equal(jobs, "publish.environment.name", "release");
        Equal(jobs, "publish.concurrency.group", "ghcr-publish-${{ github.repository }}");
        Equal(jobs, "publish.concurrency.cancel-in-progress", "false");
        Equal(jobs, "publish.concurrency.queue", "max");
        Permissions(jobs["publish"]!, "actions attestations", "contents packages");
        Require(At(jobs, "publish.steps").AsArray().Count(step => step!["uses"] != null) == 1, "Unexpected publishing action.");
        Ordered(Value(jobs, "publish.steps.download.uses"), "actions/download-artifact@");
        Equal(jobs, "publish.steps.download.with.artifact-ids", "${{ needs.attest.outputs.artifact_id }}");
        Equal(jobs, "publish.steps.download.with.path", "${{ runner.temp }}/release-download");
        var approval = Value(jobs, "publish.steps.access.run");
        Ordered(approval, "required_reviewers", "test \"$BUNDLE_ATTEMPT\" = \"$GITHUB_RUN_ATTEMPT\"", "actions/runs/$GITHUB_RUN_ID/approvals", ".state == \"approved\"");
        Require(!approval.Contains(".comment"), "Approval comments must be free text.");
        var provenance = Value(jobs, "publish.steps.provenance.run");
        Ordered(provenance, "sha256sum --check", "gh attestation verify", "tar --extract");
        ContainsAll(provenance, "--cert-identity \"https://github.com/$GH_REPO/.github/workflows/ghcr-release.yml@refs/tags/$RELEASE_TAG\"",
            "--source-ref \"refs/tags/$RELEASE_TAG\"", "--source-digest \"$REVISION\"", "--deny-self-hosted-runners");
        var scripts = Steps(jobs, "publish");
        Ordered(scripts, "gh attestation verify", "docker load", "docker push", "docker --config \"$anonymous\" pull \"$IMAGE@$DIGEST\"",
            "for alias in \"$major.$minor\" \"$major\" latest", "gh api --method PATCH");
        Require(!Regex.IsMatch(scripts, @"docker\s+(build|buildx)|actions/checkout@"), "Do not rebuild or check out source in publishing.");
        Equal(jobs, "publish.steps.aliases.if", "${{ needs.identity.outputs.prerelease == 'false' }}");
        Ordered(Value(jobs, "publish.steps.aliases.run"), "test \"$existing_digest\" = \"$DIGEST\"", "test \"$actual_digest\" = \"$DIGEST\"");
        var pushes = Regex.Matches(scripts, @"(?m)^\s*docker\s+push\s+(.+)$").Select(match => match.Groups[1].Value.Trim());
        Require(pushes.SequenceEqual(["\"$IMAGE:$VERSION\"", "\"$IMAGE:$alias\""]), "Unexpected image push.");
    }
}
