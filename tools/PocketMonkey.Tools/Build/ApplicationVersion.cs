using System.Text.RegularExpressions;
using System.Xml.Linq;

namespace PocketMonkey.Tools.Build;

internal static class ApplicationVersion
{
    internal const string FileName = "Directory.Build.props";

    public static string Read(string root)
    {
        var document = XElement.Load(Path.Combine(root, FileName));
        var prefix = document.Descendants("VersionPrefix").Single().Value;
        var suffix = document.Descendants("VersionSuffix").SingleOrDefault()?.Value;
        var version = suffix is null ? prefix : $"{prefix}-{suffix}";

        Validate(version);

        if (prefix.Contains('-') || document.Descendants("Version").Any())
        {
            throw new InvalidDataException("Use VersionPrefix and an optional VersionSuffix as the sole application version.");
        }

        return version;
    }

    public static void Validate(string version)
    {
        var match = Regex.Match(version, @"\A(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?\z");

        if (!match.Success || match.Groups[1].Value.Split('.').Any(part => Regex.IsMatch(part, "^0[0-9]+$")))
        {
            throw new InvalidDataException("Use strict SemVer such as 1.0.0 or 1.1.0-beta.1 without a v prefix.");
        }
    }

    public static void Write(string root, string version)
    {
        Validate(version);

        var path = Path.Combine(root, FileName);
        var document = XElement.Load(path, LoadOptions.PreserveWhitespace);
        var parts = version.Split('-', 2);
        var prefix = document.Descendants("VersionPrefix").Single();
        prefix.Value = parts[0];

        var suffix = document.Descendants("VersionSuffix").SingleOrDefault();

        if (suffix is not null)
        {
            if (suffix.PreviousNode is XText whitespace && string.IsNullOrWhiteSpace(whitespace.Value))
            {
                whitespace.Remove();
            }

            suffix.Remove();
        }

        if (parts.Length == 2)
        {
            prefix.AddAfterSelf("\n    ", new XElement("VersionSuffix", parts[1]));
        }

        File.WriteAllText(path, document.ToString(SaveOptions.DisableFormatting).ReplaceLineEndings("\n") + "\n");

        if (Read(root) != version)
        {
            throw new InvalidDataException("Version update did not persist.");
        }
    }
}
