using System.Text.Json.Nodes;

namespace PocketMonkey.E2E.Accounts;

[TestClass]
public sealed class HistoryFilterTests : WorkflowTest
{
    protected override int? RetentionMonths => 24;

    [TestMethod]
    public async Task FilteredHistoryPreservesSnapshotAndDetectsRetention()
    {
        var manager = BootstrapManager();
        var more = Page.GetByRole(AriaRole.Button, new() { Name = "Load more…" });
        var filter = Page.GetByRole(AriaRole.Switch, new() { Name = "Allowance credits only" });
        await LoginAsync(manager);
        var account = await CreateAccountAsync("History filter");
        var reader = await CreateReaderAsync();
        await LoginAsync(manager);
        var other = await CreateAccountAsync("Unassigned history");
        var path = $"/api/accounts/{IdOf(account)}/transactions";
        await PostOpeningAsync(account, "10.00");

        var empty = await GetJsonAsync($"{path}?source=allowance");
        Assert.IsEmpty(empty.GetProperty("entries").EnumerateArray());
        Assert.AreEqual(0, empty.GetProperty("totalCount").GetInt32());
        Assert.IsNull(empty.GetProperty("nextCursor").GetString());
        await SignInAsync(manager, $"/accounts/{IdOf(account)}");
        await Page.Locator("#account-details-tab-bookings").ClickAsync();
        await filter.ClickAsync();
        await Expect(Page.Locator("#account-details-history-empty")).ToBeVisibleAsync();
        await Expect(more).ToBeHiddenAsync();

        await Page.GotoAsync("about:blank");
        Docker("stop", Container);
        Assert.AreEqual("allowance_fixture_ready", Probe("allowance-fixture", "/data/monkey.db", IdOf(account), "seed-long-history"));
        await StartAsync();
        await EventuallyAsync(async () => (await GetJsonAsync($"{path}?source=allowance")).GetProperty("totalCount").GetInt32(), 12);

        for (var index = 0; index < 11; index++)
        {
            var response = await WriteAsync("POST", path, new
            {
                amount = "0.01",
                source = "deposit",
                comment = $"Manual {index}",
                idempotencyKey = Guid.NewGuid().ToString()
            });

            Assert.AreEqual(200, response.Status);
        }

        var first = await GetJsonAsync($"{path}?pageSize=10&source=allowance");
        Assert.AreEqual(12, first.GetProperty("totalCount").GetInt32());
        var allowanceCursor = Uri.EscapeDataString(first.GetProperty("nextCursor").GetString()!);
        Assert.AreEqual(10, first.GetProperty("entries").GetArrayLength());
        Assert.IsTrue(first.GetProperty("entries").EnumerateArray().All(entry => entry.GetProperty("source").GetString() == "allowance"));
        Assert.AreEqual(400, (await Request.GetAsync($"{path}?pageSize=10&cursor={allowanceCursor}")).Status);
        Assert.AreEqual("invalid_history_source", (await GetJsonAsync($"{path}?source=deposit")).GetProperty("code").GetString());

        Assert.AreEqual(200, (await WriteAsync("POST", path, new
        {
            amount = "0.01",
            source = "withdrawal",
            idempotencyKey = Guid.NewGuid().ToString()
        })).Status);
        var second = await GetJsonAsync($"{path}?pageSize=10&source=allowance&cursor={allowanceCursor}");
        Assert.AreEqual(12, second.GetProperty("totalCount").GetInt32());
        Assert.AreEqual(2, second.GetProperty("entries").GetArrayLength());
        var uniqueIds = first.GetProperty("entries").EnumerateArray()
            .Concat(second.GetProperty("entries").EnumerateArray())
            .Select(entry => entry.GetProperty("id").GetString())
            .Distinct();
        Assert.AreEqual(12, uniqueIds.Count());
        Assert.IsNull(second.GetProperty("nextCursor").GetString());

        var unfiltered = await GetJsonAsync($"{path}?pageSize=10");
        var cursor = unfiltered.GetProperty("nextCursor").GetString()!;
        var encoded = Convert.FromBase64String(cursor);
        var legacy = JsonNode.Parse(encoded)!.AsObject();
        legacy.Remove("Source");
        var legacyCursor = Convert.ToBase64String(JsonSerializer.SerializeToUtf8Bytes(legacy));
        Assert.AreEqual(200, (await Request.GetAsync($"{path}?cursor={Uri.EscapeDataString(legacyCursor)}")).Status);
        Assert.AreEqual(400, (await Request.GetAsync($"{path}?source=allowance&cursor={Uri.EscapeDataString(cursor)}")).Status);

        await LoginAsync(reader);
        Assert.AreEqual(200, (await Request.GetAsync($"{path}?source=allowance")).Status);
        Assert.AreEqual(404, (await Request.GetAsync($"/api/accounts/{IdOf(other)}/transactions?source=allowance")).Status);

        await Page.GotoAsync($"/accounts/{IdOf(account)}");
        await Expect(Page.Locator("#account-details-tab-overview")).ToBeEnabledAsync();
        await Page.Locator("#account-details-tab-overview").FocusAsync();
        await Page.Keyboard.PressAsync("ArrowRight");
        await Expect(Page.Locator("#account-details-tab-bookings")).ToBeFocusedAsync();
        await Expect(Page.Locator("#account-details-tab-bookings")).ToHaveAttributeAsync("aria-selected", "true");
        await Expect(Page.GetByTestId("ledger-entry")).ToHaveCountAsync(10);
        await filter.ClickAsync();
        await Expect(filter).ToHaveAttributeAsync("aria-checked", "true");
        await Expect(Page.GetByTestId("ledger-entry")).ToHaveCountAsync(10);
        await Expect(Page.GetByText("10 of 12 loaded")).ToBeVisibleAsync();
        await Expect(Page.GetByTestId("ledger-entry").First).ToContainTextAsync("Allowance");
        await more.ClickAsync();
        await Expect(Page.GetByTestId("ledger-entry")).ToHaveCountAsync(12);
        await Expect(more).ToBeHiddenAsync();
        await Page.Locator("#account-details-tab-overview").ClickAsync();
        await Page.Locator("#account-details-tab-bookings").ClickAsync();
        await Expect(filter).ToHaveAttributeAsync("aria-checked", "true");
        await Expect(Page.GetByTestId("ledger-entry")).ToHaveCountAsync(12);
        await filter.ClickAsync();
        await Expect(Page.GetByTestId("ledger-entry")).ToHaveCountAsync(10);
        await Expect(more).ToBeVisibleAsync();
        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        await filter.ClickAsync();
        await Expect(Page.GetByText("10 of 12 loaded")).ToBeVisibleAsync();
        await Page.GotoAsync("about:blank");
        Docker("stop", Container);
        Assert.AreEqual("retention_fixture_ready", Probe("retention-fixture", "/data/monkey.db", IdOf(account)));
        await StartAsync();
        await EventuallyAsync(async () => (await GetJsonAsync($"{path}?source=allowance")).GetProperty("totalCount").GetInt32(), 0);

        var conflict = await Request.GetAsync($"{path}?source=allowance&cursor={allowanceCursor}");
        Assert.AreEqual(409, conflict.Status);
        Assert.AreEqual("history_retention_changed", (await ReadJsonAsync(conflict)).GetProperty("code").GetString());
        await Page.GotoAsync($"/accounts/{IdOf(account)}");
        await Page.Locator("#account-details-tab-bookings").ClickAsync();
        await filter.ClickAsync();
        await Expect(Page.Locator("#account-details-history-empty")).ToBeVisibleAsync();
        await Expect(filter).ToHaveAttributeAsync("aria-checked", "true");
        await Expect(more).ToBeHiddenAsync();
    }
}
