using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Markdig;
using Markdig.Syntax;
using Markdig.Syntax.Inlines;
using PocketMonkey.Tools.Repository;
using static PocketMonkey.Tools.Repository.RepositoryChecks;

namespace PocketMonkey.Tools.Wiki;

internal sealed class WikiContent
{
    internal const string Repository = "eG-dev/MONkEY";
    internal const string Manifest = ".pocket-monkey-wiki.json";
    private const string RepositoryUrl = "https://github.com/" + Repository;
    private const string WikiUrl = RepositoryUrl + "/wiki";

    private sealed record Page(string Slug, string Title, string Group, string? Source)
    {
        public string RelativePath => Source ?? Slug + ".md";
    }

    private sealed record Asset(string Source, string Destination);
    private sealed record Navigation(int SchemaVersion, string Repository, Page[] Pages, Asset[] Assets, Dictionary<string, string>? Bootstrap);
    internal sealed record Ownership(int SchemaVersion, string Repository, string SourceRevision, SortedDictionary<string, string> Files);

    internal static readonly JsonSerializerOptions Json = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = true
    };

    private readonly Dictionary<string, Page> pages = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, string> images = new(StringComparer.OrdinalIgnoreCase);
    private readonly string root;
    internal Dictionary<string, byte[]> Files { get; } = new(StringComparer.Ordinal);
    internal Dictionary<string, string>? Bootstrap { get; }
    internal string Revision { get; }

    internal static string Hash(byte[] bytes) => Convert.ToHexStringLower(SHA256.HashData(bytes));

    internal static string SafePath(string root, string relative)
    {
        for (var directory = new DirectoryInfo(root); directory != null; directory = directory.Parent)
        {
            Require(directory.LinkTarget == null, $"Symlink directory {directory.Name}.");
        }

        var path = Path.GetFullPath(root);

        foreach (var part in relative.Split('/'))
        {
            Require(Regex.IsMatch(part, @"\A[A-Za-z0-9_.-]+\z") && part is not "." and not ".." &&
                !part.Equals(".git", StringComparison.OrdinalIgnoreCase), $"Unsafe Wiki path {relative}.");
            path = Path.Combine(path, part);
            Require(new FileInfo(path).LinkTarget == null && new DirectoryInfo(path).LinkTarget == null, $"Symlink in {relative}.");
        }

        return path;
    }

    internal WikiContent(string directory, string revision)
    {
        Require(Regex.IsMatch(revision, @"\A[a-f0-9]{40}\z"), "Expected a full Git revision.");
        Revision = revision;
        root = Path.GetFullPath(directory);
        var source = SafePath(root, "docs/wiki");
        var navigation = JsonSerializer.Deserialize<Navigation>(File.ReadAllText(SafePath(source, "navigation.json")), Json)
            ?? throw new InvalidDataException("Missing Wiki navigation.");

        Require(navigation.SchemaVersion == 1 && navigation.Repository == Repository, "Invalid Wiki navigation.");
        Bootstrap = navigation.Bootstrap;
        var slugs = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var page in navigation.Pages)
        {
            Require(Regex.IsMatch(page.Slug, @"\A[A-Z][A-Za-z0-9-]*\z") && slugs.Add(page.Slug) &&
                page.RelativePath.EndsWith(".md", StringComparison.Ordinal) && !string.IsNullOrWhiteSpace(page.Group) &&
                !string.IsNullOrWhiteSpace(page.Title), $"Invalid or duplicate Wiki page {page.Slug}.");
            Require(pages.TryAdd(SafePath(source, page.RelativePath), page), $"Duplicate source {page.RelativePath}.");
        }

        Require(navigation.Pages.Any(page => page.Slug == "Home"), "Wiki Home required.");
        var destinations = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var asset in navigation.Assets)
        {
            var name = asset.Destination;
            var path = SafePath(root, asset.Source);
            SafePath(source, name);
            Require(name.StartsWith("assets/", StringComparison.Ordinal) && Regex.IsMatch(name, @"\.(png|jpe?g|gif)$", RegexOptions.IgnoreCase) &&
                destinations.Add(name) && images.TryAdd(path, name), $"Invalid or duplicate Wiki image {name}.");
            Files.Add(name, File.ReadAllBytes(path));
        }

        foreach (var (file, page) in pages)
        {
            var path = $"docs/wiki/{page.RelativePath}";
            var text = RewriteLinks(file) + "\n\n---\n\n"
                + $"[Edit source]({RepositoryUrl}/edit/main/{path}) | [Source snapshot]({RepositoryUrl}/blob/{revision}/{path})\n";
            Files.Add(page.Slug + ".md", Encoding.UTF8.GetBytes(text));
        }

        var sidebar = new StringBuilder();

        foreach (var group in navigation.Pages.GroupBy(page => page.Group))
        {
            sidebar.Append($"## {group.Key}\n\n");

            foreach (var page in group)
            {
                sidebar.Append($"- [{page.Title}]({WikiUrl}/{page.Slug})\n");
            }

            sidebar.Append('\n');
        }

        Files.Add("_Sidebar.md", Encoding.UTF8.GetBytes(sidebar.ToString()));
        Files.Add("_Footer.md", Encoding.UTF8.GetBytes(
            $"English documentation from [source {revision[..7]}]({RepositoryUrl}/tree/{revision}). Use matching release assets for version-specific deployment.\n"));
        var hashes = new SortedDictionary<string, string>(StringComparer.Ordinal);

        foreach (var (path, bytes) in Files)
        {
            hashes.Add(path, Hash(bytes));
        }

        var state = new Ownership(1, Repository, revision, hashes);
        Files.Add(Manifest, Encoding.UTF8.GetBytes(JsonSerializer.Serialize(state, Json) + "\n"));
    }

    private string RewriteLinks(string file)
    {
        var source = File.ReadAllText(file).ReplaceLineEndings("\n");
        var tree = Documentation.Parse(source);
        Require(!tree.Descendants<HtmlBlock>().Any() && !tree.Descendants<HtmlInline>().Any(), $"Raw HTML in {file}.");

        // Rewrite only parsed destinations. Preserve GFM tables, fenced code and reference labels verbatim.
        var links = tree.Descendants<LinkInline>().ToList();
        var destinations = links.Where(link => link.Reference == null)
            .Select(link => (Span: link.UrlSpan, Url: link.Url, Image: link.IsImage))
            .Concat(tree.Descendants<LinkReferenceDefinition>()
                .Where(definition => definition.UrlSpan.Length > 0)
                .Select(definition => (Span: definition.UrlSpan, Url: definition.Url,
                    Image: links.Any(link => link.Reference == definition && link.IsImage))));
        var result = new StringBuilder(source);

        foreach (var (span, url, image) in destinations.OrderByDescending(item => item.Span.Start))
        {
            Require(!string.IsNullOrEmpty(url), $"Empty Wiki link in {file}.");
            var value = url!;

            if (Regex.IsMatch(value, "^[a-zA-Z][a-zA-Z0-9+.-]*:"))
            {
                Require(Regex.IsMatch(value, "^(https?:|mailto:)", RegexOptions.IgnoreCase), $"Unsupported scheme in {value}.");
                continue;
            }

            var parts = value.Split('#', 2);
            var path = Uri.UnescapeDataString(parts[0]);
            var fragment = parts.Length == 2 ? "#" + parts[1] : "";
            Require(!Path.IsPathRooted(path) && !path.Contains('\\'), $"Use relative Wiki links in {file}.");
            var target = path.Length == 0 ? file : Path.GetFullPath(path, Path.GetDirectoryName(file)!);
            var relative = Path.GetRelativePath(root, target).Replace('\\', '/');
            SafePath(root, relative);
            Require(Path.Exists(target), $"Missing Wiki target {value} in {file}.");
            Documentation.CheckAnchor(target, fragment);

            string replacement;

            if (image)
            {
                Require(images.TryGetValue(target, out var asset), $"Select the image {value} in navigation.json.");
                replacement = $"https://raw.githubusercontent.com/wiki/{Repository}/{asset}";
            }
            else
            {
                replacement = pages.TryGetValue(target, out var page)
                    ? $"{WikiUrl}/{page.Slug}{fragment}"
                    : $"{RepositoryUrl}/blob/{Revision}/{relative}{fragment}";
            }

            Require(span.Length > 0 && source.Substring(span.Start, span.Length) == value, $"Ambiguous Wiki URL {value} in {file}.");
            result.Remove(span.Start, span.Length).Insert(span.Start, replacement);
        }

        return result.ToString().TrimEnd();
    }
}
