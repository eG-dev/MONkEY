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

        Execute(root, options.GetValueOrDefault("--action"), options.GetValueOrDefault("--version"),
            arguments => CommandLine.Git(root, arguments), FetchRuns, Confirm);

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
        if (action is not ("Tag" or "Prepare") || (action == "Prepare") != (requestedVersion is not null))
        {
            throw new ArgumentException("Choose --action Prepare --version <version> or --action Tag.");
        }

        var current = ApplicationVersion.Read(root);
        var version = requestedVersion ?? current;
        ApplicationVersion.Validate(version);

        if (requestedVersion == current)
        {
            throw new ArgumentException($"The application version is already {current}.");
        }

        var tag = $"v{version}";
        var branch = $"prepare-{version}";
        var revision = CleanMain(git);

        CheckAvailable(git, tag, branch, action);

        if (action == "Prepare")
        {
            Console.WriteLine($"Create and push {branch} from main ({revision}) with version {version}.");
        }
        else
        {
            CheckCi(fetch(revision), revision);
            DependencyOverview.Parse(File.ReadAllBytes(Path.Combine(root, DependencyOverview.FileName)));

            if (new FileInfo(Path.Combine(root, "THIRD-PARTY-NOTICES.txt")).Length == 0)
            {
                throw new InvalidDataException("Third-party notices are empty.");
            }

            Console.WriteLine($"Tag and push {tag} at {revision}. Pushing starts the release workflow.");
            Console.WriteLine("Confirm rights, source delivery, security, tag protection and remaining release gates.");
        }

        var prompt = action == "Prepare" ? branch : tag;

        if (confirm(prompt) != prompt)
        {
            throw new InvalidOperationException("Cancelled without making changes.");
        }

        if (CleanMain(git) != revision)
        {
            throw new InvalidOperationException("Main changed during confirmation. Restart the check.");
        }

        CheckAvailable(git, tag, branch, action);

        if (action == "Prepare")
        {
            git(["switch", "-c", branch, revision]);
            ApplicationVersion.Write(root, version);
            git(["add", "--", ApplicationVersion.FileName]);
            git(["commit", "-m", $"Prepare {version} version"]);
            git(["push", "--set-upstream", "origin", branch]);
            Console.WriteLine($"Open and merge a PR for {branch}. Tag the reviewed main commit afterwards.");
        }
        else
        {
            git(["tag", "-a", tag, "-m", $"POCKET MONkEY {version}", revision]);
            git(["push", "origin", $"refs/tags/{tag}"]);
            Console.WriteLine($"Pushed {tag}. Review the draft and approve publication separately.");
        }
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

    private static void CheckAvailable(Func<string[], string> git, string tag, string branch, string action)
    {
        if (git(["tag", "--list", tag]).Length > 0 ||
            git(["ls-remote", "--tags", "origin", $"refs/tags/{tag}"]).Length > 0)
        {
            throw new InvalidOperationException($"Tag {tag} already exists locally or on origin.");
        }

        if (action == "Prepare" && (git(["branch", "--list", branch]).Length > 0 ||
            git(["ls-remote", "--heads", "origin", $"refs/heads/{branch}"]).Length > 0))
        {
            throw new InvalidOperationException($"Branch {branch} already exists locally or on origin.");
        }
    }

    private static JsonElement FetchRuns(string revision)
    {
        using var client = new HttpClient();
        client.DefaultRequestHeaders.UserAgent.ParseAdd("POCKET-MONkEY-release-helper");
        client.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");

        var uri = $"https://api.github.com/repos/eG-dev/MONkEY/actions/workflows/ci.yml/runs?branch=main&event=push&head_sha={revision}&per_page=10";
        var json = client.GetStringAsync(uri).GetAwaiter().GetResult();

        return JsonSerializer.Deserialize<JsonElement>(json);
    }

    private static void CheckCi(JsonElement response, string revision)
    {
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
