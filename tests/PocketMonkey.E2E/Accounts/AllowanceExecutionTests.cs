using System.Globalization;
using System.Text.RegularExpressions;

namespace PocketMonkey.E2E.Accounts;

[TestClass]
public sealed class AllowanceExecutionTests : WorkflowTest
{
    private void ConfigureFixture(string accountId, string mode)
    {
        Assert.AreEqual("allowance_fixture_ready", Probe("allowance-fixture", "/data/monkey.db", accountId, mode));
    }

    private static string CreditTime(JsonElement state, string format)
    {
        var credit = state.GetProperty("latestExecution").GetProperty("creditedAtUtc").GetDateTimeOffset();
        var timezone = TimeZoneInfo.FindSystemTimeZoneById(state.GetProperty("timezone").GetString()!);

        return TimeZoneInfo.ConvertTime(credit, timezone).ToString(format, CultureInfo.GetCultureInfo("en-US"));
    }

    [TestMethod]
    public async Task InterruptedCreditsResumeOnlyOnce()
    {
        var manager = BootstrapManager();

        await LoginAsync(manager);

        var account = await CreateAccountAsync("Allowance restart");

        await PostOpeningAsync(account, "10.00");

        var reader = await CreateReaderAsync();

        await LoginAsync(manager);

        Docker("kill", "--signal", "KILL", Container);
        ConfigureFixture(IdOf(account), "seed-interrupted");
        await StartAsync();

        await EventuallyAsync(async () => (await GetJsonAsync($"/api/accounts/{IdOf(account)}")).GetProperty("balance").GetString(), "13.75");

        var state = await GetJsonAsync($"/api/accounts/{IdOf(account)}/allowance");
        var before = await GetJsonAsync($"/api/accounts/{IdOf(account)}/transactions");

        Assert.AreEqual("Europe/Berlin", state.GetProperty("timezone").GetString());
        Assert.AreEqual(JsonValueKind.Null, state.GetProperty("outstandingExecution").ValueKind);
        Assert.AreEqual(3, state.GetProperty("recentExecutions").GetArrayLength());
        var months = state.GetProperty("recentExecutions").EnumerateArray()
            .Select(run => run.GetProperty("businessMonth").GetString())
            .ToArray();
        CollectionAssert.AreEqual(months.OrderDescending().ToArray(), months);
        Assert.AreEqual(3, before.GetProperty("entries").EnumerateArray().Count(entry => entry.GetProperty("source").GetString() == "allowance"));

        await SignInAsync(manager, $"/accounts/{IdOf(account)}");

        await Expect(Page.Locator("#account-details-balance")).ToHaveTextAsync("+13.75 €");

        await Page.Locator("#account-details-tab-bookings").ClickAsync();
        await Expect(Page.GetByTestId("credit-run")).ToHaveCountAsync(0);
        await Expect(Page.Locator("#account-details-credit-outstanding")).ToHaveCountAsync(0);
        var credits = Page.GetByTestId("ledger-entry").Filter(new() { HasText = "Allowance" });
        await Expect(credits).ToHaveCountAsync(3);
        await Expect(credits.First).ToContainTextAsync($"Monthly allowance for {state.GetProperty("businessMonth").GetString()}");
        await Expect(credits.First).ToContainTextAsync("Automatic");
        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        await CaptureAsync("allowance-credited.png");

        var creditDate = CreditTime(state, "MMM d, yyyy");

        await Page.GotoAsync("/");
        await Expect(Page.GetByTestId("card-allowance")).ToContainTextAsync("+1.25 € per month");
        await Expect(Page.GetByTestId("card-allowance-execution")).ToHaveTextAsync($"Last credit: {creditDate}");

        await Page.GotoAsync("/accounts");

        await Expect(Page.GetByTestId("account-row-link")).ToContainTextAsync("Receives +1.25 € monthly");

        await Page.GotoAsync($"/accounts/{IdOf(account)}");

        var edit = Page.Locator("#account-details-allowance-edit");

        await Expect(edit).ToBeEnabledAsync();
        await Expect(Page.Locator("#account-details-allowance-status")).ToHaveTextAsync("Automatic monthly allowance active");
        await edit.ClickAsync();
        await Page.Locator("#account-details-allowance-amount").FillAsync("2.50");
        await Page.Locator("#account-details-allowance-save").ClickAsync();

        var nextMonth = MonthName(state.GetProperty("nextEffectiveMonth").GetString()!);

        await Expect(Page.Locator("#account-details-allowance-status")).ToHaveTextAsync("Automatic monthly allowance scheduled");
        await Expect(Page.Locator("#account-details-allowance-amount-display")).ToHaveTextAsync("+2.50 € per month");
        await Expect(Page.Locator("#account-details-allowance-current")).ToHaveTextAsync("This month's allowance is +1.25 €.");
        await Expect(Page.Locator("#account-details-allowance-scheduled")).ToHaveTextAsync($"Credits are posted automatically from {nextMonth}.");

        await Page.GotoAsync("/");

        await Expect(Page.GetByTestId("card-allowance-scheduled")).ToHaveTextAsync($"From {nextMonth}: +2.50 € per month");
        await Expect(Page.GetByTestId("card-allowance-execution")).ToHaveTextAsync($"Last credit: {creditDate}");
        await Page.GotoAsync($"/accounts/{IdOf(account)}");
        await Expect(edit).ToBeEnabledAsync();
        await edit.ClickAsync();
        await Page.Locator("#account-details-allowance-enabled").ClickAsync();
        await Page.Locator("#account-details-allowance-save").ClickAsync();

        foreach (var width in new[] { 360, 1440 })
        {
            await Page.SetViewportSizeAsync(width, 900);

            await Expect(Page.Locator("#account-details-allowance-scheduled")).ToHaveTextAsync($"Automatic allowance will be disabled from {nextMonth}.");
            await Expect(Page.Locator("#account-details-allowance-current")).ToHaveTextAsync("This month's allowance is +1.25 €.");
            await Expect(Page.Locator("#account-details-allowance-amount-display")).ToHaveCountAsync(0);

            Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));
            await CaptureAsync($"allowance-stops-{width}.png");
        }

        var memberPage = await NewPageAsync();

        await SignInAsync(reader, $"/accounts/{IdOf(account)}", page: memberPage);

        await Expect(memberPage.Locator("#account-details-allowance-scheduled")).ToHaveTextAsync($"Automatic allowance will be disabled from {nextMonth}.");
        await Expect(memberPage.Locator("#account-details-allowance-current")).ToHaveTextAsync("This month's allowance is +1.25 €.");
        await Expect(memberPage.Locator("#account-details-allowance-amount-display")).ToHaveCountAsync(0);
        await Expect(memberPage.Locator("#account-details-allowance-edit")).ToHaveCountAsync(0);
        await memberPage.Locator("#account-details-tab-bookings").ClickAsync();
        await Expect(memberPage.GetByTestId("ledger-entry").Filter(new() { HasText = "Allowance" })).ToHaveCountAsync(3);
        Assert.IsTrue(await memberPage.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));
        await memberPage.GotoAsync("/");

        await Expect(memberPage.GetByTestId("card-allowance-scheduled")).ToHaveTextAsync($"Automatic allowance disabled from {nextMonth}");
        await Expect(memberPage.GetByTestId("card-allowance-execution")).ToHaveTextAsync($"Last credit: {creditDate}");

        Docker("kill", "--signal", "KILL", Container);
        await StartAsync();

        await EventuallyAsync(async () => (await GetJsonAsync($"/api/accounts/{IdOf(account)}")).GetProperty("balance").GetString(), "13.75");
        Assert.IsTrue(JsonElement.DeepEquals(before, await GetJsonAsync($"/api/accounts/{IdOf(account)}/transactions")));
    }

    [TestMethod]
    public async Task RetirementPreservesCreditHistory()
    {
        var manager = BootstrapManager();

        await LoginAsync(manager);

        var account = await CreateAccountAsync("Retired active allowance");
        var path = $"/api/accounts/{IdOf(account)}";

        await PostOpeningAsync(account, "10");

        Docker("kill", "--signal", "KILL", Container);
        ConfigureFixture(IdOf(account), "seed-interrupted");
        await StartAsync();

        await EventuallyAsync(async () => (await GetJsonAsync(path)).GetProperty("balance").GetString(), "13.75");

        await SignInAsync(manager, $"/accounts/{IdOf(account)}");

        await Expect(Page.Locator("#account-details-allowance-status")).ToHaveTextAsync("Automatic monthly allowance active");
        await Page.Locator("#account-details-tab-bookings").ClickAsync();
        await Expect(Page.GetByTestId("ledger-entry").Filter(new() { HasText = "Allowance" })).ToHaveCountAsync(3);

        var lastCredit = await Page.GetByTestId("ledger-entry").Filter(new() { HasText = "Allowance" }).First.InnerTextAsync();
        var configuration = await GetJsonAsync($"{path}/allowance");

        Assert.AreEqual(202, (await WriteAsync("DELETE", path, new { })).Status);

        await Page.ReloadAsync();

        await Expect(Page.Locator("#account-details-allowance-status")).ToHaveTextAsync("Automatic monthly allowance paused");
        await Expect(Page.Locator("#account-details-allowance-paused-reason")).ToContainTextAsync("No automatic allowance credits are posted");
        await Expect(Page.Locator("#account-details-allowance-paused-reason")).ToHaveRoleAsync(AriaRole.Status);
        await Expect(Page.Locator("#account-details-allowance-amount-display")).ToHaveTextAsync("+1.25 € per month");
        await Expect(Page.Locator("#account-details-allowance-edit")).ToHaveCountAsync(0);
        await Page.Locator("#account-details-tab-bookings").ClickAsync();
        await Expect(Page.GetByTestId("ledger-entry").Filter(new() { HasText = "Allowance" }).First).ToHaveTextAsync(lastCredit, new() { UseInnerText = true });
        await Expect(Page.GetByTestId("ledger-entry").Filter(new() { HasText = "Allowance" })).ToHaveCountAsync(3);
        Assert.IsTrue(JsonElement.DeepEquals(configuration, await GetJsonAsync($"{path}/allowance")));

        Assert.AreEqual(204, (await WriteAsync("POST", $"{path}/reactivate", new { })).Status);

        await Page.ReloadAsync();

        await Expect(Page.Locator("#account-details-allowance-status")).ToHaveTextAsync("Automatic monthly allowance active");
        await Expect(Page.Locator("#account-details-allowance-paused-reason")).ToHaveCountAsync(0);
        await Page.Locator("#account-details-tab-bookings").ClickAsync();
        await Expect(Page.GetByTestId("ledger-entry").Filter(new() { HasText = "Allowance" }).First).ToHaveTextAsync(lastCredit, new() { UseInnerText = true });
    }

    [TestMethod]
    public async Task ReactivationRequiresOutstandingPolicy()
    {
        var manager = BootstrapManager();

        await LoginAsync(manager);

        var account = await CreateAccountAsync("Outstanding retirement");
        var path = $"/api/accounts/{IdOf(account)}";

        await PostOpeningAsync(account, "10");

        Docker("kill", "--signal", "KILL", Container);
        ConfigureFixture(IdOf(account), "seed-active-failure");
        await StartAsync();

        await SignInAsync(manager, $"/accounts/{IdOf(account)}");

        await Page.Locator("#account-details-tab-bookings").ClickAsync();
        await Expect(Page.Locator("#account-details-credit-outstanding")).ToContainTextAsync("failed");

        await Page.Locator("#account-details-delete").ClickAsync();
        await Page.Locator("#account-details-lifecycle-confirm").ClickAsync();

        await Expect(Page).ToHaveURLAsync(new Regex("/accounts$"));

        await Page.GetByTestId("archived-account-link").ClickAsync();
        await Page.Locator("#account-details-reactivate").ClickAsync();
        await Page.Locator("#account-details-lifecycle-confirm").ClickAsync();

        await Expect(Page.Locator("#account-details-lifecycle-error")).ToHaveTextAsync("Choose what to do with outstanding allowance.");
        await Expect(Page.Locator("#account-details-missed-credit")).Not.ToBeCheckedAsync();
        await Expect(Page.Locator("#account-details-missed-drop")).Not.ToBeCheckedAsync();
        Assert.IsNotNull((await GetJsonAsync(path)).GetProperty("purgeAtUtc").GetString());

        await Page.Locator("#account-details-missed-drop").CheckAsync();

        await Page.Locator("#account-details-lifecycle-confirm").ClickAsync();

        await EventuallyAsync(async () => (await GetJsonAsync(path)).GetProperty("purgeAtUtc").GetString(), null);
        await Expect(Page.Locator("#account-details-retired")).ToHaveCountAsync(0);
        await Expect(Page.Locator("#account-details-delete")).ToBeEnabledAsync();
        await Expect(Page.Locator("#account-details-credit-outstanding")).ToHaveCountAsync(0);
    }

    [TestMethod]
    [TestCategory("Responsive")]
    public Task ActiveAllowanceRecoversAfterRestart() => CheckFailedCreditAsync(true);

    [TestMethod]
    public Task DisabledAllowanceRecoversAfterRestart() => CheckFailedCreditAsync(false);

    private async Task CheckFailedCreditAsync(bool activeAllowance)
    {
        var manager = BootstrapManager();

        await LoginAsync(manager);

        var account = await CreateAccountAsync("Allowance failure");

        await PostOpeningAsync(account, "10.00");

        var reader = await CreateReaderAsync();

        await LoginAsync(manager);

        Docker("kill", "--signal", "KILL", Container);
        ConfigureFixture(IdOf(account), activeAllowance ? "seed-active-failure" : "seed-failure");
        await StartAsync();

        var allowancePath = $"/api/accounts/{IdOf(account)}/allowance";
        await EventuallyAsync(async () =>
        {
            var execution = (await GetJsonAsync(allowancePath)).GetProperty("outstandingExecution");

            return execution.ValueKind == JsonValueKind.Object ? execution.GetProperty("status").GetString() : null;
        }, "failed");

        var state = await GetJsonAsync(allowancePath);
        var history = await GetJsonAsync($"/api/accounts/{IdOf(account)}/transactions");

        var failed = state.GetProperty("outstandingExecution");
        var businessMonth = failed.GetProperty("businessMonth").GetString();
        Assert.AreEqual("execution_failed", failed.GetProperty("errorCode").GetString());
        Assert.IsGreaterThanOrEqualTo(2, failed.GetProperty("attempts").GetInt32());
        Assert.AreEqual(2, history.GetProperty("entries").GetArrayLength());
        Assert.AreEqual("11.25", (await GetJsonAsync($"/api/accounts/{IdOf(account)}")).GetProperty("balance").GetString());

        await SignInAsync(manager, $"/accounts/{IdOf(account)}");

        await Expect(Page.Locator("#account-details-credit-warning")).ToContainTextAsync("An allowance credit failed.");
        await Page.Locator("#account-details-view-bookings").ClickAsync();
        await Expect(Page.Locator("#account-details-credit-outstanding")).ToHaveRoleAsync(AriaRole.Alert);
        await Expect(Page.Locator("#account-details-credit-outstanding")).ToContainTextAsync($"+1.25 € for {businessMonth} failed.");
        await Expect(Page.Locator("#account-details-credit-attempt")).ToContainTextAsync("Last attempt:");
        await Expect(Page.Locator("#account-details-credit-failure-reason")).ToHaveTextAsync("The credit could not be saved. Automatic retry pending.");
        var historicalTimestamp = CreditTime(state, "MMM d, yyyy, h:mm:ss tt");

        await Expect(Page.GetByTestId("ledger-entry").First.Locator("time")).ToHaveTextAsync(historicalTimestamp);
        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        await CaptureAsync("allowance-failed.png");

        if (activeAllowance)
        {
            await Page.GotoAsync("/");
            await Expect(Page.GetByTestId("account-card-status")).ToHaveTextAsync("Credit run failed");
            await Expect(Page.GetByTestId("card-allowance-execution")).ToHaveTextAsync($"Credit for {businessMonth} failed. Automatic retry pending.");
        }
        else
        {
            await Page.GotoAsync("/");

            await Expect(Page.GetByTestId("card-allowance")).ToHaveTextAsync("No monthly allowance");
            await Expect(Page.GetByTestId("card-allowance-execution")).ToHaveCountAsync(0);
        }

        await Page.GotoAsync($"/accounts/{IdOf(account)}");

        var memberPage = await NewPageAsync();

        await SignInAsync(reader, $"/accounts/{IdOf(account)}", page: memberPage);

        var memberState = await ReadJsonAsync(await memberPage.APIRequest.GetAsync(allowancePath));
        var outstanding = memberState.GetProperty("outstandingExecution");

        Assert.AreEqual("failed", outstanding.GetProperty("status").GetString());
        Assert.AreEqual(JsonValueKind.Null, outstanding.GetProperty("attempts").ValueKind);
        Assert.AreEqual(JsonValueKind.Null, outstanding.GetProperty("lastAttemptAtUtc").ValueKind);
        Assert.AreEqual(JsonValueKind.Null, outstanding.GetProperty("errorCode").ValueKind);
        Assert.AreEqual(2, memberState.GetProperty("recentExecutions").GetArrayLength());
        Assert.IsTrue(memberState.GetProperty("recentExecutions").EnumerateArray().All(run =>
            run.GetProperty("attempts").ValueKind == JsonValueKind.Null &&
            run.GetProperty("lastAttemptAtUtc").ValueKind == JsonValueKind.Null &&
            run.GetProperty("errorCode").ValueKind == JsonValueKind.Null));

        await Expect(memberPage.Locator("#account-details-balance")).ToHaveTextAsync("+11.25 €");
        await memberPage.Locator("#account-details-tab-bookings").ClickAsync();
        await Expect(memberPage.Locator("#account-details-credit-outstanding")).ToHaveRoleAsync(AriaRole.Alert);
        await Expect(memberPage.Locator("#account-details-credit-outstanding")).ToContainTextAsync($"+1.25 € for {businessMonth} failed.");
        await Expect(memberPage.Locator("#account-details-credit-attempt")).ToHaveCountAsync(0);
        await Expect(memberPage.Locator("#account-details-credit-failure-reason")).ToHaveCountAsync(0);
        await Expect(memberPage.Locator("#account-details-allowance-edit")).ToHaveCountAsync(0);
        Assert.IsTrue(await memberPage.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));
        var memberOverview = await memberPage.GotoAsync("/");

        if (activeAllowance)
        {
            var failureText = $"Credit for {businessMonth} failed. Automatic retry pending.";

            Assert.Contains("Credit run failed", await memberOverview!.TextAsync());
            await Expect(memberPage.GetByTestId("account-card-status")).ToHaveTextAsync("Credit run failed");
            await Expect(memberPage.GetByTestId("card-allowance-execution")).ToHaveTextAsync(failureText);
            await Expect(memberPage.Locator("#account-details-credit-attempt")).ToHaveCountAsync(0);
            await Expect(memberPage.Locator("#account-details-credit-failure-reason")).ToHaveCountAsync(0);
        }
        else
        {
            await Expect(memberPage.GetByTestId("card-allowance-execution")).ToHaveCountAsync(0);
        }

        if (IsMobile)
        {
            return;
        }

        await Page.GotoAsync("about:blank");
        Docker("stop", Container);
        ConfigureFixture(IdOf(account), "remove-failure");
        await StartAsync();

        await EventuallyAsync(async () => (await GetJsonAsync($"/api/accounts/{IdOf(account)}")).GetProperty("balance").GetString(), activeAllowance ? "13.75" : "12.50");
        await Page.GotoAsync($"/accounts/{IdOf(account)}");

        await Page.Locator("#account-details-tab-bookings").ClickAsync();
        await Expect(Page.Locator("#account-details-credit-outstanding")).ToHaveCountAsync(0);
        await Expect(Page.GetByTestId("ledger-entry").Filter(new() { HasText = "Allowance" })).ToHaveCountAsync(activeAllowance ? 3 : 2);

        var recovered = await GetJsonAsync($"/api/accounts/{IdOf(account)}/transactions");
        var originalCredit = history.GetProperty("entries").EnumerateArray().Single(entry => entry.GetProperty("source").GetString() == "allowance");

        Assert.IsTrue(recovered.GetProperty("entries").EnumerateArray().Any(entry => JsonElement.DeepEquals(entry, originalCredit)));
    }
}
