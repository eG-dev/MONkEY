using System.Text.Json;
using System.Text.RegularExpressions;
using PocketMonkey.Tools.Commands;

namespace PocketMonkey.Tools.Build;

internal sealed class Prerelease : ICommand
{
    public IEnumerable<string> Names => ["prerelease"];

    public int Run(string command, string[] args)
    {
        var options = CommandLine.Options(args, "--action", "--version");
        var root = Directory.GetCurrentDirectory();

        string? Confirm(string name)
        {
            Console.Write($"Type {name} to continue: ");

            return Console.ReadLine();
        }

        var action = options.GetValueOrDefault("--action");
        using var client = new HttpClient { BaseAddress = new Uri("https://api.github.com/") };
        client.DefaultRequestHeaders.UserAgent.ParseAdd("POCKET-MONkEY-release-helper");
        client.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");

        Execute(root, action, options.GetValueOrDefault("--version"),
            arguments => CommandLine.Git(root, arguments),
            path => JsonSerializer.Deserialize<JsonElement>(client.GetStringAsync(path).GetAwaiter().GetResult()), Confirm);

        return 0;
    }

    internal static void Execute(
        string root,
        string? action,
        string? requestedVersion,
        Func<string[], string> git,
        Func<string, JsonElement> fetch,
        Func<string, string?> confirm)
    {
        if (action is not ("Tag" or "Prepare" or "Retag") || (action == "Prepare") != (requestedVersion is not null))
        {
            throw new ArgumentException("Choose --action Prepare --version <version>, --action Tag or --action Retag.");
        }

        var current = ApplicationVersion.Read(root);
        if (requestedVersion != null)
        {
            ApplicationVersion.Validate(requestedVersion);
            if (requestedVersion == current)
            {
                throw new ArgumentException($"The application version is already {current}.");
            }

            Console.WriteLine($"Update {ApplicationVersion.FileName} from {current} to {requestedVersion} without staging or committing.");
            if (confirm(requestedVersion) != requestedVersion)
            {
                throw new InvalidOperationException("Cancelled without making changes.");
            }

            if (ApplicationVersion.Read(root) != current)
            {
                throw new InvalidOperationException("Version changed during confirmation. Restart the check.");
            }

            ApplicationVersion.Write(root, requestedVersion);
            Console.WriteLine("Review and commit the version change. Tag the reviewed main commit after CI passes.");
            return;
        }

        var tag = $"v{current}";
        var revision = CleanMain(git);
        var previous = action == "Retag" ? ReleaseRetag.Inspect(git, tag, revision) : null;
        if (previous == null)
        {
            CheckAvailable(git, tag);
        }

        CheckCi(fetch, revision);
        DependencyOverview.Parse(File.ReadAllBytes(Path.Combine(root, DependencyOverview.FileName)));

        if (new FileInfo(Path.Combine(root, "THIRD-PARTY-NOTICES.txt")).Length == 0)
        {
            throw new InvalidDataException("Third-party notices are empty.");
        }

        if (previous != null)
        {
            Console.WriteLine($"Move {tag} from {previous.Commit} to {revision}. This starts full release verification.");
            Console.WriteLine("Confirm owner authorization for a failed attempt with no versioned GHCR image, public release or distributed assets.");
            Console.WriteLine("Remove stale draft assets and refresh draft metadata before confirming. The helper does not check publication status.");
        }
        else
        {
            Console.WriteLine($"Tag and push {tag} at {revision}. Pushing starts the release workflow.");
        }

        Console.WriteLine("Confirm rights, source delivery, security, tag protection and remaining release gates.");

        var prompt = previous != null ? $"Retag {tag} {previous.Commit} -> {revision}" : tag;

        if (confirm(prompt) != prompt)
        {
            throw new InvalidOperationException("Cancelled without making changes.");
        }

        if (CleanMain(git) != revision)
        {
            throw new InvalidOperationException("Main changed during confirmation. Restart the check.");
        }

        if (previous != null)
        {
            previous.Move(root, git, revision);
            Console.WriteLine($"Moved {tag}. Verify the new release run and review the new bundle before approval.");
            return;
        }

        CheckAvailable(git, tag);
        git(["tag", "-a", tag, "-m", $"POCKET MONkEY {current}", revision]);
        git(["push", "origin", $"refs/tags/{tag}"]);
        Console.WriteLine($"Pushed {tag}. Review the draft and approve publication separately.");
    }

    private static string CleanMain(Func<string[], string> git)
    {
        if (git(["status", "--porcelain", "--untracked-files=normal"]).Length > 0 ||
            git(["branch", "--show-current"]) != "main")
        {
            throw new InvalidOperationException("A clean main checkout is required.");
        }

        const string origin = @"\A(https://github\.com/|git@github\.com:|ssh://git@github\.com/)eG-dev/MONkEY(?:\.git)?/?\z";

        if (!Regex.IsMatch(git(["remote", "get-url", "origin"]), origin, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant) ||
            !Regex.IsMatch(git(["remote", "get-url", "--push", "--all", "origin"]), origin, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant))
        {
            throw new InvalidOperationException("Origin must identify the eG-dev/MONkEY GitHub repository.");
        }

        var revision = git(["rev-parse", "HEAD"]);

        if (git(["ls-remote", "--heads", "origin", "refs/heads/main"]) != $"{revision}\trefs/heads/main")
        {
            throw new InvalidOperationException("Local main must exactly match origin/main. Fetch and update it first.");
        }

        return revision;
    }

    private static void CheckAvailable(Func<string[], string> git, string tag)
    {
        if (git(["tag", "--list", tag]).Length > 0 ||
            git(["ls-remote", "--tags", "origin", $"refs/tags/{tag}"]).Length > 0)
        {
            throw new InvalidOperationException($"Tag {tag} already exists locally or on origin.");
        }
    }

    private static void CheckCi(Func<string, JsonElement> fetch, string revision)
    {
        var response = fetch($"repos/eG-dev/MONkEY/actions/workflows/ci.yml/runs?branch=main&event=push&head_sha={revision}&per_page=10");
        var latest = response.GetProperty("workflow_runs").EnumerateArray()
            .Where(item => item.GetProperty("head_sha").GetString() == revision
                && item.GetProperty("head_branch").GetString() == "main"
                && item.GetProperty("event").GetString() == "push")
            .OrderByDescending(item => item.GetProperty("run_number").GetInt64())
            .FirstOrDefault();

        if (latest.ValueKind != JsonValueKind.Object || latest.GetProperty("status").GetString() != "completed" ||
            latest.GetProperty("conclusion").GetString() != "success")
        {
            throw new InvalidOperationException($"The latest main CI run must have succeeded for {revision}.");
        }

        Console.WriteLine($"Verified main CI at {latest.GetProperty("html_url").GetString()}");
    }
}
