using System.Diagnostics;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using static PocketMonkey.Testing.Containers;

namespace PocketMonkey.Integration.Lifecycle;

[TestClass]
public sealed class RuntimeTests
{
    [TestMethod]
    public async Task OfflineRuntimeServesLocalAssetsWithoutDevelopmentTools()
    {
        var name = $"monkey-offline-{Guid.NewGuid():N}";
        const string origin = "http://127.0.0.1:8080";
        string[] paths = ["/health/ready", "/favicon.png", "/assets/lucide/lucide.woff2", "/assets/lucide/LICENSE",
            "/about/build-info.json", "/licenses/AGPL-3.0-only.txt", "/licenses/THIRD-PARTY-NOTICES.txt", "/", "/css/app.css"];
        var downloads = paths.SelectMany(path => new[] { "-o", "/dev/null", origin + path });

        try
        {
            Docker("run", "-d", "--name", name, "--network", "none", "-e", "MONKEY_PUBLIC_URL=https://localhost",
                "-e", "MONKEY_DEFAULT_LOCALE=en-US", "-e", "MONKEY_DATA_PATH=/data", "-e", "MONKEY_LOG_LEVEL=Information", Image);

            var timer = Stopwatch.StartNew();

            while (Execute(null, ["exec", name, "curl", "--fail-early", "-fsS", .. downloads]).ExitCode != 0)
            {
                if (timer.Elapsed > TimeSpan.FromSeconds(30))
                {
                    Assert.Fail(Docker("logs", name));
                }

                await Task.Delay(250);
            }

            var notices = File.ReadAllBytes(Path.Combine(Root, "THIRD-PARTY-NOTICES.txt"));
            var hash = Docker("exec", name, "sh", "-c", $"curl -fsS {origin}/licenses/THIRD-PARTY-NOTICES.txt | sha256sum");
            Assert.AreEqual(Convert.ToHexStringLower(SHA256.HashData(notices)), hash.Split(' ')[0]);

            CheckInventory(Docker("exec", name, "curl", "-fsS", origin + "/about/third-party.json"));

            var html = Docker("exec", name, "curl", "-fsS", "-H", "Accept-Language: en-US", origin + "/");
            var logs = Docker("logs", name);

            Assert.Contains("lang=\"en\"", html);
            Assert.Contains("Create the first Manager", html);
            Assert.Contains("Now listening", logs);
            Assert.IsFalse(Regex.IsMatch(logs, "\"LogLevel\":\"(?:Trace|Debug|Information)\",\"Category\":\"Microsoft\\.EntityFrameworkCore"));
            Assert.AreEqual("", Docker("exec", name, "dotnet", "--list-sdks"));
            Docker("exec", name, "sh", "-c", "! command -v node && ! command -v npm && ! command -v ng && ! command -v playwright");
        }
        finally
        {
            Execute(null, "rm", "-fv", name);
        }
    }

    private static void CheckInventory(string response)
    {
        var sbom = JsonSerializer.Deserialize<JsonElement>(File.ReadAllText(Path.Combine(Root, "notices/dependency-graph.spdx.json")));
        var overview = JsonSerializer.Deserialize<JsonElement>(response);
        var roots = sbom.GetProperty("relationships").EnumerateArray()
            .Where(item => item.GetProperty("spdxElementId").GetString() == "SPDXRef-DOCUMENT" &&
                item.GetProperty("relationshipType").GetString() == "DESCRIBES")
            .Select(item => item.GetProperty("relatedSpdxElement").GetString())
            .ToHashSet();
        var expected = sbom.GetProperty("packages").EnumerateArray()
            .Select(item => item.GetProperty("SPDXID").GetString())
            .Where(id => !roots.Contains(id))
            .ToArray();
        var actual = overview.GetProperty("entries").EnumerateArray().Select(entry => entry.GetProperty("id").GetString()).ToArray();

        Assert.AreEqual(sbom.GetProperty("creationInfo").GetProperty("created").GetString(), overview.GetProperty("created").GetString());
        CollectionAssert.AreEquivalent(expected, actual);
    }

    [TestMethod]
    public void LinuxRuntimeHandlesDaylightSavingTransitionsAndCultures()
    {
        var result = JsonSerializer.Deserialize<JsonElement>(Docker([.. ProbeCommand(), "globalization"]));
        var samples = result.GetProperty("samples").EnumerateArray().ToArray();

        Assert.AreEqual("Europe/Berlin", result.GetProperty("timezone").GetString());
        CollectionAssert.AreEqual(new[] { "2026-03-29 01:59:59", "2026-03-29 03:00:00", "2026-10-25 02:59:59", "2026-10-25 02:00:00" },
            samples.Select(sample => sample.GetProperty("local").GetString()).ToArray());
        CollectionAssert.AreEqual(new[] { 60, 120, 120, 60 }, samples.Select(sample => sample.GetProperty("offsetMinutes").GetInt32()).ToArray());
        Assert.AreEqual("March", result.GetProperty("englishMonth").GetString());
        Assert.AreEqual("12/31/2026", result.GetProperty("englishDate").GetString());
        Assert.AreEqual("März", result.GetProperty("germanMonth").GetString());
    }
}
