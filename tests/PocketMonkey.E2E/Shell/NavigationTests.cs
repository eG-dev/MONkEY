namespace PocketMonkey.E2E.Shell;

[TestClass]
public sealed class NavigationTests : WorkflowTest
{
    [TestMethod]
    public async Task SidebarTracksPageAndViewport()
    {
        await SignInAsync(BootstrapManager());

        var drawer = Page.Locator("#shell-navigation");
        var toggle = Page.Locator("#shell-navigation-toggle");
        var overview = drawer.GetByRole(AriaRole.Link, new() { Name = "Overview" });
        var accounts = drawer.GetByRole(AriaRole.Link, new() { Name = "Accounts" });

        await Expect(overview).ToHaveAttributeAsync("aria-current", "page");
        await accounts.ClickAsync();
        await Expect(Page.Locator("#accounts-title")).ToBeVisibleAsync();
        await Expect(accounts).ToHaveAttributeAsync("aria-current", "page");
        await overview.ClickAsync();
        await Expect(Page.Locator("#overview-title")).ToBeVisibleAsync();

        await Page.SetViewportSizeAsync(375, 720);
        await Expect(drawer).ToBeHiddenAsync();
        await toggle.ClickAsync();
        await accounts.PressAsync("Escape");
        await Expect(drawer).ToBeHiddenAsync();
        await Expect(toggle).ToBeFocusedAsync();

        await toggle.ClickAsync();
        await accounts.ClickAsync();
        await Expect(drawer).ToBeHiddenAsync();
        await Expect(Page.Locator("#accounts-title")).ToBeVisibleAsync();

        await Page.SetViewportSizeAsync(1440, 900);
        await Expect(accounts).ToBeVisibleAsync();
    }
}
