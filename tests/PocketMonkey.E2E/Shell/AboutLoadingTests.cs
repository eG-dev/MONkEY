namespace PocketMonkey.E2E.Shell;

[TestClass]
public sealed class AboutLoadingTests : WorkflowTest
{
    [TestMethod]
    public async Task LicenseAvailableWithoutStandaloneFile()
    {
        BootstrapManager();

        var license = await Page.APIRequest.GetAsync("/licenses/AGPL-3.0-only.txt");

        Assert.AreEqual(200, license.Status);
        await Page.RouteAsync("**/licenses/AGPL-3.0-only.txt", route => route.AbortAsync("failed"));

        var response = await Page.GotoAsync("/");

        Assert.DoesNotContain("GNU AFFERO GENERAL PUBLIC LICENSE", await response!.TextAsync());
        await Expect(Page.Locator("#about-dialog")).ToHaveCountAsync(0);
        await Page.Locator("#login-username").FillAsync("Unfinished form");

        for (var attempt = 0; attempt < 2; attempt++)
        {
            await Page.Locator("#login-about").ClickAsync();
            await Expect(Page.Locator("#about-dialog")).ToBeVisibleAsync();
            await Expect(Page.Locator("#about-license-text")).ToHaveCountAsync(0);

            await Page.Locator("#about-tab-license").ClickAsync();
            await Expect(Page.Locator("#about-license-text")).ToBeVisibleAsync();
            Assert.AreEqual(await license.TextAsync(), await Page.Locator("#about-license-text").TextContentAsync());

            await Page.Locator("#about-dialog-close").ClickAsync();
            await Expect(Page.Locator("#login-about")).ToBeFocusedAsync();
            await Expect(Page.Locator("#login-username")).ToHaveValueAsync("Unfinished form");
        }
    }
}
