using System.Net.Http.Json;

namespace PocketMonkey.Integration.Api;

[TestClass]
public sealed class SetupTests : ApiTest
{
    private const string Path = "/api/setup/manager";

    private static object Manager(string username = "manager") =>
        new { username, displayName = "Manager", password = Credentials.Create().Password };

    [TestMethod]
    public async Task SetupValidatesInputAndPersistsAcrossRestart()
    {
        using var initial = await Client.Http.GetAsync("/api/setup");
        Assert.IsTrue(initial.Headers.CacheControl?.NoStore);
        Assert.IsTrue((await Client.GetAsync("/api/setup"))["setupAvailable"]!.GetValue<bool>());
        Assert.AreEqual(400, (int)(await Client.Http.PostAsJsonAsync(Path, Manager())).StatusCode);

        await Client.SendAsync("POST", Path, new { username = "bad name", displayName = "", password = "" }, 400, "invalid_username");
        await Client.SendAsync("POST", Path, new { username = "user", displayName = "", password = "" }, 400, "invalid_display_name");
        await Client.SendAsync("POST", Path, new { username = "user", displayName = "User", password = "bad" }, 400, "invalid_password");

        await Client.SendAsync("POST", Path, Manager(), 201);
        await Client.GetAsync("/api/auth/me", 401);
        await Client.SendAsync("POST", Path, Manager(), 409);
        await Instance.StartAsync(restart: true);

        Assert.IsFalse((await Client.GetAsync("/api/setup"))["setupAvailable"]!.GetValue<bool>());
    }

    [TestMethod]
    public async Task ConcurrentSetupCreatesOneManager()
    {
        var token = (await Client.GetAsync("/api/auth/csrf"))["token"]!.ToString();
        var responses = await Task.WhenAll(Enumerable.Range(1, 8)
            .Select(index => Client.WriteAsync("POST", Path, Manager($"manager{index}"), token)));

        Assert.AreEqual(1, responses.Count(response => (int)response.StatusCode == 201));
        Assert.IsTrue(responses.All(response => (int)response.StatusCode is 201 or 409 or 503));
        Assert.AreEqual("[1,1,0]", Instance.Probe("setup-state"));
    }

    [TestMethod]
    public async Task WebAndOperatorCannotBothBootstrap()
    {
        var token = (await Client.GetAsync("/api/auth/csrf"))["token"]!.ToString();
        var host = Credentials.Create("host");
        var command = Task.Run(() => Instance.Operator("bootstrap-manager", host));
        var response = await Client.WriteAsync("POST", Path, Manager("web"), token);
        var result = await command;

        Assert.IsTrue(((int)response.StatusCode, result.ExitCode) is (201, 1) or (409, 0));
        Assert.DoesNotContain(host.Password, result.Output);
        Assert.AreEqual("[1,1,0]", Instance.Probe("setup-state"));
    }

    [TestMethod]
    public async Task SetupRateLimitIsIndependentOfLogin()
    {
        var data = new { username = "", displayName = "", password = "" };

        for (var index = 0; index < 20; index++)
        {
            await Client.SendAsync("POST", Path, data, 400);
        }

        await Other.SendAsync("POST", Path, data, 429);
        await Client.LoginAsync(Credentials.Create(), 401);
    }

    [TestMethod]
    public async Task DatabaseContentionAllowsRetryWithoutPartialSetup()
    {
        using var probe = Containers.Launch([.. Containers.ProbeCommand(Instance.Volume), "setup-lock"]);

        try
        {
            Assert.AreEqual("locked", await probe.StandardOutput.ReadLineAsync().WaitAsync(TimeSpan.FromSeconds(15)));
            await Client.SendAsync("POST", Path, Manager(), 503, "setup_retry");
        }
        finally
        {
            probe.StandardInput.Close();
            await probe.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(10));
        }

        Assert.AreEqual(0, probe.ExitCode);
        Assert.IsTrue((await Client.GetAsync("/api/setup"))["setupAvailable"]!.GetValue<bool>());
        await Client.SendAsync("POST", Path, Manager(), 201);
    }
}
