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
        await Expect(Page.Locator("#account-details-allowance-edit")).ToBeEnabledAsync();
        var balanceColor = await Page.Locator("#account-details-balance").EvaluateAsync<string>("el => getComputedStyle(el).color");
        Assert.IsFalse(string.IsNullOrEmpty(balanceColor));
        await Expect(Page.Locator("#account-details-allowance-amount-display")).ToHaveCSSAsync("color", balanceColor);
        await Expect(Page.GetByTestId("ledger-entry").First.Locator(".amount-positive")).ToHaveCSSAsync("color", balanceColor);

        await Expect(Page.GetByTestId("credit-run")).ToHaveCountAsync(0);
        await Expect(Page.Locator("#account-details-credit-outstanding")).ToHaveCountAsync(0);
        var credits = Page.GetByTestId("ledger-entry").Filter(new() { HasText = "Allowance" });
        await Expect(credits).ToHaveCountAsync(3);
        await Expect(credits.First.Locator(".history-note")).ToHaveTextAsync(MonthName(state.GetProperty("businessMonth").GetString()!));
        await Expect(credits.First).ToContainTextAsync("Automatic");
        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        await CaptureAsync("allowance-credited.png");

        await Page.GotoAsync("/");
        await Expect(Page.GetByTestId("card-allowance")).ToHaveTextAsync("+1.25 € per month");
        await Expect(Page.GetByTestId("card-allowance-execution")).ToHaveCountAsync(0);

        await Page.GotoAsync("/accounts");

        var allowance = Page.GetByTestId("account-row-allowance");
        foreach (var width in new[] { 360, 1440 })
        {
            await Page.SetViewportSizeAsync(width, 900);

            var expected = width == 360 ? "+1.25 € per month" : "+1.25 €";
            await Expect(allowance).ToHaveTextAsync(expected, new() { UseInnerText = true });
            await Expect(allowance.Locator(".amount-positive:visible")).ToHaveCSSAsync("color", balanceColor);
        }

        await Page.GotoAsync($"/accounts/{IdOf(account)}");

        var edit = Page.Locator("#account-details-allowance-edit");

        await Expect(edit).ToBeEnabledAsync();
        await Expect(Page.Locator("#account-details-allowance-next")).ToContainTextAsync("Next credit on");
        await edit.ClickAsync();
        await Page.Locator("#account-details-allowance-amount").FillAsync("2.50");
        await Page.Locator("#account-details-allowance-save").ClickAsync();

        var effectiveMonth = state.GetProperty("nextEffectiveMonth").GetString()!;
        var nextMonth = MonthName(effectiveMonth);
        var shortMonth = MonthName(effectiveMonth, includeYear: false);

        await Expect(Page.Locator("#account-details-allowance-scheduled")).ToBeVisibleAsync();
        await Expect(Page.Locator("#account-details-allowance-amount-display.amount-positive")).ToHaveTextAsync("+2.50 €");
        await Expect(Page.Locator("#account-details-allowance-current")).ToHaveTextAsync("· This month +1.25 €");
        await Expect(Page.Locator("#account-details-allowance-scheduled")).ToContainTextAsync($"Automatically from {nextMonth}");

        await Page.GotoAsync("/");

        await CaptureAsync("overview-allowance-change.png");
        await Expect(Page.GetByTestId("card-allowance")).ToHaveTextAsync($"+2.50 € per month from {shortMonth}");
        await Expect(Page.GetByTestId("card-allowance-execution")).ToHaveCountAsync(0);
        await Page.GotoAsync($"/accounts/{IdOf(account)}");
        await Expect(edit).ToBeEnabledAsync();
        await edit.ClickAsync();
        await Page.Locator("#account-details-allowance-enabled").ClickAsync();
        await Page.Locator("#account-details-allowance-save").ClickAsync();

        foreach (var width in new[] { 360, 1440 })
        {
            await Page.SetViewportSizeAsync(width, 900);

            await Expect(Page.Locator("#account-details-allowance-scheduled")).ToHaveTextAsync($"Stops in {nextMonth}");
            await Expect(Page.Locator("#account-details-allowance-amount-display.amount-positive")).ToHaveTextAsync("+1.25 €");

            Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));
            await CaptureAsync($"allowance-stops-{width}.png");
        }

        var memberPage = await NewPageAsync();

        await SignInAsync(reader, $"/accounts/{IdOf(account)}", page: memberPage);

        await Expect(memberPage.Locator("#account-details-allowance-scheduled")).ToHaveTextAsync($"Stops in {nextMonth}");
        await Expect(memberPage.Locator("#account-details-allowance-amount-display.amount-positive")).ToHaveTextAsync("+1.25 €");
        await Expect(memberPage.Locator("#account-details-allowance-edit")).ToHaveCountAsync(0);
        await Expect(memberPage.GetByTestId("ledger-entry").Filter(new() { HasText = "Allowance" })).ToHaveCountAsync(3);
        Assert.IsTrue(await memberPage.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));
        await memberPage.GotoAsync("/");

        await Expect(memberPage.GetByTestId("card-allowance")).ToHaveTextAsync($"No allowance from {shortMonth}");
        await Expect(memberPage.GetByTestId("card-allowance-execution")).ToHaveCountAsync(0);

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

        await Expect(Page.Locator("#account-details-allowance-next")).ToContainTextAsync("Next credit on");
        await Expect(Page.GetByTestId("ledger-entry").Filter(new() { HasText = "Allowance" })).ToHaveCountAsync(3);

        var lastCredit = await Page.GetByTestId("ledger-entry").Filter(new() { HasText = "Allowance" }).First.InnerTextAsync();
        var configuration = await GetJsonAsync($"{path}/allowance");

        Assert.AreEqual(202, (await WriteAsync("DELETE", path, new { })).Status);

        await Page.ReloadAsync();

        await Expect(Page.Locator("#account-details-allowance-paused-reason")).ToBeVisibleAsync();
        await Expect(Page.Locator("#account-details-allowance-paused-reason")).ToContainTextAsync("Paused while");
        await Expect(Page.Locator("#account-details-allowance-paused-reason")).ToHaveRoleAsync(AriaRole.Status);
        await Expect(Page.Locator("#account-details-allowance-amount-display.amount-positive")).ToHaveTextAsync("+1.25 €");
        await Expect(Page.Locator("#account-details-allowance-edit")).ToHaveCountAsync(0);
        await Expect(Page.GetByTestId("ledger-entry").Filter(new() { HasText = "Allowance" }).First).ToHaveTextAsync(lastCredit, new() { UseInnerText = true });
        await Expect(Page.GetByTestId("ledger-entry").Filter(new() { HasText = "Allowance" })).ToHaveCountAsync(3);
        Assert.IsTrue(JsonElement.DeepEquals(configuration, await GetJsonAsync($"{path}/allowance")));

        Assert.AreEqual(204, (await WriteAsync("POST", $"{path}/reactivate", new { })).Status);

        await Page.ReloadAsync();

        await Expect(Page.Locator("#account-details-allowance-next")).ToContainTextAsync("Next credit on");
        await Expect(Page.Locator("#account-details-allowance-paused-reason")).ToHaveCountAsync(0);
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

        await Expect(Page.Locator("#account-details-credit-outstanding")).ToContainTextAsync("failed");

        await Page.Locator("#account-details-actions").ClickAsync();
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
        await Expect(Page.Locator("#account-details-actions")).ToBeEnabledAsync();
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

        await Expect(Page.Locator("#account-details-credit-outstanding")).ToHaveRoleAsync(AriaRole.Alert);
        await Expect(Page.Locator("#account-details-credit-outstanding")).ToContainTextAsync($"+1.25 € for {businessMonth} failed.");
        await Expect(Page.Locator("#account-details-credit-attempt")).ToContainTextAsync("Last attempt:");
        await Expect(Page.Locator("#account-details-credit-failure-reason")).ToHaveTextAsync("The credit could not be saved. Automatic retry pending.");
        var historicalTimestamp = CreditTime(state, "MMM d, yyyy, h:mm tt");

        await Expect(Page.GetByTestId("ledger-entry").First.Locator("time")).ToHaveTextAsync(historicalTimestamp);
        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        await CaptureAsync("allowance-failed.png");

        await Page.GotoAsync("/accounts");
        await Expect(Page.Locator("#shell-navigation-toggle")).ToBeEnabledAsync();

        var row = Page.GetByTestId("account-row").Filter(new() { HasText = "Allowance failure" });
        await Expect(row).ToBeVisibleAsync();
        await Expect(row.GetByText("Credit run failed")).ToHaveCountAsync(activeAllowance ? 1 : 0);

        if (activeAllowance && !IsMobile)
        {
            var accountName = row.GetByTestId("account-row-link").GetByText("Allowance failure", new() { Exact = true });
            var failureBadge = row.Locator(".badge-danger");
            await Expect(accountName).ToBeVisibleAsync();
            await Expect(failureBadge).ToBeVisibleAsync();

            var name = await accountName.BoundingBoxAsync();
            var badge = await failureBadge.BoundingBoxAsync();

            Assert.IsNotNull(name);
            Assert.IsNotNull(badge);
            Assert.IsTrue(badge.Y >= name.Y + name.Height && Math.Abs(badge.X - name.X) < 1);
        }

        if (activeAllowance)
        {
            await Page.GotoAsync("/");
            await Expect(Page.GetByTestId("account-card-status")).ToHaveTextAsync("Credit failed");
            await Expect(Page.GetByTestId("account-card").Locator(".badge")).ToHaveCountAsync(0);
            await Expect(Page.GetByTestId("card-allowance")).ToHaveCountAsync(0);
            await CaptureAsync("overview-credit-failed.png");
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
        await Expect(memberPage.Locator("#account-details-credit-outstanding")).ToHaveRoleAsync(AriaRole.Alert);
        await Expect(memberPage.Locator("#account-details-credit-outstanding")).ToContainTextAsync($"+1.25 € for {businessMonth} failed.");
        await Expect(memberPage.Locator("#account-details-credit-attempt")).ToHaveCountAsync(0);
        await Expect(memberPage.Locator("#account-details-credit-failure-reason")).ToHaveCountAsync(0);
        await Expect(memberPage.Locator("#account-details-allowance-edit")).ToHaveCountAsync(0);
        Assert.IsTrue(await memberPage.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));
        var memberOverview = await memberPage.GotoAsync("/");

        if (activeAllowance)
        {
            Assert.Contains("Credit failed", await memberOverview!.TextAsync());
            await Expect(memberPage.GetByTestId("account-card-status")).ToHaveTextAsync("Credit failed");
            await Expect(memberPage.GetByTestId("card-allowance-execution")).ToHaveTextAsync("Credit failed");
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

        await Expect(Page.Locator("#account-details-credit-outstanding")).ToHaveCountAsync(0);
        await Expect(Page.GetByTestId("ledger-entry").Filter(new() { HasText = "Allowance" })).ToHaveCountAsync(activeAllowance ? 3 : 2);

        var recovered = await GetJsonAsync($"/api/accounts/{IdOf(account)}/transactions");
        var originalCredit = history.GetProperty("entries").EnumerateArray().Single(entry => entry.GetProperty("source").GetString() == "allowance");

        Assert.IsTrue(recovered.GetProperty("entries").EnumerateArray().Any(entry => JsonElement.DeepEquals(entry, originalCredit)));
    }
}
