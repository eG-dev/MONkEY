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
            await Expect(card).ToHaveAccessibleDescriptionAsync($"Balance {sample.expected} No monthly allowance");
            var tone = sample.expected[0] switch
            {
                '+' => "amount-positive",
                '-' => "amount-negative",
                _ => "amount-zero"
            };
            await Expect(card.Locator($"[data-testid='card-balance'].{tone}")).ToHaveTextAsync(sample.expected);
        }

        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));
        const string red = "rgb(101, 0, 0)";
        const string peach = "rgb(229, 191, 167)";
        const string lightPeach = "rgb(247, 235, 227)";
        const string brown = "rgb(59, 42, 34)";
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
                      const portrait = card.querySelector('.avatar');
                      const avatar = portrait.getBoundingClientRect();
                      const bounds = card.getBoundingClientRect();
                      const radius = getComputedStyle(portrait).borderRadius;
                      return avatar.width > bounds.width * .28 && avatar.width < bounds.width * .36 &&
                        Math.abs(avatar.height - avatar.width) < 1 &&
                        radius === getComputedStyle(card).borderRadius && parseFloat(radius) > 0 &&
                        avatar.left > bounds.left && avatar.top > bounds.top &&
                        Math.abs((avatar.top - bounds.top) - (bounds.bottom - avatar.bottom)) < 1;
                    })
                    """), $"Portraits should be rounded squares, centered and about a third of the card width at {width}px.");
                Assert.IsTrue(await cards.EvaluateAllAsync<bool>("""
                    cards => cards.every(card => {
                      const textLeft = element => {
                        const range = document.createRange();
                        range.selectNodeContents(element);
                        return range.getBoundingClientRect().left;
                      };
                      const left = textLeft(card.querySelector('.card-name'));
                      return [...card.querySelectorAll('.card-balance, .card-allowance')]
                        .every(element => Math.abs(textLeft(element) - left) < 1);
                    })
                    """), $"Names, balances and allowances should share a left edge at {width}px.");
                Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));
                await CaptureAsync($"overview-{width}.png");
            }

            await Page.SetViewportSizeAsync(1440, 900);
            await Expect(Page.Locator(".card-name").First).ToHaveCSSAsync("color", brown);
            await Expect(Page.Locator(".card-summary").First).ToHaveCSSAsync("background-color", "rgba(0, 0, 0, 0)");
            await ExpectColorsAsync(Page.Locator(".card .avatar").First, lightPeach, red);
            await ExpectColorsAsync(Page.Locator("#shell-navigation-overview"), lightPeach, red);
            await Page.EmulateMediaAsync(new() { ColorScheme = ColorScheme.Dark });
            await Expect(Page.Locator("html")).ToHaveAttributeAsync("data-theme", "dark");
            await Expect(Page.Locator(".card-name").First).ToHaveCSSAsync("color", peach);
            await Expect(Page.Locator(".card-summary").First).ToHaveCSSAsync("background-color", "rgba(0, 0, 0, 0)");
            await ExpectColorsAsync(Page.Locator(".card .avatar").First, brown, peach);
            await ExpectColorsAsync(Page.Locator("#shell-navigation-overview"), brown, peach);
            await CaptureAsync("overview-dark.png");
            await Page.EmulateMediaAsync(new() { ColorScheme = ColorScheme.Light });
        }

        await Page.GotoAsync("/accounts");

        await Expect(Page.Locator("#accounts-create")).ToBeEnabledAsync();
        var draftRow = Page.GetByTestId("account-row").Filter(new() { HasText = "Opening preview" });
        await Expect(draftRow.Locator(".badge-warning")).ToHaveTextAsync("Opening balance missing");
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

    private static async Task ExpectColorsAsync(ILocator element, string background, string foreground)
    {
        await Expect(element).ToHaveCSSAsync("background-color", background);
        await Expect(element).ToHaveCSSAsync("color", foreground);
    }
}
