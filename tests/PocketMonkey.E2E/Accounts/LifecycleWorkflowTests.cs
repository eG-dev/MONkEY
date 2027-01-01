using System.Text.RegularExpressions;

namespace PocketMonkey.E2E.Accounts;

[TestClass]
public sealed class LifecycleWorkflowTests : WorkflowTest
{
    [TestMethod]
    public async Task ConfirmImmediateDeletionAndRetry()
    {
        var manager = BootstrapManager();

        await LoginAsync(manager);

        var account = await CreateAccountAsync("Immediate deletion");
        var path = $"/api/accounts/{IdOf(account)}";

        await PostOpeningAsync(account, "0");

        await SignInAsync(manager, $"/accounts/{IdOf(account)}");

        var actions = Page.Locator("#account-details-actions");
        var remove = Page.Locator("#account-details-delete");
        var confirm = Page.Locator("#account-details-lifecycle-confirm");

        await Expect(actions).ToHaveAccessibleNameAsync("More account actions");
        await Expect(remove).ToBeHiddenAsync();
        await actions.ClickAsync();
        await Expect(remove).ToBeVisibleAsync();
        await Page.Keyboard.PressAsync("Escape");
        await Expect(remove).ToBeHiddenAsync();
        await actions.ClickAsync();
        await CaptureAsync("account-actions.png");
        var trigger = (await actions.BoundingBoxAsync())!;
        var menu = (await Page.Locator("#account-details-actions-menu").BoundingBoxAsync())!;
        Assert.IsTrue(menu.Y >= trigger.Y + trigger.Height);
        Assert.AreEqual(trigger.X + trigger.Width, menu.X + menu.Width, 1f);
        await Expect(remove).ToHaveAccessibleNameAsync("Delete account");
        await remove.ClickAsync();

        await Expect(Page.Locator("#account-details-lifecycle-dialog")).ToHaveAccessibleNameAsync("Delete account");
        await Expect(Page.Locator("#account-details-lifecycle-form")).ToContainTextAsync("Accounts without deposits, withdrawals, or credited allowances");
        await Page.Locator("#account-details-lifecycle-cancel").ClickAsync();

        await Expect(actions).ToBeFocusedAsync();
        await Expect(remove).ToBeHiddenAsync();
        Assert.AreEqual(200, (await Request.GetAsync(path)).Status);

        await actions.ClickAsync();
        await remove.ClickAsync();
        await WithWriteFailureAsync("delete", async () =>
        {
            await confirm.ClickAsync();
            await Expect(Page.Locator("#account-details-lifecycle-error")).ToHaveRoleAsync(AriaRole.Alert);
            Assert.AreEqual(200, (await Request.GetAsync(path)).Status);
        });

        await confirm.ClickAsync();

        await Expect(Page).ToHaveURLAsync(new Regex("/accounts$"));
        await Expect(Page.GetByTestId("account-row")).ToHaveCountAsync(0);
        await Expect(Page.GetByTestId("archived-account-row")).ToHaveCountAsync(0);
        Assert.AreEqual(404, (await Request.GetAsync(path)).Status);
    }

    [TestMethod]
    [TestCategory("Responsive")]
    public async Task RetireAndReactivateWithMemberAccess()
    {
        var manager = BootstrapManager();

        await LoginAsync(manager);

        var account = await CreateAccountAsync("Retained history");
        var path = $"/api/accounts/{IdOf(account)}";

        await PostOpeningAsync(account, "10");
        Assert.AreEqual(200, (await WriteAsync("POST", $"{path}/transactions", new
        {
            source = "deposit",
            amount = "1",
            idempotencyKey = Guid.NewGuid().ToString()
        })).Status);
        Assert.AreEqual(200, (await WriteAsync("PUT", $"{path}/allowance", new { enabled = true, amount = "5" })).Status);

        var configuration = await GetJsonAsync($"{path}/allowance");
        var reader = await CreateReaderAsync();

        await LoginAsync(manager);
        await SignInAsync(manager, $"/accounts/{IdOf(account)}");
        await Page.Locator("#account-details-actions").ClickAsync();
        await Page.Locator("#account-details-delete").ClickAsync();
        await Page.Locator("#account-details-lifecycle-confirm").ClickAsync();

        await Expect(Page).ToHaveURLAsync(new Regex("/accounts$"));
        await Expect(Page.GetByTestId("account-row")).ToHaveCountAsync(0);
        await Expect(Page.GetByTestId("archived-account-row")).ToHaveCountAsync(1);
        var title = Page.Locator("#accounts-archived-title");
        await Expect(title).ToHaveCSSAsync("font-size", "18px");
        Assert.IsTrue(await title.EvaluateAsync<bool>("""
            heading => document.querySelector('#accounts-archived-table').getBoundingClientRect().top
                - heading.getBoundingClientRect().bottom >= 12
            """), "Leave space between the section heading and the archived accounts table.");

        await Page.GetByTestId("archived-account-link").ClickAsync();

        await Expect(Page.Locator("#account-details-retired")).ToHaveRoleAsync(AriaRole.Status);
        await Expect(Page.Locator("#account-details-retired")).ToContainTextAsync("Scheduled for deletion on");
        await Expect(Page.Locator("#account-details-reactivate")).ToHaveAccessibleNameAsync("Reactivate");
        await Expect(Page.Locator("#account-details-actions")).ToHaveCountAsync(0);
        await Expect(Page.Locator("#account-details-rename")).ToHaveCountAsync(0);
        await Expect(Page.Locator("#account-details-image-edit")).ToHaveCountAsync(0);
        await Expect(Page.Locator("#account-details-record-withdrawal, #account-details-record-deposit")).ToHaveCountAsync(0);
        await Expect(Page.Locator("#account-details-allowance-edit")).ToHaveCountAsync(0);
        await Expect(Page.Locator("#account-details-allowance-paused-reason")).ToBeVisibleAsync();
        await Expect(Page.Locator("#account-details-balance")).ToHaveTextAsync("+11 €");
        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        await CaptureAsync("retired-account.png");

        var memberPage = await NewPageAsync();

        await SignInAsync(reader, $"/accounts/{IdOf(account)}", page: memberPage);

        await Expect(memberPage.Locator("#account-details-error")).ToContainTextAsync("This account does not exist.");
        await Expect(memberPage.Locator("#account-details-delete")).ToHaveCountAsync(0);
        await Expect(memberPage.Locator("#account-details-reactivate")).ToHaveCountAsync(0);
        await Expect(memberPage.Locator("#account-details-balance")).ToHaveCountAsync(0);
        await Expect(memberPage.GetByTestId("ledger-entry")).ToHaveCountAsync(0);

        await GoToShellAsync("/accounts", memberPage);

        await Expect(memberPage.Locator("#accounts-managers-only")).ToBeVisibleAsync();
        await Expect(memberPage.GetByTestId("archived-account-row")).ToHaveCountAsync(0);

        await Page.Locator("#account-details-reactivate").ClickAsync();

        await Expect(Page.Locator("#account-details-lifecycle-dialog")).ToHaveAccessibleNameAsync("Reactivate");
        await Expect(Page.Locator("#account-details-missed-credit")).ToHaveCountAsync(0);

        await Page.Locator("#account-details-lifecycle-confirm").ClickAsync();

        await Expect(Page.Locator("#account-details-retired")).ToHaveCountAsync(0);
        await Expect(Page.Locator("#account-details-actions")).ToBeEnabledAsync();
        await Expect(Page.Locator("#account-details-record-withdrawal")).ToBeEnabledAsync();
        await Expect(Page.Locator("#account-details-record-deposit")).ToBeEnabledAsync();
        await Expect(Page.Locator("#account-details-allowance-scheduled")).ToBeVisibleAsync();
        Assert.IsTrue(JsonElement.DeepEquals(configuration, await GetJsonAsync($"{path}/allowance")));

        await GoToShellAsync("/accounts");

        await Expect(Page.GetByTestId("account-row")).ToHaveCountAsync(1);
        await Expect(Page.GetByTestId("archived-account-row")).ToHaveCountAsync(0);
    }
}
