using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using PocketMonkey.Tools.Commands;

namespace PocketMonkey.Tools.Build;

internal sealed class BuildChecks : ICommand
{
    private const string Repository = "https://github.com/example/project";
    private const string Notices = "THIRD-PARTY-NOTICES.txt";
    private const string Sample = """
        {
          "spdxVersion": "SPDX-2.3",
          "creationInfo": { "creators": ["Tool: GitHub.com-Dependency-Graph"], "created": "2026-12-05T11:21:39Z" },
          "packages": [
            {"SPDXID":"root","name":"fixture"},
            {"SPDXID":"pkg","name":"package","versionInfo":"1.0","licenseConcluded":"MIT"},
            {"SPDXID":"unknown","name":"unknown","licenseConcluded":"NOASSERTION"},
            {"SPDXID":"declared","name":"declared","licenseDeclared":"Apache-2.0"}
          ],
          "relationships": [
            {"spdxElementId":"SPDXRef-DOCUMENT","relationshipType":"DESCRIBES","relatedSpdxElement":"root"}
          ]
        }
        """;

    public IEnumerable<string> Names => ["check-about", "check-prerelease"];

    public int Run(string command, string[] args)
    {
        CommandLine.Options(args);
        var temporary = Directory.CreateTempSubdirectory("monkey-build-");

        try
        {
            var root = temporary.CreateSubdirectory("repository").FullName;
            CreateFixture(root);

            if (command == "check-about")
            {
                CheckAbout(root);
            }
            else
            {
                CheckRelease(root, Path.Combine(temporary.FullName, "remote.git"));
            }

            Console.WriteLine($"{command} passed using an isolated Git fixture.");

            return 0;
        }
        finally
        {
            foreach (var file in temporary.EnumerateFiles("*", SearchOption.AllDirectories))
            {
                file.IsReadOnly = false;
            }

            temporary.Delete(true);
        }
    }

    private static void CreateFixture(string root)
    {
        Directory.CreateDirectory(Path.Combine(root, "notices"));
        File.WriteAllText(Path.Combine(root, DependencyOverview.FileName), Sample);
        File.WriteAllText(Path.Combine(root, Notices), "Test notices\r\n");
        File.WriteAllText(Path.Combine(root, "LICENSE"), "Test license\r\n");
        File.WriteAllText(Path.Combine(root, ".gitignore"), ".build/\n");
        File.WriteAllText(Path.Combine(root, ApplicationVersion.FileName),
            "<Project><PropertyGroup><VersionPrefix>1.2.3</VersionPrefix></PropertyGroup></Project>");

        CommandLine.Git(root, "init", "--quiet", "-b", "main");
        CommandLine.Git(root, "config", "user.name", "Build fixture");
        CommandLine.Git(root, "config", "user.email", "fixture@example.invalid");
        CommandLine.Git(root, "config", "commit.gpgsign", "false");
        CommandLine.Git(root, "config", "tag.gpgsign", "false");
        CommandLine.Git(root, "config", "core.autocrlf", "false");
        CommandLine.Git(root, "add", ".");
        CommandLine.Git(root, "commit", "-qm", "Fixture");
    }

    private static void CheckAbout(string root)
    {
        var generated = Path.Combine(root, ".build", "generated", "about");
        var snapshot = Path.Combine(root, ".build", "about");
        var revision = CommandLine.Git(root, "rev-parse", "HEAD");
        var info = AboutAssets.Prepare(root, repository: Repository);

        Require(info.Kind == "development" && info.Revision == revision && info.Dirty == false &&
            info.SourceUrl == $"{Repository}/tree/{revision}", "development provenance");
        AboutAssets.Prepare(root, repository: Repository, check: true);

        foreach (var ending in new[] { "\r\n", "\n" })
        {
            foreach (var name in new[] { "LICENSE", Notices })
            {
                var text = name + ending;
                var bytes = Encoding.UTF8.GetBytes(text);
                File.WriteAllBytes(Path.Combine(root, name), bytes);
                var build = AboutAssets.Prepare(root, repository: Repository);
                var download = name == Notices ? Notices : "AGPL-3.0-only.txt";
                Require(build.Dirty == true && build.SourceUrl is null, "dirty checkout");
                Require(File.ReadAllBytes(Path.Combine(generated, download)).SequenceEqual(bytes), "download bytes");
                Require(File.ReadAllBytes(Path.Combine(snapshot, name)).SequenceEqual(bytes), "packaged bytes");

                if (name == "LICENSE")
                {
                    using var license = JsonDocument.Parse(File.ReadAllText(Path.Combine(generated, "project-license.json")));
                    Require(license.RootElement.GetProperty("text").GetString() == text, "inline license");
                    Require(build.LicenseSha256 == Convert.ToHexStringLower(SHA256.HashData(bytes)), "license hash");
                }

                File.WriteAllText(Path.Combine(generated, download), "stale");
                Reject(() => AboutAssets.Prepare(root, repository: Repository, check: true), "stale asset");
                File.WriteAllText(Path.Combine(root, name), "");
                Reject(() => AboutAssets.Prepare(root), "empty input");
                CommandLine.Git(root, "restore", "--", name);
            }
        }

        foreach (var url in new[] { "http://github.com/a/b", "https://token@github.com/a/b", "https://github.com/a/b?q=1" })
        {
            Reject(() => AboutAssets.Prepare(root, repository: url), "unsafe URL");
        }

        const string tag = "v1.2.3";
        Reject(() => AboutAssets.Prepare(root, tag, Repository), "missing tag");
        CommandLine.Git(root, "tag", tag);
        Reject(() => AboutAssets.Prepare(root, "v1.2.4", Repository), "wrong tag");
        Reject(() => AboutAssets.Prepare(root, tag), "missing repository");
        var release = AboutAssets.Prepare(root, tag, Repository);
        var labels = release.Labels().ToDictionary(pair => "MONKEY_" + pair.Key, pair => pair.Value);
        BuildIdentity Packaged() => AboutAssets.Prepare(root, packagedInputs: name => labels[name]);

        Require(release == Packaged() && release.ReleaseTag == tag, "packaged identity");
        File.WriteAllText(Path.Combine(root, DependencyOverview.FileName), "{}");
        Require(Packaged() == release, "packaging from captured inputs");
        Reject(() => AboutAssets.Prepare(root, tag, Repository, check: true), "SBOM drift");
        CommandLine.Git(root, "restore", "--", DependencyOverview.FileName);
        labels["MONKEY_BUILD_VERSION"] = "9.0.0";
        Reject(() => Packaged(), "incorrect Docker labels");
        labels["MONKEY_BUILD_VERSION"] = release.Version;
        File.WriteAllText(Path.Combine(snapshot, "LICENSE"), "tampered");
        Reject(() => Packaged(), "tampered license");
        AboutAssets.Prepare(root, tag, Repository);
        File.WriteAllText(Path.Combine(snapshot, "inputs", DependencyOverview.FileName), Sample.Replace("SPDX-2.3", "SPDX-1"));
        Reject(() => Packaged(), "bad packaged SBOM");

        var entries = DependencyOverview.Parse(Encoding.UTF8.GetBytes(Sample)).Entries;
        Require(entries.Length == 3 && entries[0].LicenseExpression == "Apache-2.0" &&
            entries[1].LicenseExpression == "MIT" && entries[2].LicenseExpression is null, "SBOM sorting and licenses");

        foreach (var invalid in new[] { Sample.Replace("\"pkg\"", "\"root\""), Sample.Replace("DESCRIBES", "UNKNOWN"),
            Sample.Replace("2026-", "invalid-"), Sample.Replace("GitHub.com", "unknown") })
        {
            Reject(() => DependencyOverview.Parse(Encoding.UTF8.GetBytes(invalid)), "invalid SBOM");
        }

        var nested = Directory.CreateDirectory(Path.Combine(root, "nested")).FullName;
        Directory.CreateDirectory(Path.Combine(nested, "notices"));

        foreach (var file in new[] { ApplicationVersion.FileName, "LICENSE", Notices, DependencyOverview.FileName })
        {
            File.Copy(Path.Combine(root, file), Path.Combine(nested, file));
        }

        Require(AboutAssets.Prepare(nested).Revision is null, "nested archive provenance");
        Reject(() => AboutAssets.Prepare(root, tag, Repository), "dirty release");
        CommandLine.Git(root, "add", "nested");
        CommandLine.Git(root, "commit", "-qm", "Next fixture revision");
        Reject(() => AboutAssets.Prepare(root, tag, Repository), "tag no longer at HEAD");
    }

    private static void CheckRelease(string root, string remote)
    {
        string Git(params string[] args) => CommandLine.Git(root, args);
        Git("init", "--bare", "--quiet", remote);
        Git("remote", "add", "origin", remote);
        Git("push", "-u", "origin", "main");

        var trusted = true;
        var successful = true;

        string LocalGit(string[] args) => trusted && args is ["remote", "get-url", ..]
            ? "https://github.com/eG-dev/MONkEY.git"
            : Git(args);

        JsonElement Runs(string path)
        {
            var revision = Git("rev-parse", "HEAD");
            Require(path.Contains($"ci.yml/runs?branch=main&event=push&head_sha={revision}"), "CI query");

            object Run(int number, string conclusion) => new
            {
                head_sha = revision,
                head_branch = "main",
                @event = "push",
                run_number = number,
                status = "completed",
                conclusion,
                html_url = "https://example.test/ci"
            };

            return JsonSerializer.SerializeToElement(new
            {
                workflow_runs = new[] { Run(1, "success"), Run(2, successful ? "success" : "failure") }
            });
        }

        void Execute(string? version = null, Func<string, string?>? answer = null) =>
            Prerelease.Execute(root, version is null ? "Tag" : "Prepare", version, LocalGit, Runs, answer ?? (name => name));

        foreach (var version in new[] { "v1.0.0", "1.0", "1.0.0-rc.01", "1.0.0+a", "01.2.3", "1.2.3\n" })
        {
            Reject(() => ApplicationVersion.Validate(version), "invalid SemVer");
        }

        trusted = false;
        Reject(() => Execute(), "untrusted origin");
        trusted = true;
        successful = false;
        Reject(() => Execute(), "superseded CI success");
        successful = true;
        Reject(() => Execute(answer: _ => ""), "cancelled tag");
        Reject(() => Execute("1.2.4", _ => ""), "cancelled preparation");
        Reject(() => Execute("1.2.5", name =>
        {
            Git("push", "origin", $"main:refs/heads/{name}");
            return name;
        }), "competing preparation");
        Reject(() => Execute(answer: name =>
        {
            File.WriteAllText(Path.Combine(root, "dirty"), "changed");
            return name;
        }), "dirty confirmation");
        File.Delete(Path.Combine(root, "dirty"));

        Require(Git("tag", "--list") == "" && Git("branch", "--show-current") == "main", "cancelled actions");
        Execute();
        Require(Git("cat-file", "-t", "v1.2.3") == "tag" && Git("rev-parse", "v1.2.3^{}") == Git("rev-parse", "HEAD"),
            "annotated stable tag");
        Require(Git("ls-remote", "--tags", "origin", "refs/tags/v1.2.3").Length > 0, "stable tag push");
        Reject(() => Execute(), "duplicate tag");
        CheckRetag(root, LocalGit, Runs);

        foreach (var version in new[] { "1.3.0-beta.1", "1.3.0" })
        {
            Execute(version);
            Require(ApplicationVersion.Read(root) == version, "version preparation");
            Require(Git("ls-remote", "--heads", "origin", $"refs/heads/prepare-{version}").Length > 0, "branch push");
            Reject(() => Execute(), "non-main checkout");
            Git("switch", "main");
            Git("merge", "--ff-only", $"prepare-{version}");
            Reject(() => Execute(), "unpublished commit");
            Git("push", "origin", "main");
            Execute();
            Require(Git("ls-remote", "--tags", "origin", $"refs/tags/v{version}").Length > 0, "release tag push");
        }
    }

    private static void CheckRetag(string root, Func<string[], string> git, Func<string, JsonElement> ci)
    {
        const string tag = "v1.2.3";
        const string reference = "refs/tags/" + tag;
        var oldCommit = git(["rev-parse", "HEAD"]);
        var oldTag = git(["rev-parse", reference]);
        var conclusion = "failure";
        var runCommit = oldCommit;
        var canPush = true;
        var publishedImage = false;
        object[] releases = [];

        JsonElement Fetch(string path)
        {
            if (path.Contains("/ci.yml/"))
            {
                return ci(path);
            }

            if (path.Contains("/ghcr-release.yml/runs?branch=" + tag))
            {
                var run = new { run_number = 1, head_branch = tag, head_sha = runCommit, status = "completed", conclusion };
                return JsonSerializer.SerializeToElement(new { workflow_runs = new[] { run } });
            }

            if (path.Contains("/packages/container/monkey/versions?"))
            {
                if (publishedImage && path.EndsWith("&page=1", StringComparison.Ordinal))
                {
                    var earlier = new { metadata = new { container = new { tags = new[] { "earlier" } } } };
                    return JsonSerializer.SerializeToElement(Enumerable.Repeat(earlier, 100));
                }

                var tags = new[] { publishedImage ? "1.2.3" : "1.2.2" };
                var package = new { metadata = new { container = new { tags } } };
                return JsonSerializer.SerializeToElement(new[] { package });
            }

            if (path.Contains("/releases?"))
            {
                return JsonSerializer.SerializeToElement(releases);
            }

            Require(path == "repos/eG-dev/MONkEY", "repository permissions query");
            return JsonSerializer.SerializeToElement(new { permissions = new { push = canPush } });
        }

        void Retag(Func<string, string?>? answer = null, Func<string[], string>? execute = null) =>
            Prerelease.Execute(root, "Retag", null, execute ?? git, Fetch, answer ?? (prompt => prompt));

        Reject(() => Retag(), "same commit");
        git(["commit", "--allow-empty", "-m", "Fix release verification"]);
        git(["push", "origin", "main"]);
        var revision = git(["rev-parse", "HEAD"]);
        canPush = false;
        Reject(() => Retag(), "drafts unavailable");
        canPush = true;
        conclusion = "success";
        Reject(() => Retag(), "successful release");
        conclusion = "failure";
        runCommit = revision;
        Reject(() => Retag(), "wrong failed revision");
        runCommit = oldCommit;
        releases = [new { tag_name = tag, draft = false }];
        Reject(() => Retag(), "public release");
        releases = [new { tag_name = tag, draft = true, published_at = (string?)null, assets = new[] { 1 } }];
        Reject(() => Retag(), "draft assets");
        releases = [];
        var confirmed = false;
        Reject(() => Retag(prompt =>
        {
            confirmed = true;
            publishedImage = true;
            return prompt;
        }), "image on second page published during confirmation");
        Require(confirmed && git(["rev-parse", reference]) == oldTag, "publication rechecked after confirmation");
        publishedImage = false;
        Reject(() => Retag(_ => tag), "incomplete owner confirmation");

        string CompetingPush(string[] args)
        {
            if (args[0] == "push")
            {
                git(["push", "--force", "origin", $"{revision}:{reference}"]);
            }

            return git(args);
        }

        Reject(() => Retag(execute: CompetingPush), "stale remote lease");
        Require(git(["rev-parse", reference]) == oldTag, "local tag unchanged on rejection");
        Require(git(["ls-remote", "--refs", "origin", reference]) == $"{revision}\t{reference}", "competing update preserved");
        Reject(() => Retag(), "mismatched local and remote tag");
        git(["push", "--force", "origin", $"{oldTag}:{reference}"]);
        releases = [new
        {
            tag_name = tag,
            draft = true,
            published_at = (string?)null,
            assets = Array.Empty<object>(),
            prerelease = false,
            html_url = "https://example.test/draft"
        }];
        Retag(prompt => prompt == $"Retag {tag} {oldCommit} -> {revision}" ? prompt : null);
        var replacement = git(["rev-parse", reference]);
        Require(git(["cat-file", "-t", reference]) == "tag" && git(["rev-parse", $"{reference}^{{}}"]) == revision,
            "annotated replacement at main");
        Require(git(["ls-remote", "--refs", "origin", reference]) == $"{replacement}\t{reference}", "replacement pushed");
    }

    private static void Reject(Action action, string reason)
    {
        try
        {
            action();
        }
        catch (Exception error) when (error is InvalidDataException or InvalidOperationException or ArgumentException or KeyNotFoundException)
        {
            return;
        }

        throw new InvalidOperationException($"Expected rejection for {reason}.");
    }

    private static void Require(bool condition, string reason)
    {
        if (!condition)
        {
            throw new InvalidOperationException($"Verification failed for {reason}.");
        }
    }
}
