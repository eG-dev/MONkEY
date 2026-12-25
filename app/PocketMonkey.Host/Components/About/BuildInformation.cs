using System.Text.Json;

namespace PocketMonkey.Host.Components.About;

public sealed class BuildInformation
{
    private readonly string directory = Path.Combine(AppContext.BaseDirectory, "wwwroot", "about");

    public BuildInformation()
    {
        var metadata = Path.Combine(directory, "build-info.json");

        if (File.Exists(metadata))
        {
            var build = JsonSerializer.Deserialize<JsonElement>(File.ReadAllText(metadata));
            Version = build.GetProperty("version").GetString()!;
            Revision = build.GetProperty("revision").GetString();
            Repository = build.GetProperty("repositoryUrl").GetString();
            Source = build.GetProperty("sourceUrl").GetString();
            RevisionKey = build.GetProperty("kind").GetString() == "release"
                ? "about.releaseRevision"
                : build.GetProperty("dirty").ValueKind == JsonValueKind.True
                    ? "about.dirtyRevision"
                    : "about.developmentRevision";
        }

        var overview = Path.Combine(directory, "third-party.json");

        if (File.Exists(overview))
        {
            var snapshot = JsonSerializer.Deserialize<JsonElement>(File.ReadAllText(overview));
            Created = snapshot.GetProperty("created").GetDateTimeOffset();
            Entries = snapshot.GetProperty("entries").EnumerateArray().ToArray();
        }
    }

    public string Version { get; } = "development";
    public string? Revision { get; }
    public string? Repository { get; }
    public string? Source { get; }
    public string RevisionKey { get; } = "about.revisionUnavailable";
    public DateTimeOffset? Created { get; }
    public IReadOnlyList<JsonElement> Entries { get; } = [];

    public string ReadLicense()
    {
        var file = Path.Combine(directory, "AGPL-3.0-only.txt");

        return File.Exists(file) ? File.ReadAllText(file) : string.Empty;
    }
}
