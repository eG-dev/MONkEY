using PocketMonkey.Tools.Commands;

namespace PocketMonkey.Tools.Build;

internal sealed class ReleaseRetag
{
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
