using System.Diagnostics;
using System.Text.Json.Nodes;
using PocketMonkey.Integration.Api;
using static PocketMonkey.Testing.Containers;

namespace PocketMonkey.Integration.Lifecycle;

[TestClass]
[TestCategory("Smoke")]
public sealed class ComposeStorageTests
{
    [TestMethod]
    public async Task ComposeInitializesBindStorageAndRetainsAccountsAfterReplacement()
    {
        var config = JsonNode.Parse(Docker("compose", "-f", "deploy/compose.yaml", "-f", "deploy/compose.exports.yaml",
            "config", "--no-path-resolution", "--format", "json"))!;
        var app = config["services"]!["app"]!.AsObject();
        Assert.AreEqual("./storage", app["volumes"]![0]!["source"]!.ToString());
        app.Remove("build");
        app["image"] = Image;
        app["ports"] = new JsonArray("127.0.0.1::8080");
        app["environment"]!["MONKEY_PUBLIC_URL"] = "https://localhost";

        var directory = Directory.CreateTempSubdirectory("monkey-compose-storage-");
        var file = Path.Combine(directory.FullName, "compose.json");
        var project = $"monkey-storage-{Guid.NewGuid():N}";
        string[] compose = ["compose", "--project-name", project, "-f", file];
        string Run(params string[] args) => Docker([.. compose, .. args]);

        try
        {
            File.WriteAllText(file, config.ToJsonString());
            Run("up", "-d", "--no-build");
            var container = Run("ps", "-q", "app");
            await using var proxy = new AppInstance();
            await proxy.InitializeProxyAsync(container);
            var account = Credentials.Create();
            Execute($"{account.Username}\n{account.Password}\n{account.Password}\n", "exec", "-i", "--user", "10001:10001",
                container, "dotnet", "/app/PocketMonkey.Host.dll", "bootstrap-manager").EnsureSuccess();
            using var client = new ApiClient(proxy.Origin);
            await client.LoginAsync(account);
            var saved = await client.SendAsync("POST", "/api/accounts", new { name = "Bind mount account" }, 201);

            VerifyIdentity(container, "10001", "10001");
            Assert.AreEqual("700 10001:10001", Docker("exec", "--user", "10001:10001", container, "stat", "-c", "%a %u:%g", "/storage/exports"));

            var timer = Stopwatch.StartNew();

            while (Docker("exec", "--user", "10001:10001", container, "find", "/storage/exports",
                "-maxdepth", "1", "-name", "pocket-monkey-*.json", "-type", "f").Length == 0)
            {
                if (timer.Elapsed > TimeSpan.FromSeconds(15))
                {
                    Assert.Fail("The initial financial export was not written.");
                }

                await Task.Delay(250);
            }

            Run("up", "-d", "--no-build", "--force-recreate", "app");
            await using var replacement = new AppInstance();
            await replacement.InitializeProxyAsync(Run("ps", "-q", "app"));
            using var after = new ApiClient(replacement.Origin);
            await after.LoginAsync(account);

            Assert.IsTrue(JsonNode.DeepEquals(saved, await after.GetAsync($"/api/accounts/{saved["id"]}")));
        }
        catch
        {
            Console.WriteLine(Execute(null, [.. compose, "logs", "--no-color"]).Output);
            throw;
        }
        finally
        {
            var result = Execute(null, [.. compose, "down", "--volumes", "--remove-orphans"]);

            if (OperatingSystem.IsLinux() && Directory.Exists(Path.Combine(directory.FullName, "storage")))
            {
                Docker("run", "--rm", "--network", "none", "--user", "0:0", "--entrypoint", "sh", "--mount",
                    $"type=bind,source={directory.FullName},target=/cleanup", Image, "-c", "rm -rf /cleanup/storage");
            }

            directory.Delete(true);
            result.EnsureSuccess();
        }
    }

    private static void VerifyIdentity(string container, string uid, string gid, string mode = "700")
    {
        string Read(string command) => Docker("exec", "--user", $"{uid}:{gid}", container, "sh", "-c", command);

        Assert.AreEqual(uid, Read("awk '/^Uid:/ { print $2 }' /proc/1/status"));
        Assert.AreEqual(gid, Read("awk '/^Gid:/ { print $2 }' /proc/1/status"));
        Assert.AreEqual("0000000000000000", Read("awk '/^CapEff:/ { print $2 }' /proc/1/status"));
        Assert.AreEqual($"{mode} {uid}:{gid}", Read("stat -c '%a %u:%g' /storage/data"));
    }

    [TestMethod]
    public async Task EntrypointRejectsRootAndAppliesCustomUserAndGroup()
    {
        using var storage = new StorageFixture();
        var denied = Execute(null, ["run", "--rm", .. storage.Options, "-e", "USERMAP_UID=0", "-e", "USERMAP_GID=10003", Image]);

        Assert.AreNotEqual(0, denied.ExitCode);
        Assert.Contains("USERMAP_UID must be a positive decimal ID", denied.Error);
        storage.Run("test ! -e /storage/data");

        await storage.StartAsync("-e", "USERMAP_UID=10002", "-e", "USERMAP_GID=10003");
        VerifyIdentity(storage.Name, "10002", "10003");
    }

    [TestMethod]
    public async Task EntrypointPreservesUnusableDirectoriesAndRejectsSymbolicLinks()
    {
        using var storage = new StorageFixture();
        storage.Run("mkdir -m 700 /storage/data && touch /storage/data/keep");
        var denied = Execute(null, ["run", "--rm", .. storage.Options, Image]);

        Assert.AreNotEqual(0, denied.ExitCode);
        Assert.Contains("must be writable and accessible", denied.Error);
        Assert.AreEqual("700 0:0", storage.Run("stat -c '%a %u:%g' /storage/data && test -f /storage/data/keep"));

        storage.Run("chown 10001:10001 /storage/data && chmod 750 /storage/data");
        await storage.StartAsync();
        VerifyIdentity(storage.Name, "10001", "10001", "750");
        Docker("stop", "--timeout", "1", storage.Name);
        Docker("rm", "-v", storage.Name);

        storage.Run("mv /storage/data /storage/original && ln -s original /storage/data");
        var linked = Execute(null, ["run", "--rm", .. storage.Options, Image]);

        Assert.AreNotEqual(0, linked.ExitCode);
        Assert.Contains("symbolic link", linked.Error);
        storage.Run("test -f /storage/original/keep");
    }

    private sealed class StorageFixture : IDisposable
    {
        private readonly string volume = Docker("volume", "create", $"monkey-storage-{Guid.NewGuid():N}");
        private string Mount => $"type=volume,source={volume},target=/storage";
        public string Name => volume + "-app";

        public string[] Options => ["--network", "none", "--user", "0:0", "--cap-drop", "ALL",
            "--cap-add", "CHOWN", "--cap-add", "SETUID", "--cap-add", "SETGID", "--cap-add", "SETPCAP",
            "-e", "MONKEY_DATA_PATH=/storage/data", "-e", "MONKEY_PUBLIC_URL=https://localhost", "--mount", Mount];

        public string Run(string command) => Docker("run", "--rm", "--user", "0:0", "--entrypoint", "sh",
            "--mount", Mount, Image, "-c", command);

        public async Task StartAsync(params string[] args)
        {
            Docker(["run", "-d", "--name", Name, .. Options, .. args, Image]);
            var timer = Stopwatch.StartNew();

            while (Execute(null, "exec", Name, "curl", "-fsS", "http://127.0.0.1:8080/health/ready").ExitCode != 0)
            {
                if (timer.Elapsed > TimeSpan.FromSeconds(30))
                {
                    Assert.Fail(Docker("logs", Name));
                }

                await Task.Delay(250);
            }
        }

        public void Dispose()
        {
            Execute(null, "rm", "-fv", Name);
            Docker("volume", "rm", volume);
        }
    }
}
