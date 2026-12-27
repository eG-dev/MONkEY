using System.Text.RegularExpressions;
using Markdig;
using Markdig.Extensions.AutoIdentifiers;
using Markdig.Renderers.Html;
using Markdig.Syntax;
using Markdig.Syntax.Inlines;
using static PocketMonkey.Tools.Repository.RepositoryChecks;

namespace PocketMonkey.Tools.Repository;

internal static class Documentation
{
    private static readonly MarkdownPipeline Pipeline = new MarkdownPipelineBuilder()
        .UseAutoIdentifiers(AutoIdentifierOptions.GitHub)
        .UsePipeTables()
        .UsePreciseSourceLocation()
        .Build();

    public static MarkdownDocument Parse(string source) => Markdown.Parse(source, Pipeline);

    public static void CheckAnchor(string target, string fragment)
    {
        if (fragment.Length > 1 && target.EndsWith(".md", StringComparison.Ordinal))
        {
            var id = Uri.UnescapeDataString(fragment[1..]);
            var headings = Parse(File.ReadAllText(target)).Descendants<HeadingBlock>();
            Require(headings.Any(heading => heading.GetAttributes().Id == id), $"Missing anchor {target}{fragment}.");
        }
    }

    public static void Check()
    {
        string[] directories = [".github/instructions", ".github/skills", "docs/ADR", "docs/wiki", "docs/architecture", "docs/design"];
        var files = directories.SelectMany(directory => Directory.EnumerateFiles(directory, "*.md", SearchOption.AllDirectories))
            .Append("README.md")
            .Append(".github/copilot-instructions.md");
        var count = 0;

        foreach (var file in files)
        {
            var source = File.ReadAllText(file);
            var skill = Path.GetFileName(file) == "SKILL.md";

            if (file.StartsWith(".github/instructions", StringComparison.Ordinal) || skill)
            {
                var metadata = Regex.Match(source, @"\A---\r?\n([\s\S]*?)\r?\n---\r?\n");
                Require(metadata.Success, $"Missing metadata in {file}.");
                var data = ReadYaml(metadata.Groups[1].Value);
                Require(!string.IsNullOrWhiteSpace(data["description"]?.GetValue<string>()) &&
                    !string.IsNullOrWhiteSpace(data[skill ? "name" : "applyTo"]?.GetValue<string>()), $"Invalid metadata in {file}.");
            }

            foreach (var link in Parse(source).Descendants<LinkInline>())
            {
                var url = link.Url ?? "";

                if (Regex.IsMatch(url, "^[a-zA-Z][a-zA-Z0-9+.-]*:"))
                {
                    continue;
                }

                var parts = url.Split('#', 2);
                var target = parts[0].Length == 0 ? file : Path.Combine(Path.GetDirectoryName(file)!, Uri.UnescapeDataString(parts[0]));
                Require(Path.Exists(target), $"Broken link in {file} to {url}.");

                if (parts.Length == 2)
                {
                    CheckAnchor(target, "#" + parts[1]);
                }

                count++;
            }
        }

        Console.WriteLine($"Verified instruction metadata and {count} local documentation links.");
    }
}
