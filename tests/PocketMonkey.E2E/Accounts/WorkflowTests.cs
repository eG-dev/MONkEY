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
        await Page.ReloadAsync();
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

        await Page.ReloadAsync();

        await Expect(Page.Locator("#account-details-title")).ToHaveTextAsync(new string('N', 40));

        await Page.GotoAsync("/accounts");

        await Expect(Page.GetByTestId("account-row")).ToHaveCountAsync(1);
        await Expect(Page.GetByTestId("account-row-link")).ToHaveAccessibleNameAsync($"Open {new string('N', 40)}");
        await Expect(Page.GetByTestId("account-row-link")).ToBeVisibleAsync();
        await Expect(Page.GetByTestId("account-row")).ToContainTextAsync("Set the opening balance to initialize this account first.");

        await Page.ReloadAsync();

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

        await Page.GotoAsync("/accounts");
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

        await memberPage.GotoAsync("/");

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

        await memberPage.GotoAsync("/accounts/missing");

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

        await Expect(memberPage.Locator("#account-details-retry")).ToHaveTextAsync("Try again");

        await memberPage.Locator("#account-details-retry").ClickAsync();

        await Expect(memberPage.Locator("#login-submit")).ToHaveTextAsync("Sign in");
        await Expect(memberPage.Locator("#shell-main")).ToHaveCountAsync(0);
        await Expect(memberPage.Locator("main")).Not.ToContainTextAsync(new string('N', 40));

        Assert.IsEmpty(errors);
    }

    [TestMethod]
    public async Task FilterAccountsByMember()
    {
        var manager = BootstrapManager();
        await LoginAsync(manager);

        var assigned = await CreateAccountAsync("Assigned account");
        await WriteAsync("POST", "/api/accounts", new { name = "Unassigned account" });
        var member = await CreateUserAsync("filter-member", "Filter member", "Member");

        var assignment = await WriteAsync("PUT", $"/api/users/{IdOf(member.Profile)}/account-assignments", new
        {
            accountIds = new[] { IdOf(assigned) }
        });
        Assert.AreEqual(200, assignment.Status);

        await SignInAsync(manager, "/accounts");

        var filter = Page.Locator("#accounts-member-filter");
        await Expect(Page.GetByTestId("account-row")).ToHaveCountAsync(2);
        await Expect(Page.GetByTestId("account-row").Filter(new() { HasText = "Unassigned account" })).ToContainTextAsync("No Members assigned");
        await Expect(filter.Locator("option")).ToHaveCountAsync(2);
        await filter.SelectOptionAsync(IdOf(member.Profile));

        await Expect(Page.GetByTestId("account-row")).ToHaveCountAsync(1);
        await Expect(Page.GetByTestId("account-row")).ToContainTextAsync("Assigned account");
        await Expect(Page.GetByTestId("account-row")).Not.ToContainTextAsync("Unassigned account");
        await Expect(Page.GetByTestId("account-row")).ToContainTextAsync("Filter member");

        await filter.SelectOptionAsync("");
        await Expect(Page.GetByTestId("account-row")).ToHaveCountAsync(2);
    }
}
