namespace PocketMonkey.E2E.Ledger;

[TestClass]
public sealed class CurrencyTests : BrowserTest
{
    protected override string Currency => "USD";

    [TestMethod]
    public async Task DollarAmountsMatchAcrossApiInitialRenderAndInteractiveHistory()
    {
        var manager = BootstrapManager();
        await LoginAsync(manager);
        await SignInAsync(manager);

        foreach (var (amount, expected) in new[]
        {
            ("12.34", "+12.34 $"), ("0.00", "0 $"), ("10.00", "+10 $"),
            ("10.10", "+10.10 $"), ("0.01", "+0.01 $")
        })
        {
            var created = await WriteAsync("POST", "/api/accounts", new { name = $"USD {amount}" });
            Assert.AreEqual(201, created.Status);
            var account = (await created.JsonAsync())!.Value;
            Assert.AreEqual(Currency, account.GetProperty("currency").GetString());
            var path = $"/accounts/{account.GetProperty("id")}";

            if (amount == "12.34")
            {
                await Page.GotoAsync(path);
                await Expect(Page.Locator("#account-details-opening-amount")).ToHaveAccessibleNameAsync("Opening amount (USD)");
            }

            var opening = await WriteAsync("POST", $"/api{path}/opening", new { amount, idempotencyKey = Guid.NewGuid() });
            Assert.AreEqual(200, opening.Status);
            var entry = (await opening.JsonAsync())!.Value;
            Assert.AreEqual(amount, entry.GetProperty("amount").GetString());
            Assert.AreEqual(Currency, entry.GetProperty("currency").GetString());

            var response = await Page.GotoAsync(path);
            var initial = await Page.EvaluateAsync<string>("""
                html => new DOMParser().parseFromString(html, 'text/html')
                    .getElementById('account-details-balance')?.textContent.replace(/\s+/g, ' ').trim()
                """, await response!.TextAsync());

            Assert.AreEqual(expected, initial);
            await Expect(Page.Locator("#account-details-balance")).ToHaveTextAsync(expected);
            await Page.Locator("#account-details-tab-bookings").ClickAsync();
            await Expect(Page.GetByTestId("ledger-entry").First).ToContainTextAsync(expected);
        }
    }
}
