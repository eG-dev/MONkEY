using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using static PocketMonkey.Tools.Repository.RepositoryChecks;
using static PocketMonkey.Tools.Wiki.WikiContent;
using static PocketMonkey.Tools.Wiki.WikiPublication;

namespace PocketMonkey.Tools.Wiki;

internal static class WikiChecks
{
    private const string Home = """
        # Home

        [Guide](users/Guide.md#section)
        [Same page](#home)
        [Repository](../../README.md#help)
        ![Logo](../test.png)
        [Reference][guide]
        ![Image reference][logo]

        [guide]: users/Guide.md#section-1
        [logo]: ../test.png

        | Item | Link |
        | --- | --- |
        | Guide | [Open](users/Guide.md) |

        ~~~text
        [Example](missing-example.md)
        ~~~
        """;

    public static void Run()
    {
        var temp = Directory.CreateTempSubdirectory("pocket-monkey-wiki-checks-");

        try
        {
            var root = temp.CreateSubdirectory("source").FullName;
            var wiki = Directory.CreateDirectory(Path.Combine(root, "docs/wiki")).FullName;
            var home = Path.Combine(wiki, "Home.md");
            var navigation = Path.Combine(wiki, "navigation.json");

            Directory.CreateDirectory(Path.Combine(wiki, "users"));
            File.WriteAllText(Path.Combine(root, "README.md"), "# Repository\n\n## Help\n");
            File.WriteAllBytes(Path.Combine(root, "docs/test.png"), [137, 80, 78, 71, 0, 255]);
            File.WriteAllText(Path.Combine(wiki, "users/Guide.md"), "# Guide\n\n[Home](../Home.md)\n\n## Section\n\n## Section\n");
            File.WriteAllText(home, Home);
            var data = new JsonObject
            {
                ["schemaVersion"] = 1,
                ["repository"] = WikiContent.Repository,
                ["pages"] = new JsonArray
                {
                    new JsonObject { ["slug"] = "Home", ["title"] = "Home", ["group"] = "Start" },
                    new JsonObject { ["slug"] = "Guide", ["source"] = "users/Guide.md", ["title"] = "Guide", ["group"] = "Start" }
                },
                ["assets"] = new JsonArray { new JsonObject { ["source"] = "docs/test.png", ["destination"] = "assets/test.png" } },
                ["bootstrap"] = new JsonObject { ["Home.md"] = Hash("Bootstrap\n"u8.ToArray()) }
            };
            File.WriteAllText(navigation, data.ToJsonString());
            Git(root, "init", "--initial-branch=main");
            var first = Commit(root);
            var rendered = Encoding.UTF8.GetString(first.Files["Home.md"]);

            foreach (var expected in new[]
            {
                "/wiki/Guide#section", "/wiki/Guide#section-1", "/wiki/Home#home", "/wiki/Guide)",
                $"/blob/{first.Revision}/README.md#help", $"https://raw.githubusercontent.com/wiki/{WikiContent.Repository}/assets/test.png",
                "[Example](missing-example.md)", "| Item"
            })
            {
                Require(rendered.Contains(expected), $"Missing Wiki text {expected}.");
            }

            var repeated = new WikiContent(root, first.Revision);
            Require(first.Files[Manifest].SequenceEqual(repeated.Files[Manifest]), "Wiki output must be deterministic.");

            foreach (var invalid in new[]
            {
                "[Missing](missing.md)", "[Missing](users/Guide.md#missing)", "[Outside](../../../other.md)",
                "[Unsafe](javascript:alert)", "<img src='unsafe'>", "![Missing](../../README.md)"
            })
            {
                File.WriteAllText(home, invalid);
                Reject(() => new WikiContent(root, first.Revision), invalid);
            }

            File.WriteAllText(home, Home);

            foreach (var (slug, source) in new[] { ("Home", "Home.md"), ("HOME", "Home.md"), ("Other", "../outside.md"),
                ("Other", "users/Guide.md"), ("Other", "USERS/guide.md") })
            {
                var invalid = data.DeepClone();
                invalid["pages"]!.AsArray().Add(new JsonObject { ["slug"] = slug, ["source"] = source, ["title"] = "Other", ["group"] = "Start" });
                File.WriteAllText(navigation, invalid.ToJsonString());
                Reject(() => new WikiContent(root, first.Revision), $"page {slug} at {source}");
            }

            File.WriteAllText(navigation, data.ToJsonString());
            CheckOwnership(temp, first);
            CheckPublication(temp, root, home, navigation, data, first);
        }
        finally
        {
            DeleteFixture(temp);
        }

        Console.WriteLine("Verified Wiki rendering, ownership and concurrent publication with local Git fixtures.");
    }

    private static WikiContent Commit(string root)
    {
        Git(root, "add", ".");
        Git(root, "commit", "--quiet", "-m", "Update test sources");

        return new WikiContent(root, Git(root, "rev-parse", "HEAD"));
    }

    private static void CheckOwnership(DirectoryInfo temp, WikiContent first)
    {
        var preview = temp.CreateSubdirectory("preview").FullName;
        var home = Path.Combine(preview, "Home.md");
        File.WriteAllText(home, "Unmanaged edit");
        Reject(() => Compare(preview, first), "unknown bootstrap");
        File.WriteAllText(home, "Bootstrap\n");
        var sidebar = Path.Combine(preview, "_Sidebar.md");
        File.WriteAllText(sidebar, "Existing sidebar");
        Reject(() => Compare(preview, first), "unmanaged sidebar");
        File.Delete(sidebar);
        Compare(preview, first).Apply(preview);
        Require(Compare(preview, first).Changes.Count == 0, "Identical publication changed files.");
        var statePath = Path.Combine(preview, Manifest);
        File.WriteAllText(statePath, "null");
        Reject(() => Compare(preview, first), "null ownership");

        foreach (Action<JsonNode> mutation in new Action<JsonNode>[]
        {
            state => state["schemaVersion"] = 2,
            state => state["repository"] = "unrelated/repository",
            state => state["files"]!["Home.md"] = "invalid",
            state => state["files"]!["../outside.md"] = Hash([]),
            state => state["files"]![Manifest] = Hash([])
        })
        {
            var state = JsonNode.Parse(first.Files[Manifest])!;
            mutation(state);
            File.WriteAllText(statePath, state.ToJsonString());
            Reject(() => Compare(preview, first), "invalid ownership");
        }

        File.WriteAllBytes(statePath, first.Files[Manifest]);
        File.WriteAllText(home, "Direct edit");
        Reject(() => Compare(preview, first), "manual edit");
        File.Delete(home);
        Reject(() => Compare(preview, first), "missing managed file");
        Reject(() => SafePath(preview, ".git/config"), "Git path");

        if (!OperatingSystem.IsWindows())
        {
            var linked = temp.CreateSubdirectory("linked").FullName;
            var link = Path.Combine(linked, "assets");
            Directory.CreateSymbolicLink(link, preview);
            Reject(() => Compare(linked, first), "symlink");
            Reject(() => Compare(link, first), "symlink root");
        }
    }

    private static void CheckPublication(DirectoryInfo temp, string root, string home, string navigation, JsonNode data, WikiContent first)
    {
        var remote = Path.Combine(temp.FullName, "remote.git");
        var seed = Path.Combine(temp.FullName, "seed");
        Git(root, "init", "--bare", "--initial-branch=wiki-test", remote);
        Git(root, "clone", "--quiet", remote, seed);
        File.WriteAllText(Path.Combine(seed, "Home.md"), "Bootstrap\n");
        File.WriteAllText(Path.Combine(seed, "Notes.md"), "Unmanaged notes\n");
        Git(seed, "add", ".");
        Git(seed, "commit", "--quiet", "-m", "Initial Wiki");
        Git(seed, "push", "--quiet", "origin", "HEAD");

        Require(Publish(root, first, remote), "Expected initial publication.");
        Require(!Publish(root, first, remote), "Repeated publication must be a no-op.");

        File.WriteAllText(home, "# Home\n\nNew page\n");
        data["pages"]!.AsArray().RemoveAt(1);
        data["assets"] = new JsonArray();
        File.WriteAllText(navigation, data.ToJsonString());
        var second = Commit(root);
        Git(seed, "pull", "--quiet", "--ff-only");
        var plan = Compare(seed, second);
        Require(plan.Changes["Guide.md"] == null && File.Exists(Path.Combine(seed, "Guide.md")), "Comparison modified checkout.");
        Require(Publish(root, second, remote), "Expected removal of page and image.");
        var files = Git(remote, "ls-tree", "-r", "--name-only", "HEAD");
        Require(!files.Contains("Guide.md") && !files.Contains("assets/test.png") && files.Contains("Notes.md"), "Unsafe Wiki removal.");
        Reject(() => Publish(root, first, remote), "stale source");

        File.AppendAllText(home, "\nThird revision\n");
        var third = Commit(root);
        var before = Git(remote, "show", "HEAD:Home.md");

        Reject(() => Publish(root, third, remote, () =>
        {
            Git(seed, "pull", "--quiet", "--ff-only");
            File.WriteAllText(Path.Combine(seed, "Notes.md"), "Concurrent edit");
            Git(seed, "add", "Notes.md");
            Git(seed, "commit", "--quiet", "-m", "Concurrent edit");
            Git(seed, "push", "--quiet", "origin", "HEAD");
        }), "concurrent publication");

        Require(Git(remote, "show", "HEAD:Home.md") == before && Git(remote, "show", "HEAD:Notes.md") == "Concurrent edit", "Lost Wiki update.");
    }
}
