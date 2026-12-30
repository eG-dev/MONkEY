namespace PocketMonkey.E2E.Shell;

[TestClass]
public sealed class AssetsTests : WorkflowTest
{
    [TestMethod]
    [TestCategory("Responsive")]
    public async Task ReloadHydratedShellUsingLocalAssets()
    {
        BootstrapManager();
        var errors = new List<string>();
        var external = new List<string>();

        Page.PageError += (_, error) => errors.Add(error);
        await Page.RouteAsync("**/*", route =>
        {
            if (new Uri(route.Request.Url).GetLeftPart(UriPartial.Authority) != Origin)
            {
                external.Add(route.Request.Url);
                return route.AbortAsync();
            }

            return route.ContinueAsync();
        });

        await Page.GotoAsync("/");

        await Expect(Page.GetByRole(AriaRole.Img, new() { Name = "POCKET MONkEY" })).ToBeVisibleAsync();
        await Expect(Page.Locator("#login-title")).ToHaveTextAsync("Sign in");
        await Expect(Page.Locator("#login-title")).ToHaveRoleAsync(AriaRole.Heading);
        await Expect(Page.GetByTestId("sample-id")).ToHaveCountAsync(0);

        await Expect(Page.Locator("#login-language-en")).ToBeEnabledAsync();
        await Expect(Page.Locator("#login-language-en")).ToHaveAccessibleNameAsync("English");
        await Expect(Page.Locator("#login-language-en")).ToHaveAttributeAsync("aria-pressed", "true");

        await Page.ReloadAsync();

        await Expect(Page.Locator("#login-submit")).ToBeEnabledAsync();
        await Expect(Page.Locator("#login-title")).ToHaveTextAsync("Sign in");

        await Expect(Page.Locator("link[rel=\"icon\"]")).ToHaveAttributeAsync("type", "image/png");
        await Expect(Page.Locator("link[rel=\"icon\"]")).ToHaveAttributeAsync("href", "favicon.png");

        Assert.IsTrue(await Page.EvaluateAsync<bool>("""
            async () => {
              await document.fonts.ready;

              const families = [...document.fonts].filter((font) => font.status === 'loaded').map((font) => font.family.replaceAll('"', ''));

              return families.includes('Roboto');
            }
            """));

        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));

        Assert.IsEmpty(errors);
        Assert.IsEmpty(external);

        await CaptureAsync("shell.png");
    }

    [TestMethod]
    public async Task ServeLocalAssetsAndRejectUnknownApiRoutes()
    {
        var missing = await Request.GetAsync("/api/not-found");
        var write = await Request.PostAsync("/api/unsupported");
        var file = await Request.GetAsync("/api/unsupported/file");
        var font = await Request.GetAsync("/assets/lucide/lucide.woff2");
        var styles = await Request.GetAsync("/css/app.css");
        var favicon = await Request.GetAsync("/favicon.png");
        var roboto = await Request.GetAsync("/fonts/roboto/Roboto-Regular.woff2");
        var logo = await Request.GetAsync("/images/monkey.png");

        Assert.AreEqual(404, missing.Status);
        Assert.AreEqual(404, write.Status);

        Assert.AreEqual(404, file.Status);
        Assert.AreEqual(404, (await Request.GetAsync("/api/unsupported")).Status);

        Assert.AreEqual(200, styles.Status);
        Assert.Contains("text/css", styles.Headers["content-type"]);

        Assert.AreEqual(200, font.Status);

        Assert.AreEqual(200, roboto.Status);
        Assert.AreEqual("wOF2", System.Text.Encoding.ASCII.GetString(await roboto.BodyAsync(), 0, 4));

        Assert.AreEqual(200, logo.Status);
        Assert.Contains("image/png", logo.Headers["content-type"]);

        Assert.AreEqual(200, favicon.Status);
        Assert.Contains("image/png", favicon.Headers["content-type"]);
        CollectionAssert.AreEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }, (await favicon.BodyAsync())[..8]);
    }
}
