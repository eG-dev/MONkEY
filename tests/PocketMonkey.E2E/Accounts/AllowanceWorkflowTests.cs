namespace PocketMonkey.E2E.Accounts;

[TestClass]
public sealed class AllowanceWorkflowTests : WorkflowTest
{
    [TestMethod]
    public async Task RevokedAssignmentsHideAllowances()
    {
        var manager = BootstrapManager();
        await LoginAsync(manager);
        var account = await CreateAccountAsync("Allowance access");

        Assert.AreEqual(200, (await WriteAsync("POST", "/api/accounts/" + IdOf(account) + "/opening", new
        {
            amount = "0",
            idempotencyKey = Guid.NewGuid().ToString()
        })).Status);

        var reader = await CreateReaderAsync();
        var profile = await GetJsonAsync("/api/auth/me");
        var path = "/api/users/" + IdOf(profile) + "/account-assignments";
        await LoginAsync(manager);
        await SignInAsync(reader, "/accounts/" + IdOf(account));

        var summary = Page.Locator("#account-details-allowance-disabled");
        var refresh = Page.Locator("#account-details-refresh");

        await Expect(refresh).ToBeEnabledAsync();
        await Expect(summary).ToBeVisibleAsync();

        Assert.AreEqual(200, (await WriteAsync("PUT", path, new { accountIds = Array.Empty<string>() })).Status);
        await refresh.ClickAsync();
        await Expect(Page.Locator("#account-details-error")).ToHaveRoleAsync(AriaRole.Alert);
        await Expect(summary).ToHaveCountAsync(0);
        var alert = (await Page.Locator("#account-details-error").BoundingBoxAsync())!;
        var retry = (await Page.Locator("#account-details-retry").BoundingBoxAsync())!;
        Assert.IsTrue(retry.Y > alert.Y + alert.Height);
        await CaptureAsync("account-retry.png");

        Assert.AreEqual(200, (await WriteAsync("PUT", path, new { accountIds = new[] { IdOf(account) } })).Status);
        await Page.Locator("#account-details-retry").ClickAsync();
        await Expect(summary).ToBeVisibleAsync();
    }

    [TestMethod]
    [TestCategory("Responsive")]
    public async Task MembersSeeScheduledChangesWithoutCredits()
    {
        var manager = BootstrapManager();

        await LoginAsync(manager);

        var account = await CreateAccountAsync("Allowance workflow");

        await SignInAsync(manager, $"/accounts/{IdOf(account)}");

        var edit = Page.Locator("#account-details-allowance-edit");

        await Expect(edit).ToHaveCountAsync(0);

        var opening = await WriteAsync("POST", $"/api/accounts/{IdOf(account)}/opening", new
        {
            amount = "0",
            idempotencyKey = Guid.NewGuid().ToString()
        });

        Assert.AreEqual(200, opening.Status);

        var reader = await CreateReaderAsync();

        await LoginAsync(manager);

        var before = await GetJsonAsync($"/api/accounts/{IdOf(account)}/transactions");

        await ReloadShellAsync();

        await Expect(edit).ToBeEnabledAsync();
        await Expect(Page.Locator("#account-details-allowance-disabled")).ToHaveTextAsync("No allowance set");
        await Expect(Page.Locator("#account-details-allowance-amount-display.balance.amount-zero")).ToHaveTextAsync("0 €");

        await edit.ClickAsync();

        await Expect(Page.Locator("#account-details-allowance-dialog")).ToHaveAccessibleNameAsync("Set allowance");

        var enabled = Page.Locator("#account-details-allowance-enabled");
        var amount = Page.Locator("#account-details-allowance-amount");
        var save = Page.Locator("#account-details-allowance-save");

        await Expect(enabled).ToHaveAccessibleNameAsync("Monthly allowance");
        await Expect(amount).Not.ToBeVisibleAsync();
        await Expect(Page.Locator("#account-details-allowance-effective")).Not.ToBeVisibleAsync();
        await Expect(save).ToBeEnabledAsync();

        await enabled.FocusAsync();
        await Page.Keyboard.PressAsync("Tab");

        await Expect(Page.Locator("#account-details-allowance-cancel")).ToBeFocusedAsync();

        await enabled.ClickAsync();

        await Expect(enabled).ToHaveAttributeAsync("aria-checked", "true");
        await Expect(amount).ToHaveAccessibleNameAsync("Amount per month (EUR)");

        await amount.FillAsync("1.001");
        await save.ClickAsync();

        await Expect(Page.Locator("#account-details-allowance-error")).ToHaveRoleAsync(AriaRole.Alert);
        await Expect(amount).ToHaveValueAsync("1.001");

        await amount.FillAsync("12.34");
        await CaptureAsync("allowance-dialog.png");

        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        await save.ClickAsync();

        await Expect(Page.Locator("#account-details-allowance-dialog")).Not.ToBeVisibleAsync();
        await Expect(Page.Locator("#account-details-allowance-saved")).ToContainTextAsync("No money was posted.");

        var state = await GetJsonAsync($"/api/accounts/{IdOf(account)}/allowance");
        var effectiveMonth = state.GetProperty("nextEffectiveMonth").GetString()!;
        var month = MonthName(effectiveMonth);
        var shortMonth = MonthName(effectiveMonth, includeYear: false);

        await Expect(edit).ToHaveAccessibleNameAsync("Edit allowance");
        await Expect(Page.GetByRole(AriaRole.Tab)).ToHaveCountAsync(0);
        await Expect(Page.Locator("#account-details-history-title")).ToBeVisibleAsync();
        Assert.IsTrue(await Page.EvaluateAsync<bool>("""
            () => {
                const [balance, allowance] = [...document.querySelectorAll('.account-summary > section')]
                    .map(panel => panel.getBoundingClientRect());
                const history = document.querySelector('#account-details-history-title').closest('section').getBoundingClientRect();
                const withdrawal = document.querySelector('#account-details-record-withdrawal').getBoundingClientRect();
                const record = document.querySelector('#account-details-record-deposit').getBoundingClientRect();
                const edit = document.querySelector('#account-details-allowance-edit').getBoundingClientRect();
                const inset = parseFloat(getComputedStyle(document.querySelector('.account-summary > section')).paddingRight);
                return history.top >= allowance.bottom && history.left === balance.left && history.right === allowance.right
                    && withdrawal.right < record.left && withdrawal.top === record.top
                    && Math.abs(balance.right - record.right - inset) < 1
                    && Math.abs(allowance.right - edit.right - inset) < 1
                    && (innerWidth <= 899
                        ? allowance.top >= balance.bottom && balance.width === allowance.width
                        : balance.right < allowance.left && balance.top === allowance.top
                            && balance.height === allowance.height && record.top === edit.top);
            }
            """));

        await Expect(Page.Locator("#account-details-allowance-amount-display.amount-positive")).ToHaveTextAsync("+12.34 €");
        await Expect(Page.Locator("#account-details-allowance-scheduled")).ToContainTextAsync($"Automatically from {month}");
        await Expect(Page.Locator("#account-details-allowance-current")).ToHaveCountAsync(0);
        await Expect(Page.Locator("#account-details-balance")).ToHaveTextAsync("0 €");
        await Page.Locator("#account-details-members-toggle").ClickAsync();
        await Expect(Page.Locator("#account-details-members-dialog-title")).ToBeVisibleAsync();

        await GoToShellAsync("/accounts");

        await Expect(Page.GetByTestId("account-row-allowance")).ToHaveTextAsync($"+12.34 € from {shortMonth}");
        var overview = await GoToShellAsync("/");

        Assert.Contains($"per month from {shortMonth}", await overview!.TextAsync());
        await Expect(Page.GetByTestId("card-allowance")).ToHaveTextAsync($"+12.34 € per month from {shortMonth}");
        await Expect(Page.GetByTestId("card-allowance-execution")).ToHaveCountAsync(0);

        await GoToShellAsync($"/accounts/{IdOf(account)}");
        await ReloadShellAsync();

        await Expect(Page.Locator("#account-details-allowance-amount-display.amount-positive")).ToContainTextAsync("+12.34 €");

        await edit.ClickAsync();
        await amount.FillAsync("15.00");
        await save.ClickAsync();

        await Expect(Page.Locator("#account-details-allowance-amount-display.amount-positive")).ToContainTextAsync("+15 €");

        await edit.ClickAsync();
        await enabled.ClickAsync();

        await Expect(amount).Not.ToBeVisibleAsync();
        await Expect(Page.Locator("#account-details-allowance-effective")).Not.ToBeVisibleAsync();

        await enabled.ClickAsync();

        await Expect(amount).ToBeVisibleAsync();
        await Expect(amount).ToHaveValueAsync("15.00");
        await enabled.ClickAsync();

        await save.ClickAsync();

        await Expect(Page.Locator("#account-details-allowance-disabled")).ToHaveTextAsync("No allowance set");
        await Expect(Page.Locator("#account-details-allowance-amount-display.amount-zero")).ToHaveTextAsync("0 €");
        await Expect(Page.Locator("#account-details-allowance-current")).ToHaveCountAsync(0);
        await Expect(Page.Locator("#account-details-allowance-scheduled")).ToHaveCountAsync(0);
        await Expect(Page.Locator("#account-details-allowance-retained")).ToHaveCountAsync(0);

        await edit.ClickAsync();
        await enabled.ClickAsync();
        await Expect(amount).ToHaveValueAsync("15.00");

        await Page.Locator("#account-details-allowance-cancel").ClickAsync();

        var memberPage = await NewPageAsync();

        await SignInAsync(reader, $"/accounts/{IdOf(account)}", page: memberPage);

        await Expect(memberPage.Locator("#account-details-allowance-disabled")).ToHaveTextAsync("No allowance set");
        await Expect(memberPage.Locator("#account-details-allowance-amount-display.amount-zero")).ToHaveTextAsync("0 €");
        await Expect(memberPage.Locator("#account-details-allowance-retained")).ToHaveCountAsync(0);
        await Expect(memberPage.Locator("#account-details-allowance-edit")).ToHaveCountAsync(0);

        await CaptureAsync("allowance-member.png", memberPage);

        Assert.IsTrue(JsonElement.DeepEquals(before, await GetJsonAsync($"/api/accounts/{IdOf(account)}/transactions")));
        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));
    }

    [TestMethod]
    [TestCategory("Responsive")]
    public async Task RetirementPausesScheduledCredits()
    {
        var manager = BootstrapManager();

        await LoginAsync(manager);

        var account = await CreateAccountAsync("Retired allowance");
        var path = $"/api/accounts/{IdOf(account)}";

        await PostOpeningAsync(account, "0");
        Assert.AreEqual(200, (await WriteAsync("POST", $"{path}/transactions", new
        {
            source = "deposit",
            amount = "1",
            idempotencyKey = Guid.NewGuid().ToString()
        })).Status);
        Assert.AreEqual(200, (await WriteAsync("PUT", $"{path}/allowance", new { enabled = true, amount = "12.34" })).Status);

        var configuration = await GetJsonAsync($"{path}/allowance");
        var month = MonthName(configuration.GetProperty("scheduled").GetProperty("effectiveMonth").GetString()!);
        var reason = "Paused while this account is scheduled for deletion.";
        var reader = await CreateReaderAsync();

        await LoginAsync(manager);

        Assert.AreEqual(202, (await WriteAsync("DELETE", path, new { })).Status);

        await SignInAsync(manager, $"/accounts/{IdOf(account)}");

        await Expect(Page.Locator("#account-details-allowance-paused-reason")).ToBeVisibleAsync();
        await Expect(Page.Locator("#account-details-allowance-paused-reason")).ToHaveTextAsync(reason);
        await Expect(Page.Locator("#account-details-allowance-paused-reason")).ToHaveRoleAsync(AriaRole.Status);
        await Expect(Page.Locator("#account-details-allowance-scheduled")).ToHaveTextAsync($"Saved from {month}");
        await Expect(Page.Locator("#account-details-allowance-amount-display.amount-positive")).ToHaveTextAsync("+12.34 €");
        await Expect(Page.Locator("#account-details-allowance-edit")).ToHaveCountAsync(0);

        await Expect(Page.Locator("#account-details-credit-outstanding")).ToHaveCountAsync(0);
        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        var memberPage = await NewPageAsync();

        await SignInAsync(reader, $"/accounts/{IdOf(account)}", page: memberPage);

        await Expect(memberPage.Locator("#account-details-error")).ToContainTextAsync("This account does not exist.");
        await Expect(memberPage.Locator("#account-details-allowance-amount-display")).ToHaveCountAsync(0);
        await Expect(memberPage.Locator("#account-details-allowance-edit")).ToHaveCountAsync(0);

        Assert.IsTrue(JsonElement.DeepEquals(configuration, await GetJsonAsync($"{path}/allowance")));
        Assert.AreEqual(204, (await WriteAsync("POST", $"{path}/reactivate", new { })).Status);

        await ReloadShellAsync();

        await Expect(Page.Locator("#account-details-allowance-scheduled")).ToBeVisibleAsync();
        await Expect(Page.Locator("#account-details-allowance-scheduled")).ToContainTextAsync($"Automatically from {month}");
        await Expect(Page.Locator("#account-details-allowance-paused-reason")).ToHaveCountAsync(0);
        await Expect(Page.Locator("#account-details-allowance-edit")).ToBeEnabledAsync();
        Assert.IsTrue(JsonElement.DeepEquals(configuration, await GetJsonAsync($"{path}/allowance")));
    }

    [TestMethod]
    public async Task WriteFailuresAndStaleEditsPreserveDraft()
    {
        var manager = BootstrapManager();

        await LoginAsync(manager);

        var account = await CreateAccountAsync("Allowance retry");

        await WriteAsync("POST", $"/api/accounts/{IdOf(account)}/opening", new { amount = "0", idempotencyKey = Guid.NewGuid().ToString() });

        var path = $"/api/accounts/{IdOf(account)}/allowance";

        await SignInAsync(manager, $"/accounts/{IdOf(account)}");

        var edit = Page.Locator("#account-details-allowance-edit");
        var amount = Page.Locator("#account-details-allowance-amount");
        var save = Page.Locator("#account-details-allowance-save");

        await Expect(edit).ToBeEnabledAsync();

        await edit.ClickAsync();
        await Page.Locator("#account-details-allowance-enabled").ClickAsync();
        await amount.FillAsync("10.00");
        await WithWriteFailureAsync("allowance", async () =>
        {
            await save.ClickAsync();
            await Expect(Page.Locator("#account-details-allowance-error")).ToHaveRoleAsync(AriaRole.Alert);
            await Expect(amount).ToHaveValueAsync("10.00");
        });

        await save.ClickAsync();

        await Expect(Page.Locator("#account-details-allowance-amount-display.amount-positive")).ToContainTextAsync("+10 €");

        var original = await GetJsonAsync(path);

        await edit.ClickAsync();
        await amount.FillAsync("15.00");

        Assert.AreEqual(200, (await WriteAsync("PUT", path, new
        {
            enabled = true,
            amount = "20.00",
            expectedRevisionId = original.GetProperty("latestRevisionId").GetString()
        })).Status);

        await save.ClickAsync();

        await Expect(Page.Locator("#account-details-allowance-error")).ToContainTextAsync("Another change was saved.");
        await Expect(amount).ToHaveValueAsync("15.00");

        await Page.Locator("#account-details-allowance-cancel").ClickAsync();
        await Page.Locator("#account-details-refresh").ClickAsync();

        await Expect(Page.Locator("#account-details-allowance-amount-display.amount-positive")).ToContainTextAsync("+20 €");
        await Expect(edit).ToBeEnabledAsync();

        await edit.ClickAsync();

        await Expect(amount).ToHaveValueAsync("20.00");
    }
}
