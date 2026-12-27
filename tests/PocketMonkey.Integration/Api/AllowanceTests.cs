using System.Text.Json.Nodes;
using System.Net.Http.Json;

namespace PocketMonkey.Integration.Api;

[TestClass]
public sealed class AllowanceTests : ApiTest
{
    [TestMethod]
    public async Task ValidateAndPersistConfigurationWithoutCrediting()
    {
        await Client.GetAsync("/api/accounts/missing/allowance", 401);
        await ManagerAsync();
        var account = await Client.AccountAsync("Allowance API");
        var path = account + "/allowance";
        var initial = await Client.GetAsync(path);
        Assert.IsNull(initial["current"]);
        Assert.IsNull(initial["scheduled"]);
        Assert.AreEqual(0, initial["recentExecutions"]!.AsArray().Count);
        Assert.AreEqual(400, (int)(await Client.Http.PutAsJsonAsync(path, new { enabled = true, amount = "12.34" })).StatusCode);
        await Client.SendAsync("PUT", path, new { enabled = true, amount = "12.34" }, 409);
        await Client.SendAsync("POST", account + "/opening", new { amount = "0", idempotencyKey = Guid.NewGuid() });
        var before = await Client.GetAsync(account + "/transactions");

        foreach (var amount in new[] { "0", "-1", "1.001", "92233720368547758.08", "1,23", null })
        {
            await Client.SendAsync("PUT", path, new { enabled = true, amount }, 400, "invalid_allowance_amount");
        }

        var state = await Client.SendAsync("PUT", path, new { enabled = true, amount = "92233720368547758.07" });
        Assert.IsNull(state["current"]);
        Assert.AreEqual("92233720368547758.07", state["scheduled"]!["amount"]!.ToString());
        Assert.AreEqual(state["nextEffectiveMonth"]!.ToString(), state["scheduled"]!["effectiveMonth"]!.ToString());
        await Client.SendAsync("PUT", "/api/accounts/missing/allowance", new { enabled = false }, 404);
        await Instance.StartAsync(restart: true);
        Assert.IsTrue(JsonNode.DeepEquals(state, await Client.GetAsync(path)));
        Assert.IsTrue(JsonNode.DeepEquals(before, await Client.GetAsync(account + "/transactions")));
        Assert.AreEqual("0.00", (await Client.GetAsync(account))["balance"]!.ToString());
        await AddUserAsync("Member", account);
        await Other.GetAsync(path);
        await Other.SendAsync("PUT", path, new { enabled = false, expectedRevisionId = state["latestRevisionId"] }, 403);
    }

    [TestMethod]
    public async Task ConcurrentEditsConflictAndRetriesPreserveRevision()
    {
        await ManagerAsync();
        var account = await Client.AccountAsync("Concurrent allowance", "0");
        var path = account + "/allowance";
        var token = (await Client.GetAsync("/api/auth/csrf"))["token"]!.ToString();
        var responses = await Task.WhenAll(new[] { "10", "20" }.Select(amount =>
            Client.WriteAsync("PUT", path, new { enabled = true, amount }, token)));
        CollectionAssert.AreEquivalent(new[] { 200, 409 }, responses.Select(response => (int)response.StatusCode).ToArray());
        var state = await Client.GetAsync(path);
        var amount = state["scheduled"]!["amount"]!.ToString();
        var replay = await Client.SendAsync("PUT", path, new { enabled = true, amount });
        Assert.IsTrue(JsonNode.DeepEquals(state, replay));
        var revision = state["latestRevisionId"]!.ToString();
        var updated = await Client.SendAsync("PUT", path, new { enabled = false, expectedRevisionId = revision });
        Assert.IsFalse(updated["scheduled"]!["enabled"]!.GetValue<bool>());
        Assert.AreEqual(amount, updated["scheduled"]!["amount"]!.ToString());
        await Client.SendAsync("PUT", path, new { enabled = true, amount = "30", expectedRevisionId = revision }, 409);
        Assert.AreEqual("0.00", (await Client.GetAsync(account))["balance"]!.ToString());
    }
}
