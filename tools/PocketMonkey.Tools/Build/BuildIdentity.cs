using System.ComponentModel;
using System.Text.RegularExpressions;
using PocketMonkey.Tools.Commands;

namespace PocketMonkey.Tools.Build;

internal sealed record BuildIdentity
{
    public required int SchemaVersion { get; init; }

    public required string Version { get; init; }

    public required string? Revision { get; init; }

    public required bool? Dirty { get; init; }

    public required string Kind { get; init; }

    public required string? ReleaseTag { get; init; }

    public required string? RepositoryUrl { get; init; }

    public required string? SourceUrl { get; init; }

    public required string LicenseSha256 { get; init; }

    public static BuildIdentity Capture(string root, string version, string hash, string? tag, string? repository)
    {
        string? top;

        try
        {
            top = CommandLine.Git(root, "rev-parse", "--show-toplevel");
        }
        catch (Exception error) when (error is InvalidOperationException or Win32Exception)
        {
            top = null;
        }

        string? revision = null;
        bool? dirty = null;

        if (top is not null && Path.GetRelativePath(root, top) == ".")
        {
            revision = CommandLine.Git(root, "rev-parse", "--verify", "HEAD");
            dirty = CommandLine.Git(root, "status", "--porcelain", "--untracked-files=normal").Length != 0;
        }

        if (tag is not null && (tag != $"v{version}" || revision is null ||
            CommandLine.Git(root, "rev-parse", "--verify", $"refs/tags/{tag}^{{commit}}") != revision))
        {
            throw new InvalidDataException("Release tag must match the application version and point to HEAD.");
        }

        var url = CanonicalRepository(repository);

        return new BuildIdentity
        {
            SchemaVersion = 1,
            Version = version,
            Revision = revision,
            Dirty = dirty,
            Kind = tag is null ? "development" : "release",
            ReleaseTag = tag,
            RepositoryUrl = url,
            SourceUrl = Source(url, revision, dirty),
            LicenseSha256 = hash
        };
    }

    public void Validate(string version, string hash)
    {
        if (SchemaVersion != 1 || Version != version || LicenseSha256 != hash || Kind is not ("development" or "release"))
        {
            throw new InvalidDataException("Build metadata, version or license hash is invalid.");
        }

        if ((Revision is null) != (Dirty is null) ||
            Revision is not null && !Regex.IsMatch(Revision, @"\A(?:[0-9a-f]{40}|[0-9a-f]{64})\z") ||
            RepositoryUrl != CanonicalRepository(RepositoryUrl) || SourceUrl != Source(RepositoryUrl, Revision, Dirty))
        {
            throw new InvalidDataException("Invalid build provenance.");
        }

        if (Kind == "release" ? ReleaseTag != $"v{version}" || SourceUrl is null : ReleaseTag is not null)
        {
            throw new InvalidDataException("Only a clean release with a repository URL may claim a matching tag.");
        }
    }

    public Dictionary<string, string> Labels() => new()
    {
        ["BUILD_VERSION"] = Version,
        ["BUILD_REVISION"] = Revision ?? "unavailable",
        ["BUILD_DIRTY"] = Dirty?.ToString().ToLowerInvariant() ?? "null",
        ["BUILD_KIND"] = Kind,
        ["BUILD_REPOSITORY"] = RepositoryUrl ?? ""
    };

    private static string? Source(string? url, string? revision, bool? dirty) =>
        url is not null && dirty is false ? $"{url}/tree/{revision}" : null;

    private static string? CanonicalRepository(string? value)
    {
        if (string.IsNullOrEmpty(value))
        {
            return null;
        }

        var url = value.TrimEnd('/');

        if (url.EndsWith(".git", StringComparison.Ordinal))
        {
            url = url[..^4];
        }

        if (!Regex.IsMatch(url, @"\Ahttps://github\.com/[a-zA-Z0-9_-]+/[a-zA-Z0-9_.-]+\z") ||
            new Uri(url).AbsoluteUri != url)
        {
            throw new InvalidDataException("Expected a public HTTPS GitHub repository URL without credentials or query parameters.");
        }

        return url;
    }
}
