using System.Globalization;
using System.Text.Json;

namespace PocketMonkey.Tools.Build;

internal sealed class DependencyOverview
{
    public const string FileName = "notices/dependency-graph.spdx.json";

    public int SchemaVersion => 1;

    public required string Created { get; init; }

    public required Entry[] Entries { get; init; }

    internal sealed class Entry
    {
        public required string Id { get; init; }

        public required string Name { get; init; }

        public string? Version { get; init; }

        public string? LicenseExpression { get; init; }
    }

    public static DependencyOverview Parse(byte[] bytes)
    {
        using var document = JsonDocument.Parse(bytes);
        var sbom = document.RootElement;
        var creation = sbom.GetProperty("creationInfo");
        var created = creation.GetProperty("created").GetString();

        if (sbom.GetProperty("spdxVersion").GetString() != "SPDX-2.3" ||
            !creation.GetProperty("creators").EnumerateArray().Any(item => item.GetString() == "Tool: GitHub.com-Dependency-Graph") ||
            !DateTime.TryParseExact(created, "yyyy-MM-dd'T'HH:mm:ss'Z'", CultureInfo.InvariantCulture, DateTimeStyles.None, out _))
        {
            throw new InvalidDataException("Expected a dated GitHub dependency graph export in SPDX 2.3 format.");
        }

        var roots = sbom.GetProperty("relationships").EnumerateArray()
            .Where(item => item.GetProperty("spdxElementId").GetString() == "SPDXRef-DOCUMENT"
                && item.GetProperty("relationshipType").GetString() == "DESCRIBES")
            .Select(item => item.GetProperty("relatedSpdxElement").GetString())
            .ToHashSet(StringComparer.Ordinal);

        var ids = new HashSet<string>(StringComparer.Ordinal);
        var entries = new List<Entry>();

        foreach (var package in sbom.GetProperty("packages").EnumerateArray())
        {
            var id = Text(package, "SPDXID");
            var name = Text(package, "name");

            if (id is null || name is null || !ids.Add(id))
            {
                throw new InvalidDataException("Missing package name or missing or duplicate SPDX identifier.");
            }

            var entry = new Entry
            {
                Id = id,
                Name = name,
                Version = Text(package, "versionInfo"),
                LicenseExpression = Text(package, "licenseConcluded") ?? Text(package, "licenseDeclared")
            };

            if (!roots.Contains(id))
            {
                entries.Add(entry);
            }
        }

        if (entries.Count == 0 || roots.Count == 0 || roots.Any(root => root is null || !ids.Contains(root)))
        {
            throw new InvalidDataException("SBOM must include dependencies and identify its root package.");
        }

        return new DependencyOverview
        {
            Created = created!,
            Entries = entries.OrderBy(entry => entry.Name, StringComparer.Ordinal)
                .ThenBy(entry => entry.Id, StringComparer.Ordinal)
                .ToArray()
        };
    }

    private static string? Text(JsonElement package, string field)
    {
        var text = package.TryGetProperty(field, out var value) ? value.GetString() : null;

        if (text is null or "NONE" or "NOASSERTION")
        {
            return null;
        }

        if (string.IsNullOrWhiteSpace(text) || text.IndexOfAny(['\r', '\n', '\0']) >= 0)
        {
            throw new InvalidDataException($"Invalid SPDX field '{field}'.");
        }

        return text;
    }
}
