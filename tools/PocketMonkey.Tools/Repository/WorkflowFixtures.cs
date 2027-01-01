using System.Diagnostics;
using System.Text.Json.Nodes;
using PocketMonkey.Tools.Commands;
using PocketMonkey.Tools.Wiki;
using static PocketMonkey.Tools.Repository.RepositoryChecks;
using static PocketMonkey.Tools.Repository.WorkflowChecks;

namespace PocketMonkey.Tools.Repository;

internal static class WorkflowFixtures
{
    internal static void Run(JsonNode ci, JsonNode release)
    {
        var temp = Directory.CreateTempSubdirectory("pocket-monkey-workflow-");

        try
        {
            var directory = temp.FullName;
            var bash = OperatingSystem.IsWindows()
                ? Path.GetFullPath("../../../bin/bash.exe", CommandLine.Git(".", "--exec-path"))
                : "bash";

            void Execute(string script, bool expected = true)
            {
                var start = new ProcessStartInfo(bash)
                {
                    WorkingDirectory = directory,
                    UseShellExecute = false,
                    RedirectStandardError = true,
                    RedirectStandardOutput = true,
                    RedirectStandardInput = true
                };
                start.ArgumentList.Add("-eo");
                start.ArgumentList.Add("pipefail");
                start.ArgumentList.Add("-s");
                start.Environment.Remove("GH_TOKEN");
                start.Environment.Remove("GITHUB_TOKEN");
                start.Environment.Remove("WIKI_PUBLISH_TOKEN");
                start.Environment.Remove("GITHUB_ENV");
                start.Environment.Remove("GITHUB_PATH");
                start.Environment.Remove("GITHUB_STATE");
                start.Environment["RUNNER_TEMP"] = ".";
                start.Environment["GITHUB_OUTPUT"] = "output";
                start.Environment["GITHUB_STEP_SUMMARY"] = "summary";
                start.Environment["GITHUB_RUN_ATTEMPT"] = "1";
                start.Environment["JQ_EXECUTABLE"] = Environment.GetEnvironmentVariable("JQ_EXECUTABLE") ?? "jq";

                using var process = Process.Start(start)!;
                var errors = process.StandardError.ReadToEndAsync();
                var output = process.StandardOutput.ReadToEndAsync();
                process.StandardInput.Write(("jq() { command \"$JQ_EXECUTABLE\" \"$@\"; }\n" + script + "\n").ReplaceLineEndings("\n"));
                process.StandardInput.Close();
                process.WaitForExit();

                Require((process.ExitCode == 0) == expected,
                    $"Unexpected fixture result {process.ExitCode}. {errors.Result} {output.Result}");
            }

            var selector = Value(ci, "jobs.candidate.steps.suite.run");
            const string smoke = "shards=[\"smoke\"]";
            const string full = "shards=[\"1/3\",\"2/3\",\"3/3\"]";

            foreach (var (eventName, label, export, tag, result, branch) in new[]
            {
                ("pull_request", false, false, "", smoke, "feature"),
                ("pull_request", true, false, "", full, "feature"),
                ("pull_request", false, false, "", smoke, "renovate/smoke-markdig"),
                ("pull_request", true, false, "", full, "renovate/smoke-markdig"),
                ("pull_request", false, false, "", full, "renovate/ef-core-and-identity"),
                ("pull_request", false, true, "", full, "feature"),
                ("pull_request", false, false, "v1.0.0", full, "feature"),
                ("push", false, false, "", full, ""),
                ("workflow_dispatch", false, false, "", full, ""),
                ("push", false, true, "v1.0.0", full, "")
            })
            {
                File.WriteAllText(Path.Combine(directory, "output"), "");
                Execute($"GITHUB_EVENT_NAME={eventName} GITHUB_HEAD_REF={branch} FULL_E2E={label.ToString().ToLowerInvariant()} EXPORT_IMAGE={export.ToString().ToLowerInvariant()} RELEASE_TAG={tag}\n{selector}");
                Require(File.ReadAllText(Path.Combine(directory, "output")).Trim() == result, $"Wrong test selection for {eventName} on {branch}.");
            }

            var identity = Value(release, "jobs.identity.steps.identity.run");
            Execute("""
                git init --quiet -b main
                git -c user.email=fixture@example.invalid -c user.name=fixture -c commit.gpgsign=false commit --allow-empty --quiet -m initial
                git update-ref refs/remotes/origin/main HEAD
                git tag v1.0.0
                git tag v1.1.0
                git tag v1.1.0-rc.1
                git tag v1.1.0-rc.2
                """);

            foreach (var suffix in new[] { "", "rc.2" })
            {
                var version = suffix == "" ? "1.1.0" : "1.1.0-" + suffix;
                var previous = suffix == "" ? "v1.0.0" : "v1.1.0-rc.1";
                File.WriteAllText(Path.Combine(directory, "Directory.Build.props"), $"<VersionPrefix>1.1.0</VersionPrefix>\n<VersionSuffix>{suffix}</VersionSuffix>\n");
                var inputs = $"GITHUB_REF_TYPE=tag GITHUB_REF_PROTECTED=true GITHUB_REF_NAME=v{version} GITHUB_SHA=$(git rev-parse HEAD)\n";
                Execute(inputs + ": >output\n" + identity + $"\ngrep -Fx 'previous_tag={previous}' output");
                Execute(inputs + "GITHUB_REF_PROTECTED=false\n" + identity, false);
                Execute(inputs + "GITHUB_REF_NAME=v1.0.0\n" + identity, false);
            }

            var review = Value(release, "jobs.draft.steps.candidate_review.run");
            var bundle = "ARTIFACT_ID=123 BUNDLE_DIGEST=" + new string('a', 64) + " BUNDLE_ATTEMPT=1\n";
            Execute(bundle + review + "\ngrep 'artifact 123' summary");
            Execute(bundle + "BUNDLE_ATTEMPT=2\n" + review, false);

            ReleaseFixtures.Check(release, Execute);
            var package = Value(release, "jobs.attest.steps.identity.run");
            Execute("""
                mkdir release-candidate
                (
                  cd release-candidate
                  touch verified-image.tar.gz image.json compose.yaml compose.exports.yaml build-info.json deployment.json DEPLOYMENT.md
                  sha256sum * >SHA256SUMS
                )
                """ + "\n" + package);
            Execute("touch release-candidate/unsafe\n" + package, false);
            Execute("rm release-candidate/unsafe\necho changed >release-candidate/image.json\n" + package, false);

            var provenance = Value(release, "jobs.publish.steps.provenance.run");
            var archive = "mkdir -p release-download\ncp release-bundle.tar release-download/\nBUNDLE_DIGEST=$(sha256sum release-bundle.tar | cut -d' ' -f1)\n";
            Execute(archive + "gh() { if [[ $1 == --version ]]; then echo 'gh version 2.102.0'; else return 1; fi; }\n" + provenance, false);
            Require(!Directory.Exists(Path.Combine(directory, "verified")), "Unverified bundle extracted.");
            Execute(archive + "gh() { echo 'gh version 2.102.0'; }\n" + provenance);
        }
        finally
        {
            WikiPublication.DeleteFixture(temp);
        }
    }
}
