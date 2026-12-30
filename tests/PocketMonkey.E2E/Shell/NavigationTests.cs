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

        Task<double> TitleTopAsync() => Page.Locator(".page-header > .page-title").EvaluateAsync<double>("""
            title => {
                const range = document.createRange();
                range.selectNodeContents(title);
                return range.getBoundingClientRect().top;
            }
            """);

        await Expect(overview).ToHaveAttributeAsync("aria-current", "page");
        var desktopTop = await TitleTopAsync();
        await accounts.ClickAsync();
        await Expect(Page.Locator("#accounts-title")).ToBeVisibleAsync();
        Assert.AreEqual(desktopTop, await TitleTopAsync());
        await Expect(accounts).ToHaveAttributeAsync("aria-current", "page");
        await drawer.Locator("#shell-navigation-administration").ClickAsync();
        await Expect(Page.Locator("#administration-title")).ToBeVisibleAsync();
        Assert.AreEqual(desktopTop, await TitleTopAsync());
        await overview.ClickAsync();
        await Expect(Page.Locator("#overview-title")).ToBeVisibleAsync();

        await ResizeShellAsync(375, 720);
        await Expect(drawer).ToBeHiddenAsync();
        var mobileTop = await TitleTopAsync();
        await toggle.ClickAsync();
        await Expect(drawer).ToBeVisibleAsync();
        await accounts.PressAsync("Escape");
        await Expect(drawer).ToBeHiddenAsync();
        await Expect(toggle).ToBeFocusedAsync();

        await toggle.ClickAsync();
        await accounts.ClickAsync();
        await Expect(drawer).ToBeHiddenAsync();
        await Expect(Page.Locator("#accounts-title")).ToBeVisibleAsync();
        Assert.AreEqual(mobileTop, await TitleTopAsync());

        await ResizeShellAsync(1440, 900);
        await Expect(accounts).ToBeVisibleAsync();
    }
}
