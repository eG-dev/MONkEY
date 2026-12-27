namespace PocketMonkey.E2E.Shell;

[TestClass]
public sealed class SetupRenderingTests : WorkflowTest
{
    [TestMethod]
    [TestCategory("Responsive")]
    public async Task GermanSetupHydratesWithoutOverflow()
    {
        var errors = new List<string>();

        Page.PageError += (_, error) => errors.Add(error);
        await Page.Context.AddCookiesAsync([new Cookie { Name = "monkey-language", Value = "de", Url = Origin }]);
        await Page.EmulateMediaAsync(new() { ColorScheme = ColorScheme.Dark });

        if (IsMobile)
        {
            await Page.SetViewportSizeAsync(360, 800);
        }

        var response = await Page.GotoAsync("/");
        var html = await response!.TextAsync();

        Assert.Contains("lang=\"de\"", html);
        Assert.Contains("Ersten Manager erstellen", html);
        await Expect(Page.Locator("#login-title")).ToHaveTextAsync("Ersten Manager erstellen");
        await Expect(Page.Locator("#setup-submit")).ToBeEnabledAsync();
        await Expect(Page.Locator("html")).ToHaveAttributeAsync("data-theme", "dark");
        await Page.Keyboard.PressAsync("Tab");
        await Expect(Page.Locator("#login-language-de")).ToBeFocusedAsync();
        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));
        Assert.IsEmpty(errors);
        await CaptureAsync("setup.png");
    }
}
