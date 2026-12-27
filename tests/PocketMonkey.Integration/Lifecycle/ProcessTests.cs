using System.Diagnostics;
using System.Text.Json.Nodes;
using PocketMonkey.Integration.Api;
using static PocketMonkey.Testing.Containers;

namespace PocketMonkey.Integration.Lifecycle;

[TestClass]
public sealed class ProcessTests : ApiTest
{
    [TestMethod]
    public async Task RestartAndReplacementPreserveAccountsAndKeys()
    {
        await ManagerAsync();
        var container = Instance.Container;
        var account = await Client.SendAsync("POST", "/api/accounts", new { name = "Persistent account" }, 201);
        var path = $"/api/accounts/{account["id"]}";
        string Keys() => Docker("exec", container, "find", "/data/keys", "-type", "f", "-printf", "%f\n");
        var keys = Keys();

        Assert.MatchesRegex(@"key-.*\.xml", keys);
        Assert.AreEqual("700 10001", Docker("exec", container, "stat", "-c", "%a %u", "/data/keys"));

        await Instance.StartAsync(restart: true);
        Assert.IsTrue(JsonNode.DeepEquals(account, await Client.GetAsync(path)));

        var started = Stopwatch.StartNew();
        Docker("stop", "--timeout", "25", container);

        Assert.IsLessThan(TimeSpan.FromSeconds(25), started.Elapsed);
        Assert.AreEqual("0", Docker("inspect", "--format", "{{.State.ExitCode}}", container));

        Docker("rm", container);
        await Instance.RunAsync("EUR");

        Assert.IsTrue(JsonNode.DeepEquals(account, await Client.GetAsync(path)));
        Assert.AreEqual(keys, Keys());
    }

    [TestMethod]
    public void HostCrashStopsContainerWithFailure()
    {
        Docker("exec", Instance.Container, "sh", "-c", "kill -KILL $(cat /proc/1/task/1/children)");

        Assert.AreNotEqual("0", Docker("wait", Instance.Container));
        Assert.AreEqual("false", Docker("inspect", "--format", "{{.State.Running}}", Instance.Container));
    }
}
