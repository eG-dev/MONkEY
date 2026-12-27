using static PocketMonkey.Testing.Containers;

namespace PocketMonkey.Integration.Recovery;

[TestClass]
public sealed class ExportTests
{
    [TestMethod]
    public void CommittedFinancialSnapshotsImportIntoRealSqlite()
    {
        var command = ProbeCommand();
        var output = Docker([.. command[..^2], "--mount", $"type=bind,source={ScenarioRunner.Fixtures},target=/fixtures,readonly",
            .. command[^2..], "financial-recovery", "/fixtures"]);

        Assert.AreEqual("financial_recovery_passed", output.Split('\n')[^1]);
    }

    [TestMethod]
    public async Task PrivateExportsSurviveRestartWithoutDuplicates()
    {
        var container = $"monkey-export-{Guid.NewGuid():N}";
        var data = $"{container}-data";
        var exports = $"{container}-exports";
        string[] Files() => Docker("exec", container, "ls", "-1", "/exports")
            .Split('\n')
            .Where(name => name.StartsWith("pocket-monkey-", StringComparison.Ordinal))
            .ToArray();

        Docker("volume", "create", data);
        Docker("volume", "create", exports);

        try
        {
            Docker("run", "--rm", "--user", "0:0", "--network", "none", "--entrypoint", "sh",
                "--mount", $"type=volume,source={exports},target=/exports", Image,
                "-c", "chown 10001:10001 /exports && chmod 700 /exports");
            Docker("run", "-d", "--name", container, "-p", "127.0.0.1::8080",
                "-e", "MONKEY_PUBLIC_URL=https://localhost", "-e", "TZ=Europe/Berlin",
                "-e", "MONKEY_EXPORT_PATH=/exports", "-e", "MONKEY_EXPORT_KEEP_COUNT=30",
                "--mount", $"type=volume,source={data},target=/data", "--mount", $"type=volume,source={exports},target=/exports", Image);
            await WaitReadyAsync(Address(container));

            var deadline = DateTime.UtcNow.AddSeconds(15);

            while (DateTime.UtcNow < deadline &&
                Execute(null, "exec", container, "test", "-f", "/exports/.export-state.json").ExitCode != 0)
            {
                await Task.Delay(250);
            }

            Docker("exec", container, "test", "-f", "/exports/.export-state.json");
            var file = Files().Single();
            var snapshot = JsonSerializer.Deserialize<JsonElement>(Docker("exec", container, "cat", $"/exports/{file}"));

            Assert.AreEqual(3, snapshot.GetProperty("formatVersion").GetInt32());
            Assert.AreEqual(Docker("exec", container, "printenv", "MONKEY_BUILD_VERSION"), snapshot.GetProperty("applicationVersion").GetString());
            Assert.AreEqual(0, snapshot.GetProperty("accounts").GetArrayLength());
            Assert.IsFalse(snapshot.TryGetProperty("users", out _));
            Assert.IsFalse(snapshot.TryGetProperty("images", out _));
            Assert.AreEqual("600 10001", Docker("exec", container, "stat", "-c", "%a %u", $"/exports/{file}"));
            Assert.AreEqual("700 10001", Docker("exec", container, "stat", "-c", "%a %u", "/exports"));

            Docker("restart", "--timeout", "25", container);
            await WaitReadyAsync(Address(container));

            Assert.AreEqual(file, Files().Single());
            Assert.AreEqual("", Docker("exec", container, "find", "/exports", "-name", "*.tmp", "-print"));
        }
        finally
        {
            Execute(null, "rm", "--force", container);
            Docker("volume", "rm", data, exports);
        }
    }
}
