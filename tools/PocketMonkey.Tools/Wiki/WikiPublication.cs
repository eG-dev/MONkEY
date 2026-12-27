using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using PocketMonkey.Tools.Commands;
using static PocketMonkey.Tools.Repository.RepositoryChecks;
using static PocketMonkey.Tools.Wiki.WikiContent;

namespace PocketMonkey.Tools.Wiki;

internal static class WikiPublication
{
    internal sealed record Plan(string? Revision, Dictionary<string, byte[]?> Changes)
    {
        public void Apply(string directory)
        {
            foreach (var (name, bytes) in Changes)
            {
                var path = SafePath(directory, name);

                if (bytes == null)
                {
                    File.Delete(path);
                }
                else
                {
                    Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                    File.WriteAllBytes(path, bytes);
                }
            }
        }
    }

    internal static Plan Compare(string directory, WikiContent content)
    {
        var statePath = SafePath(directory, Manifest);
        var previous = File.Exists(statePath)
            ? JsonSerializer.Deserialize<Ownership>(File.ReadAllText(statePath), Json)
                ?? throw new InvalidDataException("Null Wiki ownership manifest.")
            : null;

        if (previous != null)
        {
            Require(previous.SchemaVersion == 1 && previous.Repository == WikiContent.Repository &&
                Regex.IsMatch(previous.SourceRevision ?? "", @"\A[a-f0-9]{40}\z") && previous.Files != null, "Invalid Wiki ownership manifest.");

            foreach (var (name, expected) in previous.Files!)
            {
                var path = SafePath(directory, name);
                Require(name != Manifest && File.Exists(path) && Hash(File.ReadAllBytes(path)) == expected,
                    $"Managed Wiki content changed or disappeared at {name}.");
            }
        }

        var changes = new Dictionary<string, byte[]?>();

        foreach (var (name, bytes) in content.Files)
        {
            var path = SafePath(directory, name);
            var current = File.Exists(path) ? File.ReadAllBytes(path) : null;

            if (name != Manifest && current != null && previous?.Files.ContainsKey(name) != true)
            {
                Require(content.Bootstrap?.GetValueOrDefault(name) == Hash(current), $"Unmanaged Wiki collision at {name}.");
            }

            if (current == null || !bytes.AsSpan().SequenceEqual(current))
            {
                changes.Add(name, bytes);
            }
        }

        if (previous != null)
        {
            foreach (var name in previous.Files.Keys.Except(content.Files.Keys))
            {
                changes.Add(name, null);
            }
        }

        return new Plan(previous?.SourceRevision, changes);
    }

    private static void Print(Plan plan)
    {
        foreach (var (name, bytes) in plan.Changes)
        {
            Console.WriteLine($"{(bytes == null ? "REMOVE" : "WRITE")} {name}");
        }
    }

    internal static void Run(string[] args)
    {
        var publish = args is ["--publish"];
        var options = publish ? [] : CommandLine.Options(args, "--output", "--check-directory", "--revision");
        var root = Directory.GetCurrentDirectory();
        var revision = options.GetValueOrDefault("--revision") ?? CommandLine.Git(root, "rev-parse", "HEAD");

        if (publish)
        {
            Require(Environment.GetEnvironmentVariable("GITHUB_REF") == "refs/heads/main" &&
                Environment.GetEnvironmentVariable("GITHUB_REPOSITORY") == WikiContent.Repository &&
                Environment.GetEnvironmentVariable("GITHUB_SHA") == revision &&
                CommandLine.Git(root, "status", "--porcelain").Length == 0, "Only a clean, trusted main checkout may publish.");
            Require(!string.IsNullOrEmpty(Environment.GetEnvironmentVariable("WIKI_PUBLISH_TOKEN")), "Missing Wiki credentials.");
            Publish(root, new WikiContent(root, revision), $"https://github.com/{WikiContent.Repository}.wiki.git");
            return;
        }

        var readOnly = options.TryGetValue("--check-directory", out var path);
        var directory = Path.GetFullPath(path ?? options.GetValueOrDefault("--output") ?? ".local/wiki-preview");
        var plan = Compare(directory, new WikiContent(root, revision));
        Print(plan);

        if (!readOnly)
        {
            plan.Apply(directory);
        }
    }

    internal static string Git(string directory, params string[] args) =>
        CommandLine.Git(directory, ["-c", "credential.helper=", "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false",
            "-c", "user.name=github-actions[bot]", "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com", .. args]);

    internal static bool Publish(string root, WikiContent content, string remote, Action? beforePush = null)
    {
        var temp = Directory.CreateTempSubdirectory("pocket-monkey-wiki-");
        var checkout = Path.Combine(temp.FullName, "wiki");
        var askPass = Path.Combine(temp.FullName, "askpass");
        var environment = new Dictionary<string, string>
        {
            ["GIT_ASKPASS"] = askPass.Replace('\\', '/'),
            ["GIT_TERMINAL_PROMPT"] = "0",
            ["GIT_TRACE"] = "0",
            ["GIT_TRACE_CURL"] = "0",
            ["LC_ALL"] = "C"
        };
        var original = environment.Keys.ToDictionary(key => key, Environment.GetEnvironmentVariable);

        try
        {
            File.WriteAllText(askPass, """
                #!/bin/sh
                case "$1" in
                  *Username*) printf "%s\n" x-access-token ;;
                  *Password*) printf "%s\n" "$WIKI_PUBLISH_TOKEN" ;;
                  *) exit 1 ;;
                esac
                """.ReplaceLineEndings("\n") + "\n", new UTF8Encoding(false));

            if (!OperatingSystem.IsWindows())
            {
                File.SetUnixFileMode(askPass, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
            }

            foreach (var (key, value) in environment)
            {
                Environment.SetEnvironmentVariable(key, value);
            }

            Git(temp.FullName, "clone", "--quiet", "--", remote, checkout);
            var branch = Git(checkout, "symbolic-ref", "--short", "HEAD");
            var before = Git(checkout, "rev-parse", "HEAD");
            var plan = Compare(checkout, content);

            if (plan.Revision != null)
            {
                try
                {
                    Git(root, "merge-base", "--is-ancestor", plan.Revision, content.Revision);
                }
                catch (InvalidOperationException failure)
                {
                    throw new InvalidDataException("Refusing an older or unrelated source revision.", failure);
                }
            }

            Print(plan);

            if (plan.Changes.Count == 0)
            {
                return false;
            }

            plan.Apply(checkout);
            Git(checkout, ["add", "--all", "--force", "--", .. plan.Changes.Keys]);
            Git(checkout, "commit", "--quiet", "-m", $"Publish Wiki from {content.Revision}");
            beforePush?.Invoke();

            var current = Git(checkout, "ls-remote", "--exit-code", "origin", $"refs/heads/{branch}").Split('\t')[0];
            Require(current == before, "Wiki changed concurrently.");
            Git(checkout, "push", "--porcelain", "origin", $"HEAD:refs/heads/{branch}");
            return true;
        }
        finally
        {
            foreach (var (key, value) in original)
            {
                Environment.SetEnvironmentVariable(key, value);
            }

            DeleteFixture(temp);
        }
    }

    internal static void DeleteFixture(DirectoryInfo temp)
    {
        if (OperatingSystem.IsWindows())
        {
            var options = new EnumerationOptions { RecurseSubdirectories = true, AttributesToSkip = FileAttributes.ReparsePoint };
            foreach (var file in temp.EnumerateFiles("*", options))
            {
                file.IsReadOnly = false;
            }
        }

        temp.Delete(true);
    }
}
