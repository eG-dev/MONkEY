namespace PocketMonkey.E2E.Ledger;

[TestClass]
public sealed class TransactionWorkflowTests : WorkflowTest
{
    private async Task OpenTransactionFormAsync(string mode, string label)
    {
        var trigger = Page.Locator($"#account-details-record-{mode}");

        await Expect(Page.Locator("#account-details-transaction-form")).ToHaveCountAsync(0);
        await Expect(trigger).ToHaveAccessibleNameAsync(label);
        Assert.IsTrue(await trigger.EvaluateAsync<bool>("""
            element => !!(document.getElementById('account-details-refresh')
                .compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING)
            """));

        await trigger.ClickAsync();

        await Expect(Page.Locator("#account-details-transaction-dialog")).ToHaveAccessibleNameAsync($"{label} money");
        await Expect(Page.Locator("#account-details-transaction-submit")).ToHaveTextAsync(label);
        await Expect(Page.Locator("#account-details-transaction-form")).ToHaveAttributeAsync("data-mode", mode);
        await Expect(Page.Locator("#account-details-transaction-form")).ToBeVisibleAsync();
    }

    [TestMethod]
    [TestCategory("Responsive")]
    [TestCategory("Smoke")]
    public async Task RecordSignedTransactionsAndLoadMore()
    {
        var manager = BootstrapManager();
        var managerProfile = await LoginAsync(manager);
        var recordedBy = "Ledger Manager Display";

        Assert.AreEqual(204, (await WriteAsync("PUT", $"/api/users/{IdOf(managerProfile)}", new
        {
            displayName = recordedBy,
            role = "Manager",
            isActive = true
        })).Status);

        await LoginAsync(manager);

        var account = await CreateAccountAsync("Manual ledger");
        var minimum = await CreateAccountAsync("Minimum ledger");

        await PostOpeningAsync(minimum, "-92233720368547758.08");

        var reader = await CreateReaderAsync();

        await LoginAsync(manager);

        var errors = new List<string>();

        Page.PageError += (_, error) => errors.Add(error);
        await SignInAsync(manager, $"/accounts/{IdOf(account)}");

        var balance = Page.Locator("#account-details-balance");
        var amount = Page.Locator("#account-details-transaction-amount");
        var submit = Page.Locator("#account-details-transaction-submit");
        var preview = Page.Locator("#account-details-transaction-new-balance");
        var current = Page.Locator("#account-details-transaction-current-balance");
        var error = Page.Locator("#account-details-transaction-error");
        var entries = Page.GetByTestId("ledger-entry");

        await Expect(Page.Locator("#account-details-opening-amount")).ToHaveAccessibleNameAsync($"Opening amount ({Currency})");

        await Page.Locator("#account-details-opening-amount").FillAsync("-0.01");
        await Page.Locator("#account-details-opening-submit").ClickAsync();
        await Page.Locator("#account-details-opening-confirm-submit").ClickAsync();

        await Expect(balance).ToHaveTextAsync("-0.01 €");

        await OpenTransactionFormAsync("deposit", "Deposit");
        await amount.FillAsync("0.01");
        await Expect(preview).ToHaveTextAsync("0 €");
        await Page.Locator("#account-details-transaction-dialog-close").ClickAsync();

        await OpenTransactionFormAsync("withdrawal", "Withdraw");
        await CaptureAsync("transaction-dialog.png");

        await Expect(amount).ToHaveAccessibleNameAsync($"Amount ({Currency})");
        await Expect(amount).ToHaveValueAsync("");
        await Expect(current).ToHaveTextAsync("-0.01 €");
        await Expect(preview).ToHaveTextAsync("—");

        foreach (var value in new[] { "0", "-1", "1.001" })
        {
            await amount.FillAsync(value);
            await Expect(preview).ToHaveTextAsync("—");
            await submit.ClickAsync();

            await Expect(error).ToHaveRoleAsync(AriaRole.Alert);
        }

        var comment = "<img src=x onerror=\"window.monkeyXss=true\">";

        await amount.FillAsync("0.02");
        await Expect(preview).ToHaveTextAsync("-0.03 €");

        await Expect(Page.Locator("#account-details-transaction-comment")).ToHaveAccessibleNameAsync("Comment (optional)");

        await Page.Locator("#account-details-transaction-comment").FillAsync(comment);
        await submit.ClickAsync();

        await Expect(balance).ToHaveTextAsync("-0.03 €");
        await Expect(Page.Locator("#account-details-transaction-dialog")).Not.ToBeVisibleAsync();
        await Expect(entries.First.Locator(".history-note")).ToHaveTextAsync(comment);
        await Expect(entries.First.Locator(".history-amount")).ToHaveCSSAsync("font-size", "16px");
        Assert.IsTrue(await entries.First.EvaluateAsync<bool>("""
            (row, mobile) => {
                const right = row.getBoundingClientRect().right - parseFloat(getComputedStyle(row).paddingRight);
                const amount = row.querySelector('.history-amount').getBoundingClientRect();
                const meta = row.querySelector('.history-meta').getBoundingClientRect();
                const note = row.querySelector('.history-note').getBoundingClientRect();
                if (Math.abs(amount.right - right) >= 1 || note.top < meta.bottom) {
                    return false;
                }

                if (!mobile) {
                    return amount.left >= meta.right;
                }

                const type = row.querySelector('strong').getBoundingClientRect();
                const actor = row.querySelector('.history-actor');
                return amount.left >= type.right && amount.top < type.bottom
                    && meta.top >= Math.max(type.bottom, amount.bottom) && Math.abs(meta.right - right) < 1
                    && actor.clientHeight <= Math.ceil(parseFloat(getComputedStyle(actor).lineHeight));
            }
            """, IsMobile));
        await Expect(entries.First).ToContainTextAsync("-0.02 €");
        await Expect(entries.First).ToContainTextAsync(recordedBy);
        await Expect(entries.First.Locator(".history-meta")).ToContainTextAsync(recordedBy);
        Assert.IsFalse(await Page.EvaluateAsync<bool>("() => 'monkeyXss' in window"));

        await OpenTransactionFormAsync("deposit", "Deposit");

        await Expect(amount).ToHaveValueAsync("0.01");
        await Expect(current).ToHaveTextAsync("-0.03 €");
        await Expect(preview).ToHaveTextAsync("-0.02 €");
        await submit.ClickAsync();

        await Expect(Page.Locator("#account-details-saved")).ToContainTextAsync("Deposit recorded");
        await Expect(balance).ToHaveTextAsync("-0.02 €");
        await Expect(entries).ToHaveCountAsync(3);
        await Expect(entries.First.Locator(".history-note")).ToHaveCountAsync(0);
        await CaptureAsync("booking-rows.png");

        for (var index = 0; index < 22; index++)
        {
            var response = await WriteAsync("POST", $"/api/accounts/{IdOf(account)}/transactions", new
            {
                amount = "0.01",
                source = "deposit",
                idempotencyKey = Guid.NewGuid().ToString(),
                comment = $"Page marker {index}"
            });

            Assert.AreEqual(200, response.Status);
        }

        await ReloadShellAsync();

        await Expect(entries).ToHaveCountAsync(10);
        await Expect(entries.First).ToContainTextAsync("Page marker 21");
        var more = Page.GetByRole(AriaRole.Button, new() { Name = "Load more…" });

        await more.ClickAsync();
        await Expect(entries).ToHaveCountAsync(20);

        Assert.AreEqual(200, (await WriteAsync("POST", $"/api/accounts/{IdOf(account)}/transactions", new
        {
            amount = "0.01",
            source = "deposit",
            idempotencyKey = Guid.NewGuid().ToString(),
            comment = "New while browsing"
        })).Status);

        await more.ClickAsync();
        await Expect(entries).ToHaveCountAsync(25);
        await Expect(more).ToBeHiddenAsync();
        await Expect(entries.Filter(new() { HasText = comment })).ToHaveCountAsync(1);
        await Expect(entries.Filter(new() { HasText = "New while browsing" })).ToHaveCountAsync(0);
        await Expect(entries.First).ToContainTextAsync("Page marker 21");
        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        await CaptureAsync("transaction-history.png");

        await GoToShellAsync($"/accounts/{IdOf(minimum)}");

        await Expect(balance).ToHaveTextAsync("-92,233,720,368,547,758.08 €");
        await Expect(entries.First).ToContainTextAsync("-92,233,720,368,547,758.08 €");
        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        await CaptureAsync("minimum-balance.png");

        await OpenTransactionFormAsync("withdrawal", "Withdraw");
        await amount.FillAsync("0.01");
        await Expect(preview).ToHaveTextAsync("—");
        await submit.ClickAsync();
        await Expect(error).ToContainTextAsync("exceed the supported balance range");
        await Expect(amount).ToHaveValueAsync("0.01");

        var memberPage = await NewPageAsync();

        memberPage.PageError += (_, error) => errors.Add(error);
        await SignInAsync(reader, $"/accounts/{IdOf(account)}", page: memberPage);

        await Expect(memberPage.GetByTestId("ledger-entry")).ToHaveCountAsync(10);
        await Expect(memberPage.GetByRole(AriaRole.Radio)).ToHaveCountAsync(0);
        await Expect(memberPage.Locator("#account-details-record-withdrawal, #account-details-record-deposit")).ToHaveCountAsync(0);

        await memberPage.GetByRole(AriaRole.Button, new() { Name = "Load more…" }).ClickAsync();
        await Expect(memberPage.GetByTestId("ledger-entry")).ToHaveCountAsync(20);
        await Expect(memberPage.GetByTestId("ledger-entry").First).ToContainTextAsync("New while browsing");

        Assert.IsEmpty(errors);
    }

    [TestMethod]
    [TestCategory("Smoke")]
    public async Task RetentionInvalidatesHistoryCursors()
    {
        var manager = BootstrapManager();

        await LoginAsync(manager);

        var account = await CreateAccountAsync("Retention history");
        var reader = await CreateReaderAsync();

        await LoginAsync(manager);

        await PostOpeningAsync(account, "-0.01");

        var path = $"/api/accounts/{IdOf(account)}/transactions";
        var expired = new { amount = "0.01", source = "deposit", idempotencyKey = Guid.NewGuid().ToString(), comment = "Expired detail" };

        for (var index = 0; index < 25; index++)
        {
            Assert.AreEqual(200, (await WriteAsync("POST", path, index == 0 ? expired : expired with { idempotencyKey = Guid.NewGuid().ToString() })).Status);
        }

        var before = await GetJsonAsync($"{path}?pageSize=20");

        await SignInAsync(manager, $"/accounts/{IdOf(account)}");
        await Expect(Page.GetByTestId("ledger-entry")).ToHaveCountAsync(10);

        await Page.GotoAsync("about:blank");
        Docker("stop", Container);

        Assert.AreEqual("retention_fixture_ready", Probe("retention-fixture", "/data/monkey.db", IdOf(account)));

        await StartAsync();
        await EventuallyAsync(async () => (await GetJsonAsync(path)).GetProperty("entries").GetArrayLength(), 1);

        var conflicts = await Request.GetAsync($"{path}?cursor={Uri.EscapeDataString(before.GetProperty("nextCursor").GetString()!)}");

        Assert.AreEqual(409, conflicts.Status);
        Assert.AreEqual("history_retention_changed", (await ReadJsonAsync(conflicts)).GetProperty("code").GetString());
        Assert.AreEqual("transaction_history_expired", (await ReadJsonAsync(await WriteAsync("POST", path, expired))).GetProperty("code").GetString());
        var expiredOpening = await WriteAsync("POST", $"/api/accounts/{IdOf(account)}/opening", expired);

        Assert.AreEqual(409, expiredOpening.Status);
        Assert.AreEqual("transaction_history_expired", (await ReadJsonAsync(expiredOpening)).GetProperty("code").GetString());
        Assert.AreEqual("0.24", (await GetJsonAsync($"/api/accounts/{IdOf(account)}")).GetProperty("balance").GetString());

        await GoToShellAsync($"/accounts/{IdOf(account)}");
        await Expect(Page.GetByTestId("ledger-entry")).ToHaveCountAsync(1);
        await Expect(Page.GetByTestId("ledger-entry")).ToContainTextAsync("Opening");
        await Expect(Page.GetByRole(AriaRole.Button, new() { Name = "Load more…" })).ToBeHiddenAsync();

        var retained = await GetJsonAsync(path);

        await LoginAsync(reader);

        Assert.IsTrue(JsonElement.DeepEquals(retained, await GetJsonAsync(path)));
        Assert.AreEqual(403, (await WriteAsync("POST", path, expired with { idempotencyKey = Guid.NewGuid().ToString() })).Status);
    }
}
