namespace PocketMonkey.E2E.Shell;

[TestClass]
public sealed class RenderingTests : WorkflowTest
{
    [TestMethod]
    [TestCategory("Smoke")]
    public async Task GermanFirstRenderHydrates()
    {
        BootstrapManager();
        var errors = new List<string>();

        Page.PageError += (_, error) => errors.Add(error);
        await Page.Context.AddCookiesAsync([new Cookie { Name = "monkey-language", Value = "de", Url = Origin }]);

        var response = await Page.GotoAsync("/");

        Assert.IsNotNull(response);
        Assert.AreEqual(200, response.Status);

        var html = await response.TextAsync();

        Assert.Contains("lang=\"de\"", html);
        Assert.Contains("Anmelden", html);
        await Expect(Page.Locator("html")).ToHaveAttributeAsync("lang", "de");
        await Expect(Page.Locator("#login-title")).ToHaveTextAsync("Anmelden");
        await Expect(Page.Locator("#login-submit")).ToBeEnabledAsync();
        await Expect(Page.Locator("#login-language-de")).ToHaveAccessibleNameAsync("Deutsch");
        await Expect(Page.Locator("#login-language-de")).ToHaveAttributeAsync("aria-pressed", "true");
        Assert.IsEmpty(errors);
    }

    [TestMethod]
    [TestCategory("Smoke")]
    public async Task EnglishSignInIsPrivate()
    {
        BootstrapManager();
        var english = await Request.GetAsync("/");

        Assert.AreEqual(200, english.Status);

        Assert.Contains("lang=\"en\"", await english.TextAsync());
        Assert.Contains("Sign in", await english.TextAsync());

        Assert.Contains("no-store", english.Headers["cache-control"]);
        Assert.DoesNotContain("http://127.0.0.1:5080", await english.TextAsync());
    }
}
