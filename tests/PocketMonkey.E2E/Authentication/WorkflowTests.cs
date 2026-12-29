using System.Text.RegularExpressions;

namespace PocketMonkey.E2E.Authentication;

[TestClass]
public sealed class WorkflowTests : WorkflowTest
{
    [TestMethod]
    [TestCategory("Responsive")]
    [TestCategory("Smoke")]
    public async Task SignInChangeThemeAndSignOut()
    {
        var manager = BootstrapManager();
        var errors = new List<string>();

        Page.PageError += (_, error) => errors.Add(error);

        await Page.GotoAsync("/");
        await Expect(Page.Locator("#login-submit")).ToBeEnabledAsync();
        await Page.Locator("#login-username").FillAsync(manager.Username);
        await Page.Locator("#login-password").FillAsync(new string('A', 33));
        await Page.Locator("#login-submit").ClickAsync();

        await Expect(Page.Locator("#login-password-error")).ToHaveTextAsync("Use no more than 32 characters.");
        await Expect(Page.Locator("#login-password")).ToHaveValueAsync(new string('A', 33));
        await Expect(Page.Locator("#login-password")).ToBeFocusedAsync();

        await SignInAsync(manager);

        await Expect(Page.Locator("#overview-title")).ToHaveTextAsync("Overview");
        await Expect(Page.Locator("#shell-user-toggle")).ToHaveAccessibleNameAsync($"{manager.Username}, Manager");

        await CreateAccountAsync("Tonal account", page: Page);
        await Page.ReloadAsync();

        var card = Page.GetByTestId("account-card");

        await Expect(card).ToHaveAccessibleNameAsync("Open Tonal account");
        await Expect(Page.Locator("#shell-user-toggle")).ToBeEnabledAsync();
        await card.FocusAsync();
        await Page.Keyboard.PressAsync("Shift+Tab");
        await Page.Keyboard.PressAsync("Tab");

        await Expect(card).ToBeFocusedAsync();
        Assert.IsTrue(await card.EvaluateAsync<bool>("(element) => element.matches(':focus-visible')"));
        Assert.IsGreaterThan(0, await card.EvaluateAsync<double>("(element) => parseFloat(getComputedStyle(element).outlineWidth)"));

        await Page.Locator("#shell-user-toggle").ClickAsync();

        await Expect(Page.Locator("#shell-user-menu")).ToHaveRoleAsync(AriaRole.Menu);
        await Expect(Page.Locator("#shell-user-menu-profile")).ToHaveRoleAsync(AriaRole.Menuitem);
        await Expect(Page.Locator("#shell-user-menu-profile")).ToHaveAccessibleNameAsync("Profile");

        await Page.Locator("#shell-user-menu-profile").ClickAsync();
        await Expect(Page.Locator("#shell-user-menu")).ToBeHiddenAsync();

        await Expect(Page.Locator("#administration-title")).ToHaveTextAsync("Administration");
        await Expect(Page.Locator(".profile-identity-title .badge")).ToHaveTextAsync("Manager");
        await Expect(Page.Locator("#profile-theme-system")).ToBeCheckedAsync();
        await Expect(Page.GetByRole(AriaRole.Radio, new() { Name = "Light" })).ToBeVisibleAsync();

        foreach (var name in new[] { "Language", "Appearance" })
        {
            await Expect(Page.GetByRole(AriaRole.Region, new() { Name = name, Exact = true })).ToBeVisibleAsync();
        }

        await Expect(Page.Locator("#profile-change-password")).ToBeVisibleAsync();
        await Expect(Page.Locator("#shell-navigation-toggle")).ToBeEnabledAsync();
        await CaptureAsync("profile-system.png");

        var themeSaved = Page.WaitForResponseAsync(response => new Uri(response.Url).AbsolutePath == "/api/auth/theme" && response.Request.Method == "PUT");

        await Page.GetByRole(AriaRole.Radio, new() { Name = "Dark" }).CheckAsync(new() { Force = true });

        Assert.AreEqual(204, (await themeSaved).Status);
        await Expect(Page.Locator("html")).ToHaveAttributeAsync("data-theme", "dark");

        await Page.ReloadAsync();

        await Expect(Page.Locator("html")).ToHaveAttributeAsync("lang", "en");
        await Expect(Page.Locator("html")).ToHaveAttributeAsync("data-theme", "dark");
        await Expect(Page.Locator("#profile-theme-dark")).ToBeCheckedAsync();

        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        await CaptureAsync("authenticated.png");

        var root = Page.Locator("html");
        await Page.EmulateMediaAsync(new() { ColorScheme = ColorScheme.Light });
        await Page.Locator("#profile-theme-system + span").ClickAsync();
        await Expect(root).ToHaveAttributeAsync("data-theme-preference", "system");
        await Expect(root).ToHaveAttributeAsync("data-theme", "light");
        await Page.ReloadAsync();
        await Expect(Page.Locator("#shell-navigation-toggle")).ToBeEnabledAsync();
        await Expect(Page.Locator("#profile-theme-system")).ToBeCheckedAsync();
        await Page.EmulateMediaAsync(new() { ColorScheme = ColorScheme.Dark });
        await Expect(root).ToHaveAttributeAsync("data-theme", "dark");
        await Expect(Page.Locator("#profile-theme-system")).ToBeCheckedAsync();
        await Page.Locator("#shell-user-toggle").ClickAsync();
        var darkMode = Page.Locator("#shell-user-menu-dark-mode");
        await Expect(darkMode).ToHaveAttributeAsync("aria-checked", "true");
        await darkMode.ClickAsync();
        await Expect(Page.Locator("#profile-theme-light")).ToBeCheckedAsync();
        await Expect(root).ToHaveAttributeAsync("data-theme-preference", "light");
        await Page.Keyboard.PressAsync("Escape");

        await Page.Locator("#shell-user-toggle").ClickAsync();

        await Expect(Page.Locator("#shell-user-menu-logout")).ToHaveAccessibleNameAsync("Sign out");
        var icons = Page.Locator("#shell-user-menu .menu-item > .icon");
        await Expect(icons).ToHaveCountAsync(3);
        Assert.IsTrue(await icons.EvaluateAllAsync<bool>(
            "icons => icons.every(icon => icon.getBoundingClientRect().left === icons[0].getBoundingClientRect().left)"),
            "All user menu icons should share the same left edge.");

        await Page.Locator("#shell-user-menu-logout").ClickAsync();

        await Expect(Page.Locator("#login-submit")).ToHaveTextAsync("Sign in");

        Assert.IsEmpty(errors);
    }

    [TestMethod]
    [TestCategory("Responsive")]
    [TestCategory("Smoke")]
    public async Task CreateUserAndRequirePasswordChange()
    {
        var manager = BootstrapManager();
        var permanent = CredentialsFor("member");

        await SignInAsync(manager);

        await Expect(Page.Locator("#overview-title")).ToHaveTextAsync("Overview");

        await Page.GotoAsync("/administration/users");

        await Expect(Page.Locator("#administration-tab-users")).ToHaveTextAsync("Users");
        await Expect(Page.Locator("#administration-tab-users")).ToHaveAttributeAsync("aria-current", "page");

        await Page.Locator("#users-create").ClickAsync();

        var createDialog = Page.Locator("#users-create-dialog");

        await Expect(createDialog).ToHaveAccessibleNameAsync("Create user");
        await Expect(Page.Locator("#users-create-username")).ToHaveAccessibleNameAsync("Username");
        await Expect(Page.Locator("#users-create-display-name")).ToHaveAccessibleNameAsync("Display name");

        await Page.Locator("#users-create-username").FillAsync("member");
        await Page.Locator("#users-create-display-name").FillAsync("Member display");
        await Page.Locator("#users-create-submit").ClickAsync();

        var passwordDialog = Page.Locator("#users-password-dialog");
        var temporaryPassword = Page.Locator("#users-temporary-password");

        await Expect(passwordDialog).ToHaveAccessibleNameAsync("Temporary password");
        await Expect(temporaryPassword).ToHaveTextAsync(new Regex("^[A-Za-z2-9]{4}(-[A-Za-z2-9]{4}){3}$"));

        var created = (await temporaryPassword.TextContentAsync())!;

        await Page.Locator("#users-password-done").ClickAsync();

        if (!IsMobile)
        {
            await Expect(Page.Locator("#users-table").GetByRole(AriaRole.Columnheader)).ToHaveTextAsync(["Name", "Username", "Role", "Actions"]);
        }

        var memberRow = Page.Locator("[data-testid=\"user-row\"][data-username=\"member\"]");

        var actions = memberRow.GetByRole(AriaRole.Button, new() { Name = "Actions for member" });

        await Expect(passwordDialog).Not.ToBeVisibleAsync();
        await Expect(memberRow).ToContainTextAsync("Must change password");
        var viewport = Page.ViewportSize!;
        if (IsMobile)
        {
            await Page.SetViewportSizeAsync(360, viewport.Height);
        }

        var login = memberRow.GetByText("member", new() { Exact = true }).Filter(new() { Visible = true }).First;
        var name = memberRow.GetByText("Member display", new() { Exact = true });
        var badge = memberRow.GetByText(IsMobile ? "Temporary password" : "Must change password", new() { Exact = true });
        await Expect(badge).ToBeVisibleAsync();
        var nameBox = await name.BoundingBoxAsync();
        var loginBox = await login.BoundingBoxAsync();
        var badgeBox = await badge.BoundingBoxAsync();

        Assert.IsNotNull(nameBox);
        Assert.IsNotNull(loginBox);
        Assert.IsNotNull(badgeBox);
        Assert.IsTrue(IsMobile ? loginBox.Y >= nameBox.Y + nameBox.Height : loginBox.X >= nameBox.X + nameBox.Width);
        Assert.IsTrue(badgeBox.Y >= (IsMobile ? loginBox.Y + loginBox.Height : nameBox.Y + nameBox.Height));

        if (IsMobile)
        {
            var role = memberRow.GetByText("Member", new() { Exact = true }).Filter(new() { Visible = true });
            var roleBox = await role.BoundingBoxAsync();
            Assert.IsNotNull(roleBox);
            Assert.AreEqual(loginBox.Y, roleBox.Y, 1);
            Assert.IsTrue(roleBox.X > loginBox.X + loginBox.Width);
            Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

            await Page.SetViewportSizeAsync(500, viewport.Height);

            nameBox = await name.BoundingBoxAsync();
            badgeBox = await badge.BoundingBoxAsync();
            Assert.IsNotNull(nameBox);
            Assert.IsNotNull(badgeBox);
            Assert.IsTrue(badgeBox.X > nameBox.X + nameBox.Width && badgeBox.Y < nameBox.Y + nameBox.Height);

            await Page.SetViewportSizeAsync(viewport.Width, viewport.Height);
        }

        await actions.ClickAsync();
        await Expect(memberRow.GetByTestId("user-row-reset")).ToBeInViewportAsync(new() { Ratio = 1 });
        await ExpectRowMenuAlignedAsync(actions);
        await CaptureAsync("users-menu.png");
        await Page.Keyboard.PressAsync("Escape");
        await Expect(memberRow.GetByTestId("user-row-edit")).ToBeHiddenAsync();
        await actions.ClickAsync();

        await Expect(memberRow.GetByTestId("user-row-edit")).ToHaveAccessibleNameAsync("Edit member");
        await Expect(memberRow.GetByTestId("user-row-edit")).ToHaveTextAsync("Edit");
        await Expect(memberRow.GetByTestId("user-row-reset")).ToHaveTextAsync("Reset password");

        await memberRow.GetByTestId("user-row-edit").ClickAsync();

        var editDialog = Page.Locator("#users-edit-dialog");

        await Expect(editDialog).ToHaveAccessibleNameAsync("Edit Member display (member)");
        var active = editDialog.GetByRole(AriaRole.Switch, new() { Name = "Active" });
        await Expect(active).ToBeCheckedAsync();

        await active.PressAsync("Space");
        await Page.Locator("#users-edit-save").ClickAsync();

        await Expect(memberRow).ToContainTextAsync("Inactive");

        await actions.ClickAsync();

        await memberRow.GetByTestId("user-row-edit").ClickAsync();
        await active.PressAsync("Space");
        await Page.Locator("#users-edit-save").ClickAsync();

        await Expect(memberRow).Not.ToContainTextAsync("Inactive");
        await actions.ClickAsync();

        await Expect(memberRow.GetByTestId("user-row-reset")).ToHaveAccessibleNameAsync("Reset password for member");

        await memberRow.GetByTestId("user-row-reset").ClickAsync();

        await Expect(Page.Locator("#users-reset-dialog")).ToHaveAccessibleNameAsync("Reset password");
        await Expect(Page.Locator("#users-reset-dialog")).ToContainTextAsync("Member display (member)");
        await Expect(Page.Locator("#users-reset-submit")).ToHaveTextAsync("Reset password");

        await Page.Locator("#users-reset-submit").ClickAsync();

        await Expect(passwordDialog).ToBeVisibleAsync();
        await Expect(temporaryPassword).Not.ToHaveTextAsync(created);

        var temporary = new Credentials("member", (await temporaryPassword.TextContentAsync())!);

        await Page.Locator("#users-password-done").ClickAsync();

        var memberPage = await NewPageAsync();

        await SubmitLoginAsync(new Credentials("member", created), page: memberPage);

        await Expect(memberPage.Locator("#login-error")).ToHaveRoleAsync(AriaRole.Alert);
        await Expect(memberPage.Locator("#login-error")).ToHaveTextAsync("Username or password is incorrect.");
        await ExpectFeedbackAlignedAsync(memberPage.Locator("#login-error"));
        await CaptureAsync("login-feedback.png", memberPage);

        await SignInAsync(temporary, page: memberPage);

        await Expect(memberPage.Locator("#login-title")).ToHaveTextAsync("Choose a new password");
        await Expect(memberPage.Locator("#login-current-password")).ToHaveAccessibleNameAsync("Current password");
        await Expect(memberPage.Locator("#login-new-password")).ToHaveAccessibleNameAsync("New password");
        await Expect(memberPage.Locator("#login-confirm-password")).ToHaveAccessibleNameAsync("Confirm new password");
        await Expect(memberPage.Locator("#login-confirm-password")).ToHaveAttributeAsync("autocomplete", "new-password");
        await Expect(memberPage.Locator("#login-confirm-password")).ToHaveAttributeAsync("required", "");
        await Expect(memberPage.Locator("#login-change-password-submit")).ToBeEnabledAsync();

        var passwordWrites = 0;

        memberPage.Request += (_, request) =>
        {
            if (new Uri(request.Url).AbsolutePath == "/api/auth/password" && request.Method == "POST")
            {
                passwordWrites++;
            }
        };

        await memberPage.Locator("#login-current-password").FillAsync(temporary.Password);
        await memberPage.Locator("#login-new-password").FillAsync(permanent.Password);
        await memberPage.Locator("#login-change-password-submit").ClickAsync();

        await Expect(memberPage.Locator("#login-confirm-password-error")).ToHaveTextAsync("Confirm your new password.");
        await Expect(memberPage.Locator("#login-confirm-password")).ToHaveAttributeAsync("aria-invalid", "true");
        await Expect(memberPage.Locator("#login-confirm-password")).ToHaveAttributeAsync("aria-describedby", "login-confirm-password-error");
        await Expect(memberPage.Locator("#login-confirm-password")).ToBeFocusedAsync();
        await memberPage.Locator("#login-confirm-password").FillAsync($"{permanent.Password} ");
        await memberPage.Locator("#login-confirm-password").PressAsync("Enter");

        await Expect(memberPage.Locator("#login-confirm-password-error")).ToHaveTextAsync("The passwords do not match.");
        await Expect(memberPage.Locator("#login-confirm-password")).ToBeFocusedAsync();
        await Expect(memberPage.Locator("#login-current-password")).ToHaveValueAsync(temporary.Password);
        await Expect(memberPage.Locator("#login-new-password")).ToHaveValueAsync(permanent.Password);
        await Expect(memberPage.Locator("#login-confirm-password")).ToHaveValueAsync($"{permanent.Password} ");
        Assert.AreEqual(0, passwordWrites);

        await memberPage.Locator("#login-language-de").ClickAsync();

        await Expect(memberPage.Locator("html")).ToHaveAttributeAsync("lang", "de");
        await Expect(memberPage.Locator("#login-language-de")).ToHaveAttributeAsync("aria-pressed", "true");
        await Expect(memberPage.Locator("#login-confirm-password-error")).ToHaveTextAsync("Die Passwörter stimmen nicht überein.");
        await Expect(memberPage.Locator("#login-current-password")).ToHaveValueAsync(temporary.Password);
        await Expect(memberPage.Locator("#login-new-password")).ToHaveValueAsync(permanent.Password);
        await Expect(memberPage.Locator("#login-confirm-password")).ToHaveValueAsync($"{permanent.Password} ");
        Assert.AreEqual(0, passwordWrites);

        await memberPage.Locator("#login-language-en").ClickAsync();

        await Expect(memberPage.Locator("html")).ToHaveAttributeAsync("lang", "en");
        await Expect(memberPage.Locator("#login-confirm-password-error")).ToHaveTextAsync("The passwords do not match.");
        await Expect(memberPage.Locator("#login-current-password")).ToHaveValueAsync(temporary.Password);
        await Expect(memberPage.Locator("#login-new-password")).ToHaveValueAsync(permanent.Password);
        await Expect(memberPage.Locator("#login-confirm-password")).ToHaveValueAsync($"{permanent.Password} ");

        await memberPage.Locator("#login-current-password").FillAsync("Incorrect-current-Aa1");
        await memberPage.Locator("#login-confirm-password").FillAsync(permanent.Password);

        var failed = memberPage.WaitForResponseAsync(response => new Uri(response.Url).AbsolutePath == "/api/auth/password" && response.Request.Method == "POST");

        await memberPage.Locator("#login-confirm-password").PressAsync("Enter");

        Assert.AreEqual(400, (await failed).Status);
        await Expect(memberPage.Locator("#login-error")).ToContainTextAsync("Check the current password.");
        await Expect(memberPage.Locator("#login-current-password")).ToHaveValueAsync("Incorrect-current-Aa1");
        await Expect(memberPage.Locator("#login-new-password")).ToHaveValueAsync(permanent.Password);
        await Expect(memberPage.Locator("#login-confirm-password")).ToHaveValueAsync(permanent.Password);
        await Expect(memberPage.Locator("#login-confirm-password")).Not.ToHaveAttributeAsync("aria-invalid", "true");
        await memberPage.Locator("#login-current-password").FillAsync(temporary.Password);
        await memberPage.Locator("#login-confirm-password").PressAsync("Enter");

        await Expect(memberPage.Locator("#login-notice")).ToHaveTextAsync("Password changed. Sign in again.");
        Assert.AreEqual(2, passwordWrites);

        await SignInAsync(permanent, page: memberPage);

        await Expect(memberPage.Locator("#overview-title")).ToHaveTextAsync("Overview");

        await memberPage.GotoAsync("/administration/users");

        await Expect(memberPage.Locator("#users-managers-only")).ToHaveTextAsync("Only managers can manage users.");
        await Expect(memberPage.Locator("#users-create")).ToHaveCountAsync(0);
    }

    [TestMethod]
    [TestCategory("Smoke")]
    public async Task RecoveredManagerRetainsPasswordFormWhenLanguageChanges()
    {
        var manager = BootstrapManager();
        var temporary = CredentialsFor(manager.Username);
        var permanent = CredentialsFor(manager.Username);

        RecoverManager(temporary);
        await SignInAsync(temporary);
        await Expect(Page.Locator("#login-change-password-submit")).ToBeEnabledAsync();
        await Page.Locator("#login-current-password").FillAsync(temporary.Password);
        await Page.Locator("#login-new-password").FillAsync(permanent.Password);
        await Page.Locator("#login-confirm-password").FillAsync(permanent.Password);
        await Page.Locator("#login-language-de").ClickAsync();

        await Expect(Page.Locator("html")).ToHaveAttributeAsync("lang", "de");
        await Expect(Page.Locator("#login-current-password")).ToHaveValueAsync(temporary.Password);
        await Expect(Page.Locator("#login-new-password")).ToHaveValueAsync(permanent.Password);
        await Expect(Page.Locator("#login-confirm-password")).ToHaveValueAsync(permanent.Password);
        await Page.Locator("#login-language-en").ClickAsync();

        await Expect(Page.Locator("html")).ToHaveAttributeAsync("lang", "en");
        await Expect(Page.Locator("#login-confirm-password")).ToHaveValueAsync(permanent.Password);
        await Page.Locator("#login-confirm-password").PressAsync("Enter");

        await Expect(Page.Locator("#login-notice")).ToHaveTextAsync("Password changed. Sign in again.");
        await SignInAsync(permanent);
        await Expect(Page.Locator("#shell-user-toggle")).ToHaveAccessibleNameAsync($"{manager.Username}, Manager");
    }
}
