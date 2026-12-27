using static PocketMonkey.Testing.Containers;

namespace PocketMonkey.Integration.Lifecycle;

[TestClass]
public sealed class ConfigurationTests
{
    [TestMethod]
    [DataRow("TZ", "Not/A_Timezone")]
    [DataRow("MONKEY_DATA_PATH", "relative")]
    [DataRow("MONKEY_DEFAULT_LOCALE", "zz-ZZ")]
    [DataRow("MONKEY_CURRENCY", "JPY")]
    [DataRow("MONKEY_TRUSTED_PROXIES", "not-a-proxy")]
    [DataRow("MONKEY_PUBLIC_URL", "http://localhost")]
    public void InvalidConfigurationFailsBeforeReadiness(string variable, string value)
    {
        var name = $"monkey-invalid-{Guid.NewGuid():N}";

        try
        {
            var result = Execute(null, "run", "--rm", "--name", name, "--network", "none",
                "-e", "MONKEY_PUBLIC_URL=https://localhost", "-e", $"{variable}={value}", Image);

            Assert.AreEqual(1, result.ExitCode, result.Error);
            Assert.Contains(variable, result.Output + result.Error);
        }
        finally
        {
            Execute(null, "rm", "-fv", name);
        }
    }

    [TestMethod]
    public void ReadOnlyStorageFailsBeforeReadiness()
    {
        var name = $"monkey-storage-{Guid.NewGuid():N}";
        var volume = Docker("volume", "create", name + "-data");

        try
        {
            var result = Execute(null, "run", "--rm", "--name", name, "--network", "none",
                "-e", "MONKEY_PUBLIC_URL=https://localhost", "--mount", $"type=volume,source={volume},target=/data,readonly", Image);

            Assert.AreEqual(1, result.ExitCode, result.Error);
            Assert.Contains("directory must be writable and accessible", result.Output + result.Error);
        }
        finally
        {
            Execute(null, "rm", "-fv", name);
            Docker("volume", "rm", volume);
        }
    }

    [TestMethod]
    public async Task BroadDirectoryPermissionsProduceAWarning()
    {
        var name = $"monkey-storage-{Guid.NewGuid():N}";
        var volume = Docker("volume", "create", name + "-data");

        try
        {
            Docker("run", "-d", "--name", name, "-p", "127.0.0.1::8080", "-e", "MONKEY_PUBLIC_URL=https://localhost",
                "--mount", $"type=volume,source={volume},target=/data", "--entrypoint", "/bin/sh", Image, "-c",
                "chmod 0777 /data && exec /app/entrypoint.sh");
            await WaitReadyAsync(Address(name));

            var logs = Execute(null, "logs", name);
            Assert.Contains("accessible to group or other users", logs.Output + logs.Error);
        }
        finally
        {
            Execute(null, "rm", "-fv", name);
            Docker("volume", "rm", volume);
        }
    }
}
