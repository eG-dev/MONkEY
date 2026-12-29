using System.Text.Json;
using PocketMonkey.Tools.Commands;

namespace PocketMonkey.Tools.Build;

internal sealed class ReleaseRetag
{
    private const string Repository = "repos/eG-dev/MONkEY";

    public required string Tag { get; init; }
    public required string Commit { get; init; }
    public required string ObjectId { get; init; }

    public static ReleaseRetag Inspect(Func<string[], string> git, string tag, string revision)
    {
        var reference = $"refs/tags/{tag}";
        var remote = git(["ls-remote", "--refs", "origin", reference]);
        if (remote.Length == 0 || git(["tag", "--list", tag]).Length == 0)
        {
            throw new InvalidOperationException($"Retag requires an existing local and remote {tag}. Fetch the original tag first.");
        }

        var objectId = git(["rev-parse", reference]);
        if (remote != $"{objectId}\t{reference}" || git(["cat-file", "-t", objectId]) != "tag")
        {
            throw new InvalidOperationException($"Local and remote {tag} must be the same annotated tag.");
        }

        var commit = git(["rev-parse", $"{objectId}^{{commit}}"]);
        if (commit == revision || git(["merge-base", commit, revision]) != commit)
        {
            throw new InvalidOperationException($"Main must be a newer descendant of {tag}.");
        }

        return new ReleaseRetag { Tag = tag, Commit = commit, ObjectId = objectId };
    }

    public void CheckUnpublished(Func<string, JsonElement> fetch)
    {
        if (!fetch(Repository).GetProperty("permissions").GetProperty("push").GetBoolean())
        {
            throw new InvalidOperationException("Repository push access is required to inspect release drafts.");
        }

        var releases = Pages(fetch, $"{Repository}/releases")
            .Where(item => item.GetProperty("tag_name").GetString() == Tag)
            .ToArray();
        if (releases.Length > 1 || releases.Any(item => !item.GetProperty("draft").GetBoolean()
            || item.GetProperty("published_at").ValueKind != JsonValueKind.Null
            || item.GetProperty("assets").GetArrayLength() != 0
            || item.GetProperty("prerelease").GetBoolean() != Tag.Contains('-')))
        {
            throw new InvalidOperationException($"Found a published release, conflicting draft or existing release assets for {Tag}.");
        }

        if (releases.Length == 1)
        {
            Console.WriteLine($"Review and refresh the asset-free draft before confirming: {releases[0].GetProperty("html_url").GetString()}");
        }

        var versions = Pages(fetch, "users/eG-dev/packages/container/monkey/versions");
        if (versions.Any(item => item.GetProperty("metadata").GetProperty("container").GetProperty("tags")
            .EnumerateArray().Any(tag => tag.GetString() == Tag[1..])))
        {
            throw new InvalidOperationException($"GHCR already contains version {Tag[1..]}.");
        }

        var runs = Pages(fetch, $"{Repository}/actions/workflows/ghcr-release.yml/runs?branch={Tag}", "workflow_runs")
            .OrderByDescending(run => run.GetProperty("run_number").GetInt64())
            .ToArray();
        if (runs.Length == 0 || runs[0].GetProperty("head_sha").GetString() != Commit
            || runs[0].GetProperty("conclusion").GetString() != "failure"
            || runs.Any(run => run.GetProperty("head_branch").GetString() != Tag
                || run.GetProperty("status").GetString() != "completed"
                || run.GetProperty("conclusion").GetString() == "success"))
        {
            throw new InvalidOperationException($"Expected a failed release for {Tag} at {Commit}, with no active or successful runs.");
        }
    }

    private static IEnumerable<JsonElement> Pages(Func<string, JsonElement> fetch, string path, string? property = null)
    {
        var separator = path.Contains('?') ? '&' : '?';
        for (var page = 1; ; page++)
        {
            var response = fetch($"{path}{separator}per_page=100&page={page}");
            var items = property == null ? response : response.GetProperty(property);
            foreach (var item in items.EnumerateArray())
            {
                yield return item;
            }

            if (items.GetArrayLength() < 100)
            {
                yield break;
            }
        }
    }

    public void Move(string root, Func<string[], string> git, string revision)
    {
        if (Inspect(git, Tag, revision).ObjectId != ObjectId)
        {
            throw new InvalidOperationException($"{Tag} changed during confirmation.");
        }

        // Create the annotated object without moving the local ref before the remote accepts it.
        var tagger = git(["var", "GIT_COMMITTER_IDENT"]);
        var content = $"object {revision}\ntype commit\ntag {Tag}\ntagger {tagger}\n\nPOCKET MONkEY {Tag[1..]}\n";
        var replacement = CommandLine.GitWithInput(root, content, "mktag");
        var reference = $"refs/tags/{Tag}";
        git(["push", $"--force-with-lease={reference}:{ObjectId}", "origin", $"{replacement}:{reference}"]);
        git(["update-ref", reference, replacement, ObjectId]);
    }
}
