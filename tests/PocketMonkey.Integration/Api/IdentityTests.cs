using System.Net.Http.Json;
using System.Net.Security;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;

namespace PocketMonkey.Integration.Api;

[TestClass]
public sealed class IdentityTests : ApiTest
{
    [TestMethod]
    public async Task TestProxyAcceptsOnlyOriginFormTargets()
    {
        var address = new Uri(Instance.Origin);
        using var canary = new TcpListener(System.Net.IPAddress.Loopback, 0);
        canary.Start();

        foreach (var target in new[] { $"http://{canary.LocalEndpoint}/probe", $"//{canary.LocalEndpoint}/probe", $"/\\{canary.LocalEndpoint}/probe" })
        {
            using var client = new TcpClient();
            await client.ConnectAsync(address.Host, address.Port);
            await using var stream = new SslStream(client.GetStream(), false, (_, _, _, _) => true);
            await stream.AuthenticateAsClientAsync(address.Host);
            await stream.WriteAsync(Encoding.ASCII.GetBytes($"GET {target} HTTP/1.1\r\nHost: {address.Authority}\r\nConnection: close\r\n\r\n"));

            using var reader = new StreamReader(stream);
            Assert.StartsWith("HTTP/1.1 400", await reader.ReadLineAsync().WaitAsync(TimeSpan.FromSeconds(5)));
        }

        Assert.IsFalse(canary.Pending());
        await Client.GetAsync("/api/auth/me?probe=%2F%2Fexample.invalid%2F", 401);
    }

    [TestMethod]
    public void OperatorRejectsInvalidCredentialsAndRepeatedBootstrap()
    {
        var manager = Credentials.Create();

        void Rejected(string command, Credentials account, string message, string? confirmation = null)
        {
            var result = Instance.Operator(command, account, confirmation);
            Assert.AreEqual(1, result.ExitCode);
            Assert.Contains(message, result.Output);
            Assert.DoesNotContain(account.Password, result.Output + result.Error);
        }

        foreach (var confirmation in new[] { "Mismatch-Aa1", "" })
        {
            Rejected("bootstrap-manager", manager, "Passwords do not match", confirmation);
        }

        Rejected("bootstrap-manager", manager with { Password = "short" }, "12 to 32");
        Rejected("bootstrap-manager", manager with { Password = "lowercaseonly123" }, "uppercase");
        Rejected("bootstrap-manager", manager with { Username = "bad name" }, "username or user details are invalid");
        Assert.Contains("Manager created successfully", Instance.Operator("bootstrap-manager", manager).EnsureSuccess());
        Rejected("bootstrap-manager", manager, "A user already exists");
        Rejected("recover-manager", manager, "Passwords do not match", "Different-Aa1");
        Rejected("recover-manager", manager with { Password = "short" }, "12 to 32");
        Rejected("recover-manager", manager with { Password = manager.Password + "aa" }, "12 to 32");
        Rejected("recover-manager", Credentials.Create("missing"), "No Manager was found");
    }

    [TestMethod]
    public async Task LoginRequiresCsrfAndIssuesSecureExpiringSession()
    {
        var manager = Instance.BootstrapManager();
        await Client.GetAsync("/api/auth/me", 401);
        Client.Http.DefaultRequestHeaders.Add("X-User-Role", "Manager");
        Client.Http.DefaultRequestHeaders.Add("X-User-Id", manager.Username);
        await Client.GetAsync("/api/users", 401);
        Assert.AreEqual(400, (int)(await Client.Http.PostAsJsonAsync("/api/auth/login", manager)).StatusCode);
        Assert.AreEqual(400, (int)(await Client.WriteAsync("POST", "/api/auth/login", manager, "forged")).StatusCode);

        using var response = await Client.WriteAsync("POST", "/api/auth/login", manager);
        Assert.AreEqual(200, (int)response.StatusCode);
        var cookie = response.Headers.GetValues("Set-Cookie").Single(value => value.StartsWith("__Host-monkey-session="));
        var settings = cookie.ToLowerInvariant().Split(';').Skip(1).Select(part => part.Trim()).ToArray();

        foreach (var flag in new[] { "secure", "httponly", "samesite=lax", "path=/" })
        {
            CollectionAssert.Contains(settings, flag);
        }

        Assert.IsFalse(settings.Any(setting => setting.StartsWith("expires=") || setting.StartsWith("domain=")));
        var expired = Containers.Execute(Client.Session + "\n", [.. Containers.ProbeCommand(Instance.Volume), "expired-session"]);
        Other.Http.DefaultRequestHeaders.Add("Cookie", $"__Host-monkey-session={expired.EnsureSuccess()}");
        await Other.GetAsync("/api/auth/me", 401);
        Assert.AreEqual(400, (int)(await Client.Http.PostAsJsonAsync("/api/auth/logout", new { })).StatusCode);
        await Client.SendAsync("POST", "/api/auth/logout", new { }, 204);
        await Client.GetAsync("/api/auth/me", 401);
    }

    [TestMethod]
    public async Task LockoutRecoveryRequiresPasswordChangeAndPreservesSessionOnRestart()
    {
        var manager = Instance.BootstrapManager();

        for (var index = 0; index < 5; index++)
        {
            await Client.LoginAsync(Credentials.Create(), 401);
        }

        await Client.LoginAsync(manager, 401);
        var recovered = new Credentials(manager.Username, "Aa1" + new string('a', 29));
        var result = Instance.Operator("recover-manager", recovered).EnsureSuccess();
        Assert.Contains("Manager recovered successfully", result);
        Assert.DoesNotContain("Microsoft.EntityFrameworkCore", result);
        var profile = await Client.LoginAsync(recovered);
        Assert.IsTrue(profile["mustChangePassword"]!.GetValue<bool>());

        var permanent = Credentials.Create();
        await Client.SendAsync("POST", "/api/auth/password",
            new { currentPassword = recovered.Password, newPassword = permanent.Password }, 204);
        await Client.LoginAsync(permanent);
        await Instance.StartAsync(restart: true);
        Assert.AreEqual(profile["id"]!.ToString(), (await Client.GetAsync("/api/auth/me"))["id"]!.ToString());
    }

    [TestMethod]
    public async Task PasswordLengthBoundariesApplyToSignInAndChanges()
    {
        var manager = Instance.BootstrapManager();
        var tooLong = "Aa1" + new string('a', 30);
        await Client.LoginAsync(manager with { Password = tooLong }, 401);
        await Client.LoginAsync(manager);

        foreach (var (currentPassword, newPassword) in new[]
        {
            (manager.Password, "Aa1aaaaaaaa"), (manager.Password, tooLong), (tooLong, "Aa1aaaaaaaaa")
        })
        {
            await Client.SendAsync("POST", "/api/auth/password", new { currentPassword, newPassword }, 400, "invalid_password");
        }

        foreach (var newPassword in new[] { "Aa1aaaaaaaaa", "Aa1" + new string('a', 29), "Aa1" + new string('a', 27) + "😀" })
        {
            await Client.SendAsync("POST", "/api/auth/password", new { currentPassword = manager.Password, newPassword }, 204);
            manager = manager with { Password = newPassword };
            await Client.LoginAsync(manager);
        }
    }

    [TestMethod]
    public async Task ConcurrentPreferencesAndServerRenderedIdentitiesAreIsolated()
    {
        var manager = Instance.BootstrapManager();
        await Client.LoginAsync(manager);
        Assert.Contains("data-theme-preference=\"system\"", await Client.Http.GetStringAsync("/"));
        await Client.SendAsync("PUT", "/api/auth/theme", new { theme = "dark" }, 204);
        Assert.Contains("data-theme-preference=\"dark\"", await Client.Http.GetStringAsync("/"));
        await Client.SendAsync("PUT", "/api/auth/theme", new { theme = (string?)null }, 400);

        await Task.WhenAll(Enumerable.Range(0, 10).Select(index => index % 2 == 0
            ? Client.SendAsync("PUT", "/api/auth/theme", new { theme = "light" }, 204)
            : Client.SendAsync("PUT", "/api/auth/language", new { language = "en" }, 204)));

        var profile = await Client.GetAsync("/api/auth/me");
        Assert.AreEqual("en", profile["language"]!.ToString());
        Assert.AreEqual("light", profile["theme"]!.ToString());
        var (_, member) = await AddUserAsync("Member");
        await Other.GetAsync("/api/users", 403);
        await Other.SendAsync("POST", "/api/users", new { username = "other", displayName = "Other" }, 403);
        await Other.SendAsync("PUT", "/api/auth/language", new { language = "en" }, 204);

        var pages = await Task.WhenAll(Client.Http.GetStringAsync("/"), Other.Http.GetStringAsync("/"));
        Assert.Contains(manager.Username + ", Manager", pages[0]);
        Assert.DoesNotContain("Reader, Member", pages[0]);
        Assert.Contains("Reader, Member", pages[1]);
        Assert.DoesNotContain(manager.Username + ", Manager", pages[1]);
        Assert.DoesNotContain(member.Password, pages[1]);
        Assert.DoesNotContain("__Host-monkey-session", pages[1]);
        Assert.IsTrue(pages.All(page => page.Contains("lang=\"en\"")));
    }

    [TestMethod]
    public async Task UserChangesRevokeOtherSessions()
    {
        await ManagerAsync();
        var (id, account) = await AddUserAsync("Manager");
        var path = $"/api/users/{id}";
        await Other.GetAsync("/api/users");

        await Client.SendAsync("PUT", path, new { displayName = "Reader", role = "Member", isActive = true }, 204);
        await Other.GetAsync("/api/auth/me", 401);
        await Other.LoginAsync(account);
        await Other.GetAsync("/api/users", 403);

        await Client.SendAsync("PUT", path, new { displayName = "Reader", role = "Member", isActive = false }, 204);
        await Other.GetAsync("/api/auth/me", 401);
        await Other.LoginAsync(account, 401);

        await Client.SendAsync("PUT", path, new { displayName = "Reader", role = "Member", isActive = true }, 204);
        await Other.LoginAsync(account);
        var reset = await Client.SendAsync("POST", $"{path}/password", new { });
        var password = reset["temporaryPassword"]!.ToString();

        Assert.MatchesRegex(new Regex("^[A-Za-z2-9]{4}(-[A-Za-z2-9]{4}){3}$"), password);
        await Other.GetAsync("/api/auth/me", 401);
        Assert.IsTrue((await Other.LoginAsync(account with { Password = password }))["mustChangePassword"]!.GetValue<bool>());
    }
}
