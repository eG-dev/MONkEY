using System.Text.RegularExpressions;

// Build only the public click demo. Keep relative links valid under a Pages project path.
const string design = "docs/design";
const string prototypes = design + "/prototypes";
const string icons = ".agents/skills/ui-design/assets/icons";
const string vendor = prototypes + "/shared/vendor";
const string output = ".local/pages";
var revision = Environment.GetEnvironmentVariable("GITHUB_SHA") ?? Guid.NewGuid().ToString("N");
var assetReference = new Regex("""["'][./\w-]+\.(?:css|js|png|woff2)(?=["'])""");

if (Directory.Exists(output))
{
    throw new IOException($"Move the previous {output} preview aside before building a new package.");
}

void Write(string path, string content)
{
    var target = Path.Combine(output, path);
    Directory.CreateDirectory(Path.GetDirectoryName(target)!);
    // Include CSS imports, lazy scripts and seed portraits as well as HTML references.
    File.WriteAllText(target, assetReference.Replace(content, match => $"{match.Value}?v={revision}"));
}

void Copy(string source, string? destination = null)
{
    if (destination is null && !source.StartsWith(vendor, StringComparison.Ordinal)
        && Path.GetExtension(source) is ".css" or ".js")
    {
        Write(source, File.ReadAllText(source));
        return;
    }

    var target = Path.Combine(output, destination ?? source);
    Directory.CreateDirectory(Path.GetDirectoryName(target)!);
    File.Copy(source, target);
}

Copy("LICENSE");
Write($"{prototypes}/shared/revision.txt", revision);
Copy($"{icons}/lucide.min.js", $"{vendor}/lucide/lucide.min.js");
Copy($"{icons}/LICENSE", $"{vendor}/lucide/LICENSE.txt");
Copy($"{vendor}/alpinejs/alpine.min.js");
Copy($"{vendor}/alpinejs/LICENSE.md");
Copy($"{design}/design-system/styles.css");

foreach (var (folder, pattern) in new[]
{
    ("design-system/styles", "*.css"), ("assets/fonts/Roboto", "*.woff2"), ("assets/fonts/Roboto", "*.txt"),
    ("assets/images", "*.png"), ("assets/images/accounts", "*.png"), ("prototypes/shared", "*.js"),
    ("prototypes/shared", "*.css")
})
{
    foreach (var file in Directory.EnumerateFiles($"{design}/{folder}", pattern))
    {
        Copy(file);
    }
}

foreach (var view in new[] { "accounts-overview", "accounts", "account-details", "administration", "login" })
{
    var folder = $"{prototypes}/{view}";
    Copy($"{folder}/{view}.js");
    var path = $"{folder}/index.html";
    var html = File.ReadAllText(path)
        .Replace("../../../../.agents/skills/ui-design/assets/icons/", "../shared/vendor/lucide/")
        .Replace("../../../../.agents/skills/ui-design/assets/prototyping/prototype-review.css", "../shared/demo.css")
        .Replace("../../../../.agents/skills/ui-design/assets/prototyping/prototype-review.js", "../shared/demo.js")
        .Replace("""<script src="design-notes.js"></script>""", "");

    if (html.Contains(".agents/") || html.Contains("design-notes") || !html.Contains("../shared/demo.js")
        || !html.Contains("../shared/demo.css") || !html.Contains("../shared/vendor/lucide/lucide.min.js"))
    {
        throw new InvalidDataException($"Unexpected prototype dependencies in {path}.");
    }

    Write(path, html);
}

Write("index.html", $"""
    <!doctype html>
    <html lang="en">
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="refresh" content="0;url={prototypes}/accounts-overview/index.html?v={revision}">
    <title>POCKET MONkEY · Demo</title>
    <a href="{prototypes}/accounts-overview/index.html">POCKET MONkEY · Demo</a>
    </html>
    """);
Console.WriteLine($"Demo ready: {output}/index.html");
