namespace PocketMonkey.E2E.Ledger;

[TestClass]
public sealed class AmountDisplayTests : WorkflowTest
{
    [TestMethod]
    [TestCategory("Responsive")]
    public async Task DisplayWholeFractionalAndLargeAmounts()
    {
        var manager = BootstrapManager();
        var cases = new[]
        {
            new { name = "Zero balance", value = "0.00", expected = "0 €" },
            new { name = "Whole positive", value = "10.00", expected = "+10 €" },
            new { name = "Whole negative", value = "-10.00", expected = "-10 €" },
            new { name = "Fraction tenths", value = "10.10", expected = "+10.10 €" },
            new { name = "Fraction penny", value = "10.01", expected = "+10.01 €" },
            new { name = "Subunit positive", value = "0.01", expected = "+0.01 €" },
            new { name = "Subunit negative", value = "-0.01", expected = "-0.01 €" },
            new { name = "Whole maximum", value = "92233720368547758.00", expected = "+92,233,720,368,547,758 €" }
        };
        var errors = new List<string>();

        Page.PageError += (_, error) => errors.Add(error);
        await LoginAsync(manager);

        foreach (var sample in cases)
        {
            var account = await CreateAccountAsync(sample.name);
            var posted = await WriteAsync("POST", $"/api/accounts/{IdOf(account)}/opening", new
            {
                amount = sample.value,
                idempotencyKey = Guid.NewGuid().ToString()
            });

            Assert.AreEqual(200, posted.Status);
        }

        var draft = await CreateAccountAsync("Opening preview");

        await SignInAsync(manager);

        var response = await Page.ReloadAsync();
        var initial = await Page.EvaluateAsync<JsonElement>("""
            (source) => {
              const document = new DOMParser().parseFromString(source, 'text/html');

              return [...document.querySelectorAll('[data-testid="account-card"]')].map((card) => ({
                name: card.getAttribute('aria-label'),
                amount: card.querySelector('[data-testid="card-balance"]')?.textContent?.replace(/\s+/g, ' ').trim(),
              }));
            }
            """, await response!.TextAsync());

        foreach (var sample in cases)
        {
            var card = Page.GetByTestId("account-card").Filter(new() { Has = Page.GetByText(sample.name, new() { Exact = true }) });

            Assert.IsTrue(initial.EnumerateArray().Any(card =>
                card.GetProperty("name").GetString() == $"Open {sample.name}" &&
                card.GetProperty("amount").GetString() == sample.expected));
            await Expect(card).ToHaveAccessibleDescriptionAsync($"Balance {sample.expected}");
            var tone = sample.expected[0] switch
            {
                '+' => "amount-positive",
                '-' => "amount-negative",
                _ => "amount-zero"
            };
            await Expect(card.Locator($"[data-testid='card-balance'].{tone}")).ToHaveTextAsync(sample.expected);
        }

        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));
        if (!IsMobile)
        {
            foreach (var (width, columns) in new[] { (1920, 3), (1024, 2), (390, 1) })
            {
                await Page.SetViewportSizeAsync(width, 900);
                var cards = Page.GetByTestId("account-card");
                var firstRow = await cards.EvaluateAllAsync<int>("cards => cards.filter(c => c.offsetTop === cards[0].offsetTop).length");
                Assert.AreEqual(columns, firstRow);
                Assert.IsTrue(await cards.EvaluateAllAsync<bool>("""
                    cards => cards.every(card => {
                      const avatar = card.querySelector('.avatar').getBoundingClientRect();
                      const bounds = card.getBoundingClientRect();
                      return avatar.width >= 80 && avatar.width <= 96 && avatar.width === avatar.height &&
                        avatar.left > bounds.left && avatar.top > bounds.top &&
                        Math.abs((avatar.top - bounds.top) - (bounds.bottom - avatar.bottom)) < 1;
                    })
                    """), $"Avatars should be inset and vertically centered at {width}px.");
                Assert.IsTrue(await cards.EvaluateAllAsync<bool>("""
                    cards => cards.every(card => {
                      const left = card.querySelector('.card-name').getBoundingClientRect().left;
                      return [...card.querySelectorAll('.card-balance, .card-allowance > span')].every(element => {
                        const range = document.createRange();
                        range.selectNodeContents(element);
                        return Math.abs(range.getBoundingClientRect().left - left) < 1;
                      });
                    })
                    """), $"Names, balances and allowances should share a left edge at {width}px.");
                Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));
                await CaptureAsync($"overview-{width}.png");
            }

            await Page.SetViewportSizeAsync(1440, 900);
        }

        await Page.GotoAsync("/accounts");

        await Expect(Page.Locator("#accounts-create")).ToBeEnabledAsync();
        await CaptureAsync("accounts-amounts.png");
        var largest = cases[^1];
        var row = Page.GetByTestId("account-row").Filter(new() { HasText = largest.name });

        await Expect(row.GetByText(largest.expected, new() { Exact = true })).ToBeVisibleAsync();
        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        await Page.GotoAsync($"/accounts/{IdOf(draft)}");

        foreach (var (value, expected) in new[] { ("10.00", "+10 €"), ("10.10", "+10.10 €") })
        {
            await Page.Locator("#account-details-opening-amount").FillAsync(value);
            await Page.Locator("#account-details-opening-submit").ClickAsync();

            await Expect(Page.Locator("#account-details-opening-confirm-summary .amount-positive")).ToHaveTextAsync(expected);
            await Page.Locator("#account-details-opening-confirm-cancel").ClickAsync();

            await Expect(Page.Locator("#account-details-opening-confirm-summary")).ToBeHiddenAsync();
            await Expect(Page.Locator("#account-details-opening-amount")).ToHaveValueAsync(value);
        }

        Assert.IsNull((await GetJsonAsync($"/api/accounts/{IdOf(draft)}")).GetProperty("balance").GetString());
        Assert.IsEmpty(errors);
    }
}
