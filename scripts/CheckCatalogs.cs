using System.Text.RegularExpressions;
using System.Xml.Linq;

var english = ReadCatalog("DisplayText.resx");
var german = ReadCatalog("DisplayText.de.resx");

foreach (var key in english.Keys.Union(german.Keys))
{
    if (!english.TryGetValue(key, out var expected) || !german.TryGetValue(key, out var actual))
    {
        throw new InvalidDataException($"Missing '{key}' in the {(english.ContainsKey(key) ? "German" : "English")} catalog.");
    }

    if (!expected.SequenceEqual(actual))
    {
        throw new InvalidDataException($"Translation placeholders differ for '{key}'.");
    }
}

Console.WriteLine($"Validated {english.Count} translation keys in English and German.");

static Dictionary<string, string[]> ReadCatalog(string file)
{
    var path = Path.Combine("app", "PocketMonkey.Host", "Components", "Localization", file);
    var root = XElement.Load(path);
    var catalog = new Dictionary<string, string[]>(StringComparer.Ordinal);
    var placeholder = new Regex(@"\{[a-zA-Z0-9_]+\}");

    if (root.Name != "root" || !root.Elements("data").Any())
    {
        throw new InvalidDataException($"{file} must contain translation entries under <root>.");
    }

    foreach (var entry in root.Elements("data"))
    {
        var key = entry.Attribute("name")?.Value;
        var value = entry.Element("value")?.Value;

        if (string.IsNullOrWhiteSpace(key) || string.IsNullOrWhiteSpace(value))
        {
            throw new InvalidDataException($"{file} contains an empty key or value at '{key}'.");
        }

        if (placeholder.Replace(value, "").IndexOfAny(['{', '}']) >= 0)
        {
            throw new InvalidDataException($"{file} contains invalid placeholders for '{key}'.");
        }

        var placeholders = placeholder.Matches(value)
            .Select(match => match.Value)
            .Order(StringComparer.Ordinal)
            .ToArray();

        if (!catalog.TryAdd(key, placeholders))
        {
            throw new InvalidDataException($"{file} contains duplicate key '{key}'.");
        }
    }

    return catalog;
}
