using System.Globalization;

namespace PocketMonkey.E2E.Ledger;

[TestClass]
public sealed class OpeningWorkflowTests : WorkflowTest
{
    [TestMethod]
    [TestCategory("Responsive")]
    public async Task RequireOpeningBalance()
    {
        var manager = BootstrapManager();

        await LoginAsync(manager);
        var account = await CreateAccountAsync("Uninitialized pocket");
        var reader = await CreateReaderAsync();
        var errors = new List<string>();

        Page.PageError += (_, error) => errors.Add(error);

        await SignInAsync(manager, $"/accounts/{IdOf(account)}");

        await Expect(Page.Locator("#account-details-opening-form")).ToBeVisibleAsync();
        await Expect(Page.Locator("#account-details-allowance-title")).ToHaveCountAsync(0);
        await Expect(Page.Locator("#account-details-history-title")).ToHaveCountAsync(0);
        await Expect(Page.Locator("#account-details-record-withdrawal, #account-details-record-deposit")).ToHaveCountAsync(0);

        await GoToShellAsync("/");

        var accountCard = Page.GetByTestId("account-card");
        await Expect(accountCard).ToContainTextAsync("Uninitialized pocket");
        await Expect(accountCard.GetByTestId("account-card-status")).ToHaveTextAsync("Opening balance missing");
        await Expect(accountCard.Locator(".card-summary")).ToHaveTextAsync("Opening balance missing");
        await Expect(accountCard.Locator(".badge")).ToHaveCountAsync(0);
        await Expect(accountCard).ToHaveAccessibleDescriptionAsync("Opening balance missing");
        await Expect(accountCard.GetByTestId("card-balance-label")).ToHaveCountAsync(0);
        await Expect(accountCard.GetByTestId("card-balance")).ToHaveCountAsync(0);
        await Expect(accountCard.GetByTestId("card-allowance")).ToHaveCountAsync(0);

        var memberPage = await NewPageAsync();

        memberPage.PageError += (_, error) => errors.Add(error);
        await SignInAsync(reader, $"/accounts/{IdOf(account)}", page: memberPage);

        await Expect(memberPage.Locator("#account-details-no-opening")).ToBeVisibleAsync();
        await Expect(memberPage.Locator("#account-details-opening-form")).ToHaveCountAsync(0);
        await Expect(memberPage.Locator("#account-details-allowance-title")).ToHaveCountAsync(0);
        await Expect(memberPage.Locator("#account-details-history-title")).ToHaveCountAsync(0);
        await Expect(memberPage.Locator("#account-details-record-withdrawal, #account-details-record-deposit")).ToHaveCountAsync(0);
        Assert.IsTrue(await memberPage.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        Assert.IsEmpty(errors);
    }

    [TestMethod]
    [TestCategory("Responsive")]
    public async Task PostOpeningAndVerifyMemberHistory()
    {
        var manager = BootstrapManager();

        await LoginAsync(manager);

        var account = await CreateAccountAsync("Pocket ledger");
        var maximum = await CreateAccountAsync("Maximum ledger");

        Assert.AreEqual(Currency, account.GetProperty("currency").GetString());
        Assert.AreEqual(Currency, maximum.GetProperty("currency").GetString());
        await PostOpeningAsync(maximum, "92233720368547758.07");

        var reader = await CreateReaderAsync();
        var errors = new List<string>();

        Page.PageError += (_, error) => errors.Add(error);

        await SignInAsync(manager, $"/accounts/{IdOf(account)}");

        var balance = Page.Locator("#account-details-balance");
        var amount = Page.Locator("#account-details-opening-amount");
        var submit = Page.Locator("#account-details-opening-submit");

        await Expect(balance).ToHaveTextAsync("Not initialized");
        await Expect(amount).ToHaveAccessibleNameAsync($"Opening amount ({Currency})");
        await Expect(submit).ToHaveTextAsync("Post opening balance");

        await amount.FillAsync("12.341");
        await submit.ClickAsync();

        await Expect(Page.Locator("#account-details-opening-error")).ToHaveRoleAsync(AriaRole.Alert);
        await Expect(Page.Locator("#account-details-opening-confirm-dialog")).Not.ToBeVisibleAsync();

        var comment = "<script>private opening comment</script>";

        await Expect(Page.Locator("#account-details-opening-comment")).ToHaveAccessibleNameAsync("Comment (optional)");

        await Page.Locator("#account-details-opening-comment").FillAsync(comment);
        await amount.FillAsync("12.34");
        await amount.PressAsync("Enter");

        await Expect(Page.Locator("#account-details-opening-confirm-summary")).ToContainTextAsync("+12.34 €");
        await Expect(Page.Locator("#account-details-opening-confirm-submit")).ToHaveTextAsync("Post opening balance");

        await Page.Locator("#account-details-opening-confirm-submit").ClickAsync();

        await Expect(Page.Locator("#account-details-saved")).ToContainTextAsync("Opening balance posted");
        await Expect(balance).ToHaveTextAsync("+12.34 €");
        await Expect(submit).ToHaveCountAsync(0);
        await Expect(Page.Locator("#account-details-allowance-title")).ToBeVisibleAsync();
        await Expect(Page.Locator("#account-details-record-withdrawal")).ToBeVisibleAsync();
        await Expect(Page.Locator("#account-details-record-deposit")).ToBeVisibleAsync();
        await Expect(Page.GetByTestId("ledger-entry").First).ToContainTextAsync(comment);

        await ReloadShellAsync();

        await Expect(balance).ToHaveTextAsync("+12.34 €");
        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        await CaptureAsync("opening-entry.png");

        await Expect(Page.GetByTestId("ledger-entry").First).ToContainTextAsync(comment);

        var persisted = await GetJsonAsync($"/api/accounts/{IdOf(account)}");

        Assert.AreEqual("12.34", persisted.GetProperty("balance").GetString());
        Assert.AreEqual(Currency, persisted.GetProperty("currency").GetString());
        Assert.AreEqual(Currency, persisted.GetProperty("openingEntry").GetProperty("currency").GetString());

        var recordedAt = persisted.GetProperty("openingEntry").GetProperty("occurredAtUtc").GetDateTimeOffset();
        var history = await GetJsonAsync($"/api/accounts/{IdOf(account)}/transactions");
        Assert.AreEqual("Europe/Berlin", history.GetProperty("timezone").GetString());
        var local = TimeZoneInfo.ConvertTime(recordedAt, TimeZoneInfo.FindSystemTimeZoneById("Europe/Berlin"));
        var timestamp = local.ToString("MMM d, yyyy, h:mm tt", CultureInfo.GetCultureInfo("en-US"));
        var historyRow = Page.GetByTestId("ledger-entry").First;

        await Expect(historyRow.Locator("time")).ToHaveTextAsync(timestamp);

        await GoToShellAsync($"/accounts/{IdOf(maximum)}");

        await Expect(balance).ToHaveTextAsync("+92,233,720,368,547,758.07 €");
        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        await CaptureAsync("maximum-balance.png");

        var memberPage = await NewPageAsync();

        memberPage.PageError += (_, error) => errors.Add(error);
        await SignInAsync(reader, $"/accounts/{IdOf(account)}", page: memberPage);

        await Expect(memberPage.Locator("#account-details-balance")).ToHaveTextAsync("+12.34 €");
        await Expect(memberPage.Locator("#account-details-opening-submit")).ToHaveCountAsync(0);
        await Expect(memberPage.Locator("#account-details-allowance-title")).ToBeVisibleAsync();
        await Expect(memberPage.GetByTestId("ledger-entry").First).ToBeVisibleAsync();
        await Expect(memberPage.Locator("#account-details-record-withdrawal, #account-details-record-deposit")).ToHaveCountAsync(0);

        Assert.IsEmpty(errors);
    }
}
