namespace PocketMonkey.E2E.Shell;

[TestClass]
public sealed class AboutLoadingTests : WorkflowTest
{
    [TestMethod]
    public async Task LicenseOpensSeparatelyWithoutChangingLogin()
    {
        BootstrapManager();

        var license = await Page.APIRequest.GetAsync("/licenses/AGPL-3.0-only.txt");

        Assert.AreEqual(200, license.Status);
        Assert.AreEqual(await File.ReadAllTextAsync(Path.Combine(Containers.Root, "LICENSE")), await license.TextAsync());

        var response = await Page.GotoAsync("/");

        Assert.DoesNotContain("GNU AFFERO GENERAL PUBLIC LICENSE", await response!.TextAsync());
        await Expect(Page.Locator("#login-submit")).ToBeEnabledAsync();
        await Expect(Page.Locator("#about-dialog")).ToHaveCountAsync(0);
        await Page.Locator("#login-username").FillAsync("Unfinished form");

        for (var attempt = 0; attempt < 2; attempt++)
        {
            await Page.Locator("#login-about").ClickAsync();
            await Expect(Page.Locator("#about-dialog")).ToBeVisibleAsync();
            await Expect(Page.Locator("#about-license-text")).ToHaveCountAsync(0);

            var file = await Context.RunAndWaitForPageAsync(() => Page.Locator("#about-license-file").ClickAsync());
            await Expect(file.Locator("body")).ToContainTextAsync("GNU AFFERO GENERAL PUBLIC LICENSE");
            await file.CloseAsync();

            await Page.Locator("#about-dialog-close").ClickAsync();
            await Expect(Page.Locator("#login-about")).ToBeFocusedAsync();
            await Expect(Page.Locator("#login-username")).ToHaveValueAsync("Unfinished form");
        }
    }
}
