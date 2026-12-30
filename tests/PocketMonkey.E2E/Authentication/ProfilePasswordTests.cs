namespace PocketMonkey.E2E.Authentication;

[TestClass]
public sealed class ProfilePasswordTests : WorkflowTest
{
    [TestMethod]
    [TestCategory("Responsive")]
    public async Task ChangePasswordWithExactConfirmationAndRecovery()
    {
        var account = BootstrapManager();
        var changed = CredentialsFor(account.Username);
        var errors = new List<string>();

        Page.PageError += (_, error) => errors.Add(error);
        await SignInAsync(account);

        if (IsMobile)
        {
            account = await CreateMemberAsync(page: Page);
            await WriteAsync("POST", "/api/auth/logout", new { }, page: Page);
            await SignInAsync(account);
        }

        await GoToShellAsync("/administration");

        var trigger = Page.Locator("#profile-change-password");
        var dialog = Page.Locator("#profile-password-dialog");
        var current = Page.Locator("#profile-current-password");
        var next = Page.Locator("#profile-new-password");
        var confirmation = Page.Locator("#profile-confirm-password");
        var confirmationError = Page.Locator("#profile-confirm-password-error");
        var submit = Page.Locator("#profile-password-submit");
        var passwordWrites = 0;

        Page.Request += (_, request) =>
        {
            if (new Uri(request.Url).AbsolutePath == "/api/auth/password" && request.Method == "POST")
            {
                passwordWrites++;
            }
        };

        await Expect(trigger).ToHaveAccessibleNameAsync("Change password");
        await Expect(trigger).ToBeEnabledAsync();
        await trigger.FocusAsync();
        await Page.Keyboard.PressAsync("Enter");

        await Expect(dialog).ToHaveAccessibleNameAsync("Change password");
        await Expect(current).ToHaveAccessibleNameAsync("Current password");
        await Expect(next).ToHaveAccessibleNameAsync("New password");
        await Expect(confirmation).ToHaveAccessibleNameAsync("Confirm new password");
        await Expect(confirmation).ToHaveAttributeAsync("autocomplete", "new-password");
        await Expect(confirmation).ToHaveAttributeAsync("type", "password");
        await Expect(confirmation).ToHaveAttributeAsync("required", "");
        // Keep the focus acknowledgement pending while the user corrects the empty field.
        await Page.EvaluateAsync("""
            () => {
                const focus = window.monkey.focus;
                let pending = true;
                window.monkey.focus = id => {
                    focus(id);
                    if (!pending || id !== "profile-confirm-password") return;
                    pending = false;
                    return new Promise(resolve => { window.finishPasswordFocus = resolve; });
                };
            }
            """);
        await current.FillAsync(account.Password);
        await next.FillAsync("short");
        await submit.ClickAsync();

        await Expect(Page.Locator("#profile-password-error")).ToHaveTextAsync("The new password needs at least 12 characters.");
        await next.FillAsync(new string('A', 33));
        await submit.ClickAsync();

        await Expect(Page.Locator("#profile-new-password-error")).ToHaveTextAsync("Use no more than 32 characters.");
        await Expect(next).ToHaveValueAsync(new string('A', 33));
        await Expect(next).ToBeFocusedAsync();

        await next.FillAsync(changed.Password);
        await submit.ClickAsync();

        await Expect(confirmationError).ToHaveTextAsync("Confirm your new password.");
        await Expect(confirmation).ToHaveAttributeAsync("aria-invalid", "true");
        await Expect(confirmation).ToHaveAttributeAsync("aria-describedby", "profile-confirm-password-error");
        await Expect(confirmation).ToBeFocusedAsync();
        await confirmation.FillAsync($"{changed.Password} ");
        await confirmation.PressAsync("Enter");
        await Page.EvaluateAsync("() => { window.finishPasswordFocus(); delete window.finishPasswordFocus; }");

        await Expect(confirmationError).ToHaveTextAsync("The passwords do not match.");
        await ExpectFeedbackAlignedAsync(confirmationError);
        await CaptureAsync("confirmation-feedback.png");
        await Expect(confirmation).ToBeFocusedAsync();
        await Expect(current).ToHaveValueAsync(account.Password);
        await Expect(next).ToHaveValueAsync(changed.Password);
        await Expect(confirmation).ToHaveValueAsync($"{changed.Password} ");
        Assert.AreEqual(0, passwordWrites);
        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));
        Assert.IsTrue(await dialog.EvaluateAsync<bool>("(element) => element.scrollWidth <= element.clientWidth"));
        await Page.Locator("#profile-password-cancel").ClickAsync();

        await Expect(dialog).Not.ToBeVisibleAsync();
        await Expect(trigger).ToBeFocusedAsync();

        var themeSaved = Page.WaitForResponseAsync(response => new Uri(response.Url).AbsolutePath == "/api/auth/theme" && response.Request.Method == "PUT");

        await Page.GetByRole(AriaRole.Radio, new() { Name = "Dark" }).CheckAsync(new() { Force = true });

        Assert.AreEqual(204, (await themeSaved).Status);
        await Expect(Page.Locator("html")).ToHaveAttributeAsync("data-theme", "dark");
        await trigger.ClickAsync();

        await Expect(current).ToHaveValueAsync("");
        await Expect(next).ToHaveValueAsync("");
        await Expect(confirmation).ToHaveValueAsync("");
        await Expect(confirmationError).ToHaveCountAsync(0);
        await current.FillAsync("Incorrect-current-Aa1");
        await next.FillAsync(changed.Password);
        await confirmation.FillAsync(changed.Password);

        var failed = Page.WaitForResponseAsync(response => new Uri(response.Url).AbsolutePath == "/api/auth/password" && response.Request.Method == "POST");

        await submit.ClickAsync();

        Assert.AreEqual(400, (await failed).Status);
        await Expect(Page.Locator("#profile-password-error")).ToContainTextAsync("Check the current password.");
        await ExpectFeedbackAlignedAsync(Page.Locator("#profile-password-error"));
        await CaptureAsync("password-feedback.png");
        await Expect(current).ToHaveValueAsync("Incorrect-current-Aa1");
        await Expect(next).ToHaveValueAsync(changed.Password);
        await Expect(confirmation).ToHaveValueAsync(changed.Password);
        await Expect(submit).ToBeEnabledAsync();
        await Expect(confirmation).Not.ToHaveAttributeAsync("aria-invalid", "true");
        Assert.IsTrue(await dialog.EvaluateAsync<bool>("(element) => element.scrollWidth <= element.clientWidth"));
        await current.FillAsync(account.Password);
        await confirmation.PressAsync("Enter");

        await Expect(Page.Locator("#login-submit")).ToBeEnabledAsync();
        Assert.AreEqual(2, passwordWrites);
        Assert.AreEqual(401, (await Page.APIRequest.GetAsync("/api/auth/me")).Status);
        await SignInAsync(new Credentials(account.Username, changed.Password));

        await Expect(Page.Locator("#overview-title")).ToHaveTextAsync("Overview");
        Assert.IsEmpty(errors);
    }
}
