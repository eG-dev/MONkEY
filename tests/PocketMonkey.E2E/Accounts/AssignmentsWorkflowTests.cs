namespace PocketMonkey.E2E.Accounts;

[TestClass]
public sealed class AssignmentsWorkflowTests : WorkflowTest
{
    [TestMethod]
    public async Task HideAssignmentButtonWhenNoMembersExist()
    {
        var manager = BootstrapManager();
        await LoginAsync(manager);
        var account = await CreateAccountAsync("Solo account");

        await SignInAsync(manager, $"/accounts/{IdOf(account)}");
        await Expect(Page.Locator("#account-details-title")).ToHaveTextAsync("Solo account");
        await Expect(Page.Locator("#account-details-members-loading")).Not.ToBeVisibleAsync();
        await Expect(Page.Locator("#account-details-members-toggle")).ToHaveCountAsync(0);
    }

    [TestMethod]
    public async Task RetryFailedAssignmentAndGrantAccess()
    {
        var manager = BootstrapManager();
        await LoginAsync(manager);
        var account = await CreateAccountAsync("Family account");
        var member = await CreateMemberAsync();
        await LoginAsync(manager);
        var disabled = await CreateUserAsync("reader-disabled", "Reader", "Member");
        Assert.AreEqual(204, (await WriteAsync("PUT", $"/api/users/{IdOf(disabled.Profile)}", new
        {
            displayName = "Reader",
            role = "Member",
            isActive = false
        })).Status);

        var errors = new List<string>();
        Page.PageError += (_, error) => errors.Add(error);
        await SignInAsync(manager, $"/accounts/{IdOf(account)}");
        await Page.Locator("#account-details-members-toggle").ClickAsync();
        await Expect(Page.Locator("#account-details-members-dialog")).ToHaveAccessibleNameAsync("Assigned members");
        await Expect(Page.Locator("#account-details-members-info")).ToContainTextAsync("Members cannot make changes");

        var inactiveRow = Page.Locator("[data-testid=\"account-detail-member\"][data-username=\"reader-disabled\"]");
        var inactiveSwitch = inactiveRow.GetByRole(AriaRole.Switch);
        await Expect(inactiveRow.Locator(".row-cell-meta")).ToHaveTextAsync("reader-disabled");
        await Expect(inactiveRow.Locator(".avatar")).ToBeVisibleAsync();
        await Expect(inactiveRow).ToContainTextAsync("Inactive");
        await Expect(inactiveSwitch).ToHaveAttributeAsync("aria-checked", "false");

        await WithWriteFailureAsync("assignment", async () =>
        {
            await inactiveSwitch.ClickAsync();
            await Expect(Page.Locator("#account-details-members-save-error")).ToHaveRoleAsync(AriaRole.Alert);
            await Expect(inactiveSwitch).ToBeDisabledAsync();
        });

        await Page.Locator("#account-details-members-reload").ClickAsync();
        await Expect(inactiveSwitch).ToBeEnabledAsync();
        await Expect(inactiveSwitch).Not.ToBeCheckedAsync();
        await inactiveSwitch.ClickAsync();
        await Expect(inactiveSwitch).ToHaveAttributeAsync("aria-checked", "true");
        await inactiveSwitch.ClickAsync();
        await Expect(inactiveSwitch).ToHaveAttributeAsync("aria-checked", "false");

        var activeSwitch = Page.Locator("[data-testid=\"account-detail-member\"][data-username=\"reader\"]").GetByRole(AriaRole.Switch);
        await activeSwitch.ClickAsync();
        await Expect(activeSwitch).ToHaveAttributeAsync("aria-checked", "true");

        await CaptureAsync("assigned-members.png");
        await Page.Keyboard.PressAsync("Escape");
        await Expect(Page.Locator("#account-details-members-toggle")).ToBeFocusedAsync();

        var memberPage = await NewPageAsync();
        memberPage.PageError += (_, error) => errors.Add(error);
        await SignInAsync(member, $"/accounts/{IdOf(account)}", page: memberPage);
        await Expect(memberPage.Locator("#account-details-no-opening")).ToBeVisibleAsync();
        await Expect(memberPage.Locator("#account-details-members-toggle")).ToHaveCountAsync(0);
        Assert.AreEqual(403, (await memberPage.APIRequest.GetAsync("/api/users")).Status);

        Assert.IsEmpty(errors);
    }

    [TestMethod]
    public async Task RoleChangeInvalidatesAssignmentForm()
    {
        var manager = BootstrapManager();
        await LoginAsync(manager);
        var account = await CreateAccountAsync("Assignment recovery");
        var member = await CreateUserAsync("reader-role-change", "Role change", "Member");
        await LoginAsync(manager);

        await SignInAsync(manager, $"/accounts/{IdOf(account)}");
        await Page.Locator("#account-details-members-toggle").ClickAsync();

        var memberSwitch = Page.Locator("[data-testid=\"account-detail-member\"][data-username=\"reader-role-change\"]").GetByRole(AriaRole.Switch);
        await Expect(memberSwitch).ToBeVisibleAsync();

        Assert.AreEqual(204, (await WriteAsync("PUT", $"/api/users/{IdOf(member.Profile)}", new
        {
            displayName = "Role change",
            role = "Manager",
            isActive = true
        })).Status);
        await memberSwitch.ClickAsync();
        await Expect(Page.Locator("#account-details-members-save-error")).ToContainTextAsync("Accounts can only be assigned to Members.");
        await Expect(memberSwitch).ToHaveAttributeAsync("aria-checked", "false");
        await Page.Locator("#account-details-members-reload").ClickAsync();
        await Expect(Page.Locator("#account-details-members-toggle")).ToHaveCountAsync(0);
    }
}
