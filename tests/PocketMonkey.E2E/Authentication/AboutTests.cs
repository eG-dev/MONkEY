namespace PocketMonkey.E2E.Authentication;

[TestClass]
public sealed class AboutTests : WorkflowTest
{
    [TestMethod]
    [TestCategory("Responsive")]
    public async Task AboutPreservesNavigationAndDrawer()
    {
        var manager = BootstrapManager();
        var account = manager;

        if (IsMobile)
        {
            await LoginAsync(manager);
            account = await CreateMemberAsync();
        }

        await SignInAsync(account);
        var toggle = Page.Locator("#shell-navigation-toggle");
        await Expect(toggle).ToBeEnabledAsync();
        var metadataResponse = await Page.APIRequest.GetAsync("/about/build-info.json");

        Assert.AreEqual(200, metadataResponse.Status);

        var metadata = await ReadJsonAsync(metadataResponse);

        if (IsMobile)
        {
            await Expect(toggle).ToHaveAttributeAsync("aria-expanded", "false");
            await toggle.ClickAsync();
        }

        await Expect(toggle).ToHaveAttributeAsync("aria-expanded", "true");
        var navigation = await Page
            .Locator("#shell-navigation-overview, #shell-navigation-administration, #shell-navigation-accounts, #shell-navigation-about")
            .EvaluateAllAsync<string[]>("elements => elements.map(element => element.id)");

        string[] expected = IsMobile
            ? ["shell-navigation-overview", "shell-navigation-administration", "shell-navigation-about"]
            : ["shell-navigation-overview", "shell-navigation-accounts", "shell-navigation-administration", "shell-navigation-about"];
        CollectionAssert.AreEqual(expected, navigation);
        await Expect(Page.Locator("#shell-version")).ToHaveTextAsync($"Version {metadata.GetProperty("version")}");
        await Expect(Page.Locator("#shell-navigation-about")).ToHaveAccessibleNameAsync("About");

        var project = Page.Locator(".application-name");
        await Expect(project).ToHaveAttributeAsync("href", "https://github.com/eG-dev/MONkEY");
        await Expect(project).ToHaveAttributeAsync("target", "_blank");
        await Expect(project).ToHaveAccessibleNameAsync("POCKET MONkEY");

        var originalUrl = Page.Url;

        await Page.Locator("#shell-navigation-about").ClickAsync();

        await Expect(Page.Locator("#about-dialog")).ToBeVisibleAsync();
        Assert.AreEqual(originalUrl, Page.Url);

        await Page.Keyboard.PressAsync("Escape");

        await Expect(Page.Locator("#about-dialog")).Not.ToBeVisibleAsync();
        await Expect(Page.Locator("#shell-navigation-about")).ToBeFocusedAsync();
        await Expect(toggle).ToHaveAttributeAsync("aria-expanded", "true");
        Assert.AreEqual(originalUrl, Page.Url);
    }

    [TestMethod]
    public async Task AboutPreservesPasswordChange()
    {
        var manager = BootstrapManager();

        await LoginAsync(manager);

        var (_, account) = await CreateUserAsync("new-member", "New member", "Member");
        var permanent = CredentialsFor(account.Username);

        await SignInAsync(account);
        await Expect(Page.Locator("#login-change-password-submit")).ToBeEnabledAsync();
        await Page.Locator("#login-current-password").FillAsync(account.Password);
        await Page.Locator("#login-new-password").FillAsync(permanent.Password);
        await Page.Locator("#login-confirm-password").FillAsync(permanent.Password);
        await Page.Locator("#login-about").ClickAsync();

        await Expect(Page.Locator("#about-dialog")).ToHaveAccessibleNameAsync("About");

        await Page.Locator("#about-dialog-close").ClickAsync();

        await Expect(Page.Locator("#login-about")).ToBeFocusedAsync();
        await Expect(Page.Locator("#login-current-password")).ToHaveValueAsync(account.Password);
        await Expect(Page.Locator("#login-new-password")).ToHaveValueAsync(permanent.Password);
        await Expect(Page.Locator("#login-confirm-password")).ToHaveValueAsync(permanent.Password);

        await Page.Locator("#login-change-password-submit").ClickAsync();

        await Expect(Page.Locator("#login-notice")).ToHaveTextAsync("Password changed. Sign in again.");
    }
}
