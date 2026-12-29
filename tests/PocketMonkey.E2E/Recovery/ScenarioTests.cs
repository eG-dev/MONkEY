namespace PocketMonkey.E2E.Recovery;

[TestClass]
public sealed class ScenarioTests : WorkflowTest
{
    protected override string FinancialSnapshot => "signed-balances.json";
    protected override int? RetentionMonths => 24;

    [TestMethod]
    [TestCategory("Desktop")]
    public async Task RecoveredBalancesRespectPermissions()
    {
        const string id = "10000000-0000-0000-0000-000000000001";
        await LoginAsync(BootstrapManager(), Page);

        var accounts = await ReadJsonAsync(await Page.APIRequest.GetAsync("/api/accounts"));

        Assert.AreEqual(3, accounts.GetArrayLength());
        Assert.AreEqual("12.50", accounts.EnumerateArray().Single(item => item.GetProperty("id").GetString() == id)
            .GetProperty("balance").GetString());

        var path = $"/api/accounts/{id}/transactions";
        var posted = await WriteAsync("POST", path,
            new { source = "deposit", amount = "1.25", idempotencyKey = Guid.NewGuid(), comment = "After recovery" }, Page);

        Assert.AreEqual(200, posted.Status);
        await Page.GotoAsync($"/accounts/{id}");
        await Expect(Page.Locator("#account-details-balance")).ToHaveTextAsync("+13.75 €");
        await Expect(Page.GetByTestId("ledger-entry").First).ToContainTextAsync("After recovery");
        await CaptureAsync("recovered-account.png", Page);

        var member = await CreateMemberAsync([id], Page);
        var denied = await WriteAsync("POST", path, new { source = "deposit", amount = "1.00", idempotencyKey = Guid.NewGuid() }, Page);

        Assert.AreEqual(403, denied.Status);

        await Context.ClearCookiesAsync();
        await SignInAsync(member, $"/accounts/{id}", Page);
        await Expect(Page.Locator("#account-details-balance")).ToHaveTextAsync("+13.75 €");
    }
}
