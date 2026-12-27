using System.Net.Http.Json;
using System.Text.Json.Nodes;

namespace PocketMonkey.Integration.Api;

[TestClass]
public sealed class AccountTests : ApiTest
{
    [TestMethod]
    public async Task AssignmentsControlEveryPrivateRead()
    {
        var manager = await ManagerAsync();
        var assigned = await Client.AccountAsync("Assigned");
        var hidden = await Client.AccountAsync("Hidden");
        var (user, _) = await AddUserAsync("Member");
        var path = $"/api/users/{user}/account-assignments";
        var id = assigned.Split('/').Last();
        var assignment = new { accountIds = new[] { id } };

        Assert.AreEqual(0, (await Other.GetAsync("/api/accounts")).AsArray().Count);
        await Other.GetAsync(path, 403);
        await Other.SendAsync("PUT", path, assignment, 403);
        Assert.AreEqual(400, (int)(await Client.Http.PutAsJsonAsync(path, assignment)).StatusCode);
        await Client.GetAsync(path);
        await Client.SendAsync("PUT", path, new { accountIds = new[] { id, id } }, 400, "invalid_account_assignments");
        await Client.SendAsync("PUT", path, new { accountIds = new[] { Guid.NewGuid() } }, 404, "not_found");
        await Client.SendAsync("PUT", $"/api/users/{manager["id"]}/account-assignments",
            new { accountIds = Array.Empty<string>() }, 409, "assignment_target_not_member");

        await Client.SendAsync("PUT", path, assignment);
        var visible = (await Other.GetAsync("/api/accounts")).AsArray().Single();
        Assert.AreEqual(id, visible!["id"]!.ToString());

        foreach (var suffix in new[] { "", "/transactions", "/allowance", "/image" })
        {
            if (suffix != "/image")
            {
                await Other.GetAsync(assigned + suffix);
            }

            await Other.SendAsync("GET", hidden + suffix, null, 404, "not_found");
            await Other.SendAsync("GET", $"/api/accounts/{Guid.NewGuid()}{suffix}", null, 404, "not_found");
        }

        await Client.SendAsync("PUT", path, new { accountIds = Array.Empty<string>() });
        Assert.AreEqual(0, (await Other.GetAsync("/api/accounts")).AsArray().Count);
        await Other.GetAsync(assigned, 404);
    }

    [TestMethod]
    public async Task AccountWritesRequireManagerAndValidName()
    {
        const string accounts = "/api/accounts";
        var body = new { name = "  Family  " };
        await Client.GetAsync(accounts, 401);
        await Client.SendAsync("POST", accounts, body, 401);
        await ManagerAsync();
        Assert.AreEqual(400, (int)(await Client.Http.PostAsJsonAsync(accounts, body)).StatusCode);
        Assert.AreEqual(400, (int)(await Client.Http.PutAsJsonAsync(accounts + "/missing", body)).StatusCode);

        foreach (var name in new[] { "", "   ", null, new string('A', 41) })
        {
            await Client.SendAsync("POST", accounts, new { name }, 400, "invalid_account_name");
        }

        using var created = await Client.WriteAsync("POST", accounts, body);
        Assert.AreEqual(201, (int)created.StatusCode);
        var path = created.Headers.Location!.ToString();
        Assert.AreEqual("Family", (await Client.GetAsync(path))["name"]!.ToString());
        await Client.AccountAsync(new string('Z', 40));
        await Client.SendAsync("POST", accounts, new { name = "family" }, 409, "account_name_taken");
        await Client.SendAsync("GET", accounts + "/missing", null, 404, "not_found");
        await Client.SendAsync("PUT", accounts + "/missing", body, 404, "not_found");
        await AddUserAsync("Member", path);
        await Other.SendAsync("POST", accounts, body, 403);
        await Other.SendAsync("PUT", path, body, 403);
        await Other.SendAsync("DELETE", path, new { }, 403);
    }

    [TestMethod]
    public async Task ConcurrentCreatesAndFailedRenamesPreserveUniqueness()
    {
        await ManagerAsync();
        var results = await Task.WhenAll(new[] { "Shared", "sHARED" }
            .Select(name => Client.WriteAsync("POST", "/api/accounts", new { name })));
        CollectionAssert.AreEquivalent(new[] { 201, 409 }, results.Select(result => (int)result.StatusCode).ToArray());

        for (var index = 0; index < 10; index++)
        {
            await Client.AccountAsync($"Account {index}");
        }

        var accounts = (await Client.GetAsync("/api/accounts")).AsArray();
        Assert.AreEqual(11, accounts.Count);
        var original = accounts.Single(account => account!["name"]!.ToString() == "Account 0")!;
        var path = $"/api/accounts/{original["id"]}";
        await Client.SendAsync("PUT", path, new { name = "SHARED" }, 409, "account_name_taken");
        await Client.SendAsync("PUT", path, new { name = " " }, 400, "invalid_account_name");
        Assert.IsTrue(JsonNode.DeepEquals(original, await Client.GetAsync(path)));
    }

    [TestMethod]
    public async Task RetirementHidesAccountsAndPreservesAllowance()
    {
        await ManagerAsync();
        var empty = await Client.AccountAsync("Immediate", "0");
        await Client.SendAsync("DELETE", empty, new { }, 204);
        await Client.GetAsync(empty, 404);

        var path = await Client.AccountAsync("Retired", "10");
        await Client.SendAsync("POST", path + "/transactions", new { source = "deposit", amount = "1", idempotencyKey = Guid.NewGuid() });
        var before = await Client.SendAsync("PUT", path + "/allowance", new { enabled = true, amount = "5.00" });
        await AddUserAsync("Member", path);
        Assert.AreEqual(400, (int)(await Client.Http.DeleteAsync(path)).StatusCode);

        var retired = await Client.SendAsync("DELETE", path, new { }, 202);
        Assert.IsNotNull(retired["purgeAtUtc"]);
        Assert.AreEqual(0, (await Client.GetAsync("/api/accounts")).AsArray().Count);
        Assert.AreEqual(1, (await Client.GetAsync("/api/accounts/archived")).AsArray().Count);
        Assert.AreEqual(retired["purgeAtUtc"]!.ToString(), (await Client.GetAsync(path))["purgeAtUtc"]!.ToString());
        Assert.IsTrue(JsonNode.DeepEquals(before["scheduled"], (await Client.GetAsync(path + "/allowance"))["scheduled"]));
        await Client.SendAsync("PUT", path, new { name = "Blocked" }, 409);
        await Other.GetAsync("/api/accounts/archived", 403);
        await Other.GetAsync(path, 404);
        await Other.GetAsync(path + "/transactions", 404);
        await Other.GetAsync(path + "/allowance", 404);
        await Other.SendAsync("DELETE", path, new { }, 403);
        await Other.SendAsync("POST", path + "/reactivate", new { }, 403);

        await Client.SendAsync("POST", path + "/reactivate", new { }, 204);
        Assert.AreEqual(1, (await Client.GetAsync("/api/accounts")).AsArray().Count);
        Assert.IsTrue(JsonNode.DeepEquals(before["scheduled"], (await Client.GetAsync(path + "/allowance"))["scheduled"]));
    }

    [TestMethod]
    public async Task PrivatePagesStayIsolatedAndAccountsSurviveRestart()
    {
        await ManagerAsync();
        const string marker = "Private account marker";
        var path = await Client.AccountAsync(marker);
        var account = await Client.GetAsync(path);

        foreach (var route in new[] { path[4..], "/accounts" })
        {
            var responses = await Task.WhenAll(Client.Http.GetAsync(route), Other.Http.GetAsync(route));
            var authenticated = await responses[0].Content.ReadAsStringAsync();
            var anonymous = await responses[1].Content.ReadAsStringAsync();

            Assert.IsTrue(responses[0].Headers.CacheControl?.NoStore);
            Assert.Contains(marker, authenticated);
            Assert.DoesNotContain(Client.Session, authenticated);
            Assert.DoesNotContain(marker, anonymous);
            Assert.Contains("Sign in", anonymous);
        }

        await Other.GetAsync("/api/accounts", 401);
        await Instance.StartAsync(restart: true);
        Assert.IsTrue(JsonNode.DeepEquals(account, await Client.GetAsync(path)));
    }
}
