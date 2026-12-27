using System.Net.Http.Json;
using System.Text.Json.Nodes;

namespace PocketMonkey.Integration.Api;

[TestClass]
public sealed class LedgerTests : ApiTest
{
    [TestMethod]
    public async Task OpeningRequiresAuthorizationAndExactSignedAmounts()
    {
        var payload = new { amount = "0", idempotencyKey = Guid.NewGuid(), comment = "Opening" };
        await Client.SendAsync("POST", "/api/accounts/missing/opening", payload, 401);
        await ManagerAsync();
        var account = await Client.AccountAsync("Opening");
        var path = account + "/opening";
        Assert.AreEqual(400, (int)(await Client.Http.PostAsJsonAsync(path, payload)).StatusCode);
        await Client.SendAsync("POST", "/api/accounts/missing/opening", payload, 404);

        foreach (var amount in new[] { "", "-92233720368547758.09", "1.001", "1e2", " 1.00", "NaN", "92233720368547758.08", null })
        {
            await Client.SendAsync("POST", path, new { amount, payload.idempotencyKey }, 400, "invalid_opening_amount");
        }

        await Client.SendAsync("POST", path, new { amount = 12.34, payload.idempotencyKey }, 400);
        await Client.SendAsync("POST", path, new { payload.amount, idempotencyKey = "invalid" }, 400, "invalid_idempotency_key");
        await Client.SendAsync("POST", path, payload with { comment = new string('A', 501) }, 400, "invalid_comment");
        await AddUserAsync("Member", account);
        await Other.SendAsync("POST", path, payload, 403);
        await Client.SendAsync("POST", path, payload);
        Assert.AreEqual("0.00", (await Client.GetAsync(account))["balance"]!.ToString());
        Assert.AreEqual(404, (int)(await Client.Http.PutAsJsonAsync(path, payload)).StatusCode);
        Assert.AreEqual(404, (int)(await Client.Http.DeleteAsync(path)).StatusCode);
    }

    [TestMethod]
    public async Task ConcurrentOpeningsAndRetriesOnlyInitializeOnce()
    {
        await ManagerAsync();
        var account = await Client.AccountAsync("First");
        var path = account + "/opening";
        var payload = new { amount = "42.17", comment = "Start", idempotencyKey = Guid.NewGuid() };

        var entries = await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => Client.SendAsync("POST", path, payload)));

        Assert.IsTrue(entries.All(entry => JsonNode.DeepEquals(entry, entries[0])));
        Assert.AreEqual(payload.amount, (await Client.GetAsync(account))["balance"]!.ToString());
        await Client.SendAsync("POST", path, payload with { amount = "42.18" }, 409, "idempotency_conflict");
        await Client.SendAsync("POST", path, payload with { comment = "Changed" }, 409, "idempotency_conflict");
        await Client.SendAsync("POST", path, payload with { idempotencyKey = Guid.NewGuid() }, 409, "already_initialized");

        var other = await Client.AccountAsync("Other");
        await Client.SendAsync("POST", other + "/opening", payload, 409, "idempotency_conflict");
        var results = await Task.WhenAll(Enumerable.Range(0, 2).Select(_ =>
            Client.WriteAsync("POST", other + "/opening", new { amount = "0.10", idempotencyKey = Guid.NewGuid() })));

        CollectionAssert.AreEquivalent(new[] { 200, 409 }, results.Select(response => (int)response.StatusCode).ToArray());
        Assert.AreEqual("0.10", (await Client.GetAsync(other))["balance"]!.ToString());
    }

    [TestMethod]
    public async Task TransactionsRequirePositiveInputAndInitializedAccount()
    {
        const string missing = "/api/accounts/missing/transactions";
        var payload = new { amount = "0.02", source = "withdrawal", idempotencyKey = Guid.NewGuid(), comment = "Item" };
        await Client.GetAsync(missing, 401);
        await Client.SendAsync("POST", missing, payload, 401);
        await ManagerAsync();
        var account = await Client.AccountAsync("Transactions");
        var path = account + "/transactions";
        Assert.AreEqual(0, (await Client.GetAsync(path))["totalCount"]!.GetValue<int>());
        await Client.SendAsync("POST", path, payload, 409, "not_initialized");
        await Client.SendAsync("POST", account + "/opening", new { amount = "-0.01", idempotencyKey = Guid.NewGuid() });
        await Client.SendAsync("POST", missing, payload, 404);
        Assert.AreEqual(400, (int)(await Client.Http.PostAsJsonAsync(path, payload)).StatusCode);

        foreach (var amount in new[] { "0", "0.00", "-0.01", "1.001", "1e2", "NaN", " 1.00", "92233720368547758.08", null })
        {
            await Client.SendAsync("POST", path, new { amount, payload.source, payload.idempotencyKey }, 400, "invalid_transaction_amount");
        }

        await Client.SendAsync("POST", path, new { amount = 1, payload.source, payload.idempotencyKey }, 400);
        await Client.SendAsync("POST", path, new { payload.amount, source = 1, payload.idempotencyKey }, 400);
        await Client.SendAsync("POST", path, payload with { source = "unknown" }, 400);
        await Client.SendAsync("POST", path, payload with { source = "opening" }, 400, "invalid_transaction_source");
        await Client.SendAsync("POST", path, payload with { comment = new string('A', 501) }, 400, "invalid_comment");
        await Client.SendAsync("POST", path, new { payload.amount, payload.source, idempotencyKey = "bad" }, 400, "invalid_idempotency_key");

        var entry = await Client.SendAsync("POST", path, payload);
        Assert.AreEqual("-0.02", entry["amount"]!.ToString());
        Assert.AreEqual("-0.03", (await Client.GetAsync(account))["balance"]!.ToString());
        await Client.SendAsync("GET", path + "?pageSize=0", null, 400, "invalid_page_size");
        await Client.SendAsync("GET", path + "?pageSize=101", null, 400, "invalid_page_size");
        await Client.SendAsync("GET", path + "?cursor=bad", null, 400, "invalid_history_cursor");
        await AddUserAsync("Member", account);
        await Other.GetAsync(path);
        await Other.SendAsync("POST", path, payload, 403);
        Assert.AreEqual(404, (int)(await Client.Http.PutAsJsonAsync(path, payload)).StatusCode);
        Assert.AreEqual(404, (int)(await Client.Http.DeleteAsync(path)).StatusCode);
    }

    [TestMethod]
    public async Task ConcurrentWritesPreserveSnapshotsAndRetryIdentity()
    {
        var manager = Instance.BootstrapManager();
        var profile = await Client.LoginAsync(manager);
        var account = await Client.AccountAsync("Concurrent", "0");
        var other = await Client.AccountAsync("Other", "0");
        var path = account + "/transactions";

        await Task.WhenAll(Enumerable.Range(0, 10).Select(index => Client.SendAsync("POST", path, new
        {
            amount = index % 2 == 0 ? "0.10" : "0.20",
            source = index % 2 == 0 ? "deposit" : "withdrawal",
            idempotencyKey = Guid.NewGuid()
        })));

        Assert.AreEqual("-0.50", (await Client.GetAsync(account))["balance"]!.ToString());
        var payload = new { amount = "0.10", source = "deposit", idempotencyKey = Guid.NewGuid(), comment = "Retry" };
        var retries = await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => Client.SendAsync("POST", path, payload)));
        Assert.IsTrue(retries.All(entry => JsonNode.DeepEquals(entry, retries[0])));
        Assert.AreEqual("-0.40", (await Client.GetAsync(account))["balance"]!.ToString());

        foreach (var changed in new[] { payload with { amount = "0.11" }, payload with { source = "withdrawal" }, payload with { comment = "Changed" } })
        {
            await Client.SendAsync("POST", path, changed, 409, "idempotency_conflict");
        }

        await Client.SendAsync("POST", other + "/transactions", payload, 409, "idempotency_conflict");
        await Client.SendAsync("POST", account + "/opening", new { payload.amount, payload.idempotencyKey }, 409, "idempotency_conflict");

        var page = await Client.GetAsync(path + "?pageSize=3");
        var fresh = await Client.SendAsync("POST", path, payload with { amount = "0.25", idempotencyKey = Guid.NewGuid() });
        var entries = page["entries"]!.AsArray().ToList();
        var cursor = page["nextCursor"]!.ToString();
        await Client.GetAsync(other + "/transactions?cursor=" + Uri.EscapeDataString(cursor), 400);

        while (cursor != null)
        {
            page = await Client.GetAsync(path + "?pageSize=3&cursor=" + Uri.EscapeDataString(cursor));
            entries.AddRange(page["entries"]!.AsArray());
            Assert.IsLessThanOrEqualTo(12, entries.Count);
            cursor = page["nextCursor"]?.ToString();
        }

        Assert.AreEqual(12, entries.Count);
        Assert.AreEqual(12, entries.Select(entry => entry!["id"]!.ToString()).Distinct().Count());
        Assert.AreEqual("opening", entries.Last()!["source"]!.ToString());
        Assert.IsTrue(entries.All(entry => entry!["id"]!.ToString() != fresh["id"]!.ToString()
            && entry["actorId"]!.ToString() == profile["id"]!.ToString() && entry["idempotencyKey"] == null));

        await Client.SendAsync("PUT", $"/api/users/{profile["id"]}",
            new { displayName = "Renamed", role = "Manager", isActive = true }, 204);
        await Client.LoginAsync(manager);
        await Instance.StartAsync(restart: true);
        Assert.AreEqual("-0.15", (await Client.GetAsync(account))["balance"]!.ToString());
        Assert.AreEqual("Renamed", (await Client.SendAsync("POST", path, payload))["actorDisplayName"]!.ToString());
        Assert.AreEqual(fresh["id"]!.ToString(), (await Client.GetAsync(path))["entries"]![0]!["id"]!.ToString());
    }

    [TestMethod]
    public async Task OverflowLeavesHistoryUnchanged()
    {
        await ManagerAsync();

        foreach (var (amount, source) in new[] { ("92233720368547758.07", "deposit"), ("-92233720368547758.08", "withdrawal") })
        {
            var account = await Client.AccountAsync(source, amount);
            var path = account + "/transactions";
            var before = await Client.GetAsync(path);

            await Client.SendAsync("POST", path, new { amount = "0.01", source, idempotencyKey = Guid.NewGuid() }, 409, "balance_overflow");

            Assert.IsTrue(JsonNode.DeepEquals(before, await Client.GetAsync(path)));
            Assert.AreEqual(amount, (await Client.GetAsync(account))["balance"]!.ToString());
        }
    }

    [TestMethod]
    public async Task CurrencyChangesPreserveOpeningAmountAndActor()
    {
        var manager = Instance.BootstrapManager();
        var profile = await Client.LoginAsync(manager);
        var account = await Client.AccountAsync("Exact private ledger");
        var payload = new { amount = "92233720368547758.07", idempotencyKey = Guid.NewGuid(), comment = "Private opening comment" };
        var entry = await Client.SendAsync("POST", account + "/opening", payload);

        Assert.AreEqual(profile["id"]!.ToString(), entry["actorId"]!.ToString());
        await Client.SendAsync("PUT", $"/api/users/{profile["id"]}",
            new { displayName = "Renamed Manager", role = "Manager", isActive = true }, 204);
        await Client.LoginAsync(manager);
        entry["actorDisplayName"] = "Renamed Manager";
        Assert.IsTrue(JsonNode.DeepEquals(entry, await Client.SendAsync("POST", account + "/opening", payload)));
        await AddUserAsync("Manager");
        await Other.SendAsync("POST", account + "/opening", payload, 409, "idempotency_conflict");
        await Instance.StartAsync(restart: true);
        Assert.IsTrue(JsonNode.DeepEquals(entry, (await Client.GetAsync(account + "/transactions"))["entries"]![0]));

        Containers.Docker("rm", "-f", Instance.Container);
        await Instance.RunAsync("USD");
        var relabeled = await Client.GetAsync(account);
        entry["currency"] = "USD";

        Assert.AreEqual(payload.amount, relabeled["balance"]!.ToString());
        Assert.AreEqual("USD", relabeled["currency"]!.ToString());
        Assert.IsTrue(JsonNode.DeepEquals(entry, relabeled["openingEntry"]));
        Assert.IsTrue(JsonNode.DeepEquals(entry, await Client.SendAsync("POST", account + "/opening", payload)));
    }
}
