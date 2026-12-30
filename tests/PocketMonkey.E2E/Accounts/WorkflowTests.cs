using System.Text.RegularExpressions;

namespace PocketMonkey.E2E.Accounts;

[TestClass]
public sealed class WorkflowTests : WorkflowTest
{
    [TestMethod]
    [TestCategory("Responsive")]
    public async Task CreateFirstAccountFromOverview()
    {
        var manager = BootstrapManager();
        var errors = new List<string>();

        Page.PageError += (_, error) => errors.Add(error);

        await LoginAsync(manager);
        var member = await CreateMemberAsync();
        await LoginAsync(manager);
        await SignInAsync(manager);

        var create = Page.Locator("#overview-create-first");
        var dialog = Page.Locator("#overview-create-dialog");
        var name = Page.Locator("#overview-create-name");

        await Expect(create).ToHaveTextAsync("Create the first account");
        await Expect(create).ToBeEnabledAsync();
        await create.FocusAsync();
        await create.PressAsync("Enter");

        await Expect(dialog).ToHaveAccessibleNameAsync("Create account");
        await Expect(name).ToHaveAccessibleNameAsync("Account name");
        await Expect(name).ToBeFocusedAsync();
        await Page.Locator("#overview-create-cancel").ClickAsync();
        await Expect(create).ToBeFocusedAsync();

        await create.ClickAsync();
        await name.FillAsync("   ");
        await Page.Locator("#overview-create-submit").ClickAsync();
        await Expect(Page.Locator("#overview-create-error")).ToHaveRoleAsync(AriaRole.Alert);

        await name.FillAsync("Already taken");
        var existing = await WriteAsync("POST", "/api/accounts", new { name = "Already taken" });
        Assert.AreEqual(201, existing.Status);
        await Page.Locator("#overview-create-submit").ClickAsync();

        await Expect(Page.Locator("#overview-create-error")).ToHaveTextAsync("An account with this name already exists.");
        await Expect(name).ToHaveValueAsync("Already taken");

        await name.FillAsync("  First account  ");
        await Page.Locator("#overview-create-submit").ClickAsync();

        await Expect(Page).ToHaveURLAsync(new Regex("/accounts/[\\w-]+$"));
        await Expect(Page.Locator("#account-details-title")).ToHaveTextAsync("First account");
        await ReloadShellAsync();
        await Expect(Page.Locator("#account-details-title")).ToHaveTextAsync("First account");
        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        var memberPage = await NewPageAsync();

        memberPage.PageError += (_, error) => errors.Add(error);
        await SignInAsync(member, page: memberPage);
        await Expect(memberPage.Locator("#overview-empty")).ToBeVisibleAsync();
        await Expect(memberPage.Locator("#overview-create-first")).ToHaveCountAsync(0);
        await Expect(memberPage.Locator("#overview-create-dialog")).ToHaveCountAsync(0);

        Assert.IsEmpty(errors);
    }

    [TestMethod]
    [TestCategory("Responsive")]
    public async Task ManageAccountAndVerifyReadOnlyAccess()
    {
        var manager = BootstrapManager();
        var errors = new List<string>();

        Page.PageError += (_, error) => errors.Add(error);

        await LoginAsync(manager);

        var member = await CreateMemberAsync();

        await Page.GotoAsync("/accounts");

        await Expect(Page.Locator("#login-submit")).ToBeEnabledAsync();
        await Expect(Page.Locator("#login-username")).ToHaveAccessibleNameAsync("Username");
        await Expect(Page.Locator("#login-password")).ToHaveAccessibleNameAsync("Password");
        await Expect(Page.Locator("#login-submit")).ToHaveTextAsync("Sign in");

        await SignInAsync(manager, "/accounts");

        await Expect(Page.Locator("#accounts-title")).ToHaveTextAsync("Accounts");
        await Expect(Page.Locator("#accounts-empty")).ToHaveTextAsync("No accounts yet");
        await Expect(Page.Locator("#accounts-create")).ToHaveTextAsync("Create account");

        await Page.Locator("#accounts-create").ClickAsync();

        var createDialog = Page.Locator("#accounts-create-dialog");
        var createName = Page.Locator("#accounts-create-name");

        await Expect(createDialog).ToHaveAccessibleNameAsync("Create account");
        await Expect(createName).ToHaveAccessibleNameAsync("Account name");
        await Expect(createName).ToHaveAttributeAsync("maxlength", "40");

        await createName.FillAsync("  Ida  ");
        await Page.Locator("#accounts-create-submit").ClickAsync();

        await Expect(Page).ToHaveURLAsync(new Regex("/accounts/[\\w-]+$"));
        await Expect(Page.Locator("#account-details-title")).ToHaveTextAsync("Ida");
        await Expect(Page.Locator("#account-details-rename")).ToHaveAccessibleNameAsync("Edit Ida");

        await Page.Locator("#account-details-rename").ClickAsync();

        await Expect(Page.Locator("#account-details-rename-dialog")).ToHaveAccessibleNameAsync("Edit Ida");
        await Expect(Page.Locator("#account-details-rename-save")).ToHaveTextAsync("Save");

        await Page.Locator("#account-details-rename-name").FillAsync(new string('N', 40));
        await Page.Locator("#account-details-rename-save").ClickAsync();

        await Expect(Page.Locator("#account-details-title")).ToHaveTextAsync(new string('N', 40));

        await ReloadShellAsync();

        await Expect(Page.Locator("#account-details-title")).ToHaveTextAsync(new string('N', 40));

        await GoToShellAsync("/accounts");

        await Expect(Page.GetByTestId("account-row")).ToHaveCountAsync(1);
        await Expect(Page.GetByTestId("account-row-link")).ToHaveAccessibleNameAsync($"Open {new string('N', 40)}");
        await Expect(Page.GetByTestId("account-row-link")).ToBeVisibleAsync();
        await Expect(Page.GetByTestId("account-row")).ToContainTextAsync("Opening balance missing");

        await ReloadShellAsync();

        await Expect(Page.GetByTestId("account-row-link")).ToBeVisibleAsync();
        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        await Expect(Page.Locator("#accounts-create")).ToBeEnabledAsync();

        var accountLink = Page.GetByTestId("account-row-link");

        await accountLink.FocusAsync();
        await Page.Keyboard.PressAsync("Tab");
        await Page.Keyboard.PressAsync("Shift+Tab");

        await Expect(accountLink).ToBeFocusedAsync();

        await accountLink.PressAsync("Enter");

        await Expect(Page.Locator("#account-details-title")).ToHaveTextAsync(new string('N', 40));

        await GoToShellAsync("/accounts");
        await Expect(Page.Locator("#accounts-create")).ToBeEnabledAsync();

        await Page.Locator("#accounts-create").ClickAsync();
        await createName.FillAsync(new string('n', 40));
        await Page.Locator("#accounts-create-submit").ClickAsync();

        await Expect(Page.Locator("#accounts-create-error")).ToHaveRoleAsync(AriaRole.Alert);
        await Expect(Page.Locator("#accounts-create-error")).ToHaveTextAsync("An account with this name already exists.");

        var usersBeforeMember = await ReadJsonAsync(await Page.APIRequest.GetAsync("/api/users"));
        var memberBeforeLogin = usersBeforeMember.EnumerateArray()
            .Single(entry => entry.GetProperty("user").GetProperty("username").GetString() == member.Username);
        var accountsBeforeMember = await ReadJsonAsync(await Page.APIRequest.GetAsync("/api/accounts"));
        var accountIds = accountsBeforeMember.EnumerateArray().Select(IdOf).ToArray();
        var memberId = IdOf(memberBeforeLogin.GetProperty("user"));
        var assignment = await WriteAsync("PUT", $"/api/users/{memberId}/account-assignments", new { accountIds }, Page);

        Assert.AreEqual(200, assignment.Status);

        var memberPage = await NewPageAsync();

        memberPage.PageError += (_, error) => errors.Add(error);
        await SignInAsync(member, "/accounts", page: memberPage);

        await Expect(memberPage.Locator("#accounts-managers-only")).ToContainTextAsync("Only managers can manage accounts.");
        await Expect(memberPage.Locator("#accounts-create")).ToHaveCountAsync(0);

        await GoToShellAsync("/", memberPage);

        var card = memberPage.GetByTestId("account-card");

        await Expect(card).ToHaveCountAsync(1);
        await Expect(card).ToHaveAccessibleNameAsync("Open " + new string('N', 40));

        await Expect(memberPage.Locator("#shell-user-toggle")).ToBeEnabledAsync();
        await card.FocusAsync();
        await card.PressAsync("Enter");

        await Expect(memberPage.Locator("#account-details-title")).ToHaveTextAsync(new string('N', 40));
        await Expect(memberPage.Locator("#account-details-no-opening")).ToHaveTextAsync("This account has no opening balance yet. A manager must post it first.");
        await Expect(memberPage.GetByRole(AriaRole.Textbox)).ToHaveCountAsync(0);
        Assert.IsTrue(await memberPage.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        await CaptureAsync("member-account.png", memberPage);

        await GoToShellAsync("/accounts/missing", memberPage);

        var retry = memberPage.Locator("#account-details-retry");
        await Expect(retry).ToHaveTextAsync("Try again");
        await Expect(retry).ToBeEnabledAsync();

        await Expect(memberPage.Locator("#account-details-error")).ToHaveRoleAsync(AriaRole.Alert);
        await Expect(memberPage.Locator("#account-details-error")).ToContainTextAsync("This account does not exist.");

        await LoginAsync(manager);

        var users = await GetJsonAsync("/api/users");
        var reader = users.EnumerateArray()
            .Single(entry => entry.GetProperty("user").GetProperty("username").GetString() == member.Username);
        var disabled = await WriteAsync("PUT", $"/api/users/{IdOf(reader.GetProperty("user"))}", new
        {
            displayName = "Reader",
            role = "Member",
            isActive = false
        });

        Assert.AreEqual(204, disabled.Status);

        await retry.ClickAsync();

        await Expect(memberPage.Locator("#login-submit")).ToBeEnabledAsync();
        await Expect(memberPage.Locator("#login-submit")).ToHaveTextAsync("Sign in");
        await Expect(memberPage.Locator("#shell-main")).ToHaveCountAsync(0);
        await Expect(memberPage.Locator("main")).Not.ToContainTextAsync(new string('N', 40));

        Assert.IsEmpty(errors);
    }

    [TestMethod]
    [TestCategory("Responsive")]
    public async Task AssignMembersFromAccountList()
    {
        var manager = BootstrapManager();
        await LoginAsync(manager);

        var assigned = await CreateAccountAsync("Amelie");
        await PostOpeningAsync(assigned, "188.62");
        var secondAccount = await CreateAccountAsync("Ben");
        await PostOpeningAsync(secondAccount, "-12.50");
        var member = await CreateUserAsync("list-member", "Anna", "Member");

        var assignment = await WriteAsync("PUT", $"/api/users/{IdOf(member.Profile)}/account-assignments", new
        {
            accountIds = new[] { IdOf(assigned) }
        });
        Assert.AreEqual(200, assignment.Status);

        await SignInAsync(manager, "/accounts");

        await Expect(Page.Locator("#accounts-member-filter")).ToHaveCountAsync(0);
        var rows = Page.GetByTestId("account-row");
        await Expect(rows).ToHaveCountAsync(2);
        var first = rows.Filter(new() { HasText = "Amelie" });
        var second = rows.Filter(new() { HasText = "Ben" });
        await Expect(first.Locator(".members")).ToHaveTextAsync("Anna");
        var edit = second.Locator(".members");
        await Expect(edit).ToHaveTextAsync("—");
        var actions = second.GetByRole(AriaRole.Button, new() { Name = "Actions for Ben" });
        await Expect(actions).ToBeEnabledAsync();
        await actions.PressAsync("Enter");
        await Expect(second.GetByRole(AriaRole.Link, new() { Name = "Open account details" })).ToBeVisibleAsync();
        await ExpectRowMenuAlignedAsync(actions);
        await CaptureAsync("accounts-menu.png");
        await second.GetByRole(AriaRole.Button, new() { Name = "Assigned members" }).ClickAsync();
        var dialog = Page.Locator("#accounts-members-dialog");
        await Expect(dialog).ToHaveAccessibleNameAsync("Assigned members for Ben");
        var toggle = dialog.GetByRole(AriaRole.Switch);
        await Expect(toggle).Not.ToBeCheckedAsync();
        await dialog.GetByTestId("account-detail-member").ClickAsync();
        await Expect(toggle).ToBeCheckedAsync();
        await Page.Locator("#accounts-members-dialog-close").ClickAsync();
        await Expect(edit).ToHaveTextAsync("Anna");
        await ReloadShellAsync();
        await Expect(first.Locator(".members")).ToHaveTextAsync("Anna");
        await Expect(edit).ToHaveTextAsync("Anna");
        await Expect(actions).ToBeEnabledAsync();
        await CaptureAsync("accounts-members.png");
        var balance = await first.Locator(".balance").BoundingBoxAsync();
        Assert.IsNotNull(balance);
        await Page.Mouse.ClickAsync(balance.X + balance.Width / 2, balance.Y + balance.Height / 2);
        await Expect(Page.Locator("#account-details-title")).ToHaveTextAsync("Amelie");
    }
}
