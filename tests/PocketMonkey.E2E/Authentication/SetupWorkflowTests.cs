namespace PocketMonkey.E2E.Authentication;

[TestClass]
public sealed class SetupWorkflowTests : WorkflowTest
{
    [TestMethod]
    [TestCategory("Responsive")]
    public async Task CreateFirstManagerAndSignIn()
    {
        var account = CredentialsFor("first-manager");
        var errors = new List<string>();

        Page.PageError += (_, error) => errors.Add(error);
        var response = await Page.GotoAsync("/");
        var html = await response!.TextAsync();

        Assert.Contains("Create the first Manager", html);
        Assert.DoesNotContain(account.Password, html);
        Assert.Contains("no-store", response!.Headers["cache-control"]);
        await Expect(Page.Locator("#setup-submit")).ToBeEnabledAsync();
        await Page.Locator("#setup-submit").ClickAsync();
        await Expect(Page.Locator("#setup-username-error")).ToBeVisibleAsync();
        await Expect(Page.Locator("#setup-username")).ToBeFocusedAsync();

        await Page.Locator("#setup-username").FillAsync(account.Username);
        await Page.Locator("#setup-display-name").FillAsync("First Manager");
        await Page.Locator("#setup-password").FillAsync(account.Password);
        await Page.Locator("#setup-confirmation").FillAsync("Different-Aa1");
        await Page.Locator("#setup-submit").ClickAsync();
        await Expect(Page.Locator("#setup-confirmation-error")).ToBeVisibleAsync();

        await Page.Locator("#login-language-de").ClickAsync();
        await Expect(Page.Locator("#login-title")).ToHaveTextAsync("Ersten Manager erstellen");
        await Expect(Page.Locator("#setup-password")).ToHaveValueAsync(account.Password);
        await Expect(Page.Locator("#setup-confirmation")).ToHaveValueAsync("Different-Aa1");
        await Page.Locator("#login-language-en").ClickAsync();
        await Expect(Page.Locator("#login-title")).ToHaveTextAsync("Create the first Manager");
        await Page.Locator("#setup-confirmation").FillAsync(account.Password);
        await Page.Locator("#setup-submit").ClickAsync();

        await Expect(Page.Locator("#login-notice")).ToHaveTextAsync("Manager created. Please sign in.");
        await Expect(Page.Locator("#login-username")).ToHaveValueAsync(account.Username);
        Assert.AreEqual(401, (await Page.APIRequest.GetAsync("/api/auth/me")).Status);
        await Page.Locator("#login-password").FillAsync(account.Password);
        await Page.Locator("#login-submit").ClickAsync();
        await WaitForShellAsync(Page);
        Assert.AreEqual(200, (await Page.APIRequest.GetAsync("/api/auth/me")).Status);
        Assert.IsEmpty(errors);
    }

    [TestMethod]
    public async Task StaleSetupReturnsToSignIn()
    {
        var account = CredentialsFor("winner");

        await Page.GotoAsync("/");
        await Expect(Page.Locator("#setup-submit")).ToBeEnabledAsync();
        await Page.Locator("#setup-username").FillAsync("other");
        await Page.Locator("#setup-display-name").FillAsync("Other");
        await Page.Locator("#setup-password").FillAsync(account.Password);
        await Page.Locator("#setup-confirmation").FillAsync(account.Password);
        Assert.AreEqual(201, (await WriteAsync("POST", "/api/setup/manager", new
        {
            username = account.Username,
            password = account.Password,
            displayName = "Winner"
        })).Status);
        await Page.Locator("#setup-submit").ClickAsync();

        await Expect(Page.Locator("#login-notice")).ToHaveTextAsync("Setup has already been completed. Please sign in.");
        await Expect(Page.Locator("#login-password")).ToHaveValueAsync("");
        Assert.AreEqual("Manager", (await LoginAsync(account)).GetProperty("role").GetString());
    }

    [TestMethod]
    public async Task RetainInputWhenSetupFails()
    {
        var account = CredentialsFor("retry");

        await Page.GotoAsync("/");
        await Expect(Page.Locator("#setup-submit")).ToBeEnabledAsync();
        await Page.Locator("#setup-username").FillAsync(account.Username);
        await Page.Locator("#setup-display-name").FillAsync("Retry Manager");
        await Page.Locator("#setup-password").FillAsync(account.Password);
        await Page.Locator("#setup-confirmation").FillAsync(account.Password);
        await Page.RouteAsync("**/api/setup/manager", route => route.AbortAsync());
        await Page.Locator("#setup-submit").ClickAsync();

        await Expect(Page.Locator("#setup-error")).ToContainTextAsync("could not be confirmed");
        await Expect(Page.Locator("#setup-password")).ToHaveValueAsync(account.Password);
        await Expect(Page.Locator("#setup-confirmation")).ToHaveValueAsync(account.Password);
        await Page.UnrouteAsync("**/api/setup/manager");
        await Page.Locator("#setup-submit").ClickAsync();
        await Expect(Page.Locator("#login-notice")).ToHaveTextAsync("Manager created. Please sign in.");
    }
}
