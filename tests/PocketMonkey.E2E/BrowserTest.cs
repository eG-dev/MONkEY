global using static Microsoft.Playwright.Assertions;

[assembly: Parallelize(Workers = 2, Scope = ExecutionScope.ClassLevel)]

namespace PocketMonkey.E2E;

[TestClass]
public abstract class BrowserTest
{
    private readonly AppInstance instance = new();

    public TestContext TestContext { get; set; } = null!;
    protected IPlaywright Playwright { get; private set; } = null!;
    protected IBrowser Browser { get; private set; } = null!;
    protected virtual string Currency => "EUR";
    protected virtual int? RetentionMonths => null;
    protected virtual string? FinancialSnapshot => null;
    protected virtual string Locale => "en-US";
    protected bool IsMobile => Environment.GetEnvironmentVariable("MONKEY_MOBILE") == "1";
    protected string Origin => instance.Origin;
    protected string Container => instance.Container;
    protected string Volume => instance.Volume;
    protected static string Image => Containers.Image;
    protected IPage Page { get; private set; } = null!;
    protected IBrowserContext Context => Page.Context;
    protected IAPIRequestContext Request { get; private set; } = null!;

    [TestInitialize]
    public async Task InitializeBrowserAsync()
    {
        await instance.InitializeAsync(Currency, RetentionMonths, Locale, FinancialSnapshot);
        Playwright = await Microsoft.Playwright.Playwright.CreateAsync();
        var browserEndpoint = Environment.GetEnvironmentVariable("MONKEY_BROWSER_ENDPOINT");
        Browser = string.IsNullOrWhiteSpace(browserEndpoint)
            ? await Playwright.Chromium.LaunchAsync()
            : await Playwright.Chromium.ConnectAsync(browserEndpoint, new() { ExposeNetwork = "<loopback>" });
        SetDefaultExpectTimeout(10000);

        Request = await Playwright.APIRequest.NewContextAsync(new()
        {
            BaseURL = Origin,
            IgnoreHTTPSErrors = true,
            ExtraHTTPHeaders = new Dictionary<string, string> { ["Accept-Language"] = Locale }
        });
        Page = await NewPageAsync();
        await Context.Tracing.StartAsync(new() { Screenshots = true, Snapshots = true });
    }

    protected async Task<IPage> NewPageAsync()
    {
        var options = IsMobile
            ? Playwright.Devices["Pixel 8"]
            : new BrowserNewContextOptions { ViewportSize = new() { Width = 1440, Height = 900 } };

        options.BaseURL = Origin;
        options.IgnoreHTTPSErrors = true;
        options.Locale = Locale;
        options.ExtraHTTPHeaders = new Dictionary<string, string> { ["Accept-Language"] = Locale };

        var context = await Browser.NewContextAsync(options);

        return await context.NewPageAsync();
    }

    [TestCleanup]
    public async Task CleanupBrowserAsync()
    {
        try
        {
            if (Page != null && !Page.IsClosed && TestContext.CurrentTestOutcome == UnitTestOutcome.Failed)
            {
                var prefix = Path.Combine(TestContext.TestResultsDirectory!, $"{TestContext.TestName}-{Guid.NewGuid():N}");
                Directory.CreateDirectory(TestContext.TestResultsDirectory!);
                await Page.ScreenshotAsync(new() { Path = prefix + ".png", Timeout = 5000 });
                TestContext.AddResultFile(prefix + ".png");
                await Context.Tracing.StopAsync(new() { Path = prefix + ".zip" });
                TestContext.AddResultFile(prefix + ".zip");
            }
        }
        finally
        {
            try
            {
                if (Request != null)
                {
                    await Request.DisposeAsync();
                }

                if (Browser != null)
                {
                    await Browser.CloseAsync();
                }
            }
            finally
            {
                Playwright?.Dispose();
                await instance.DisposeAsync();
            }
        }
    }

    protected static string Docker(params string[] args) => Containers.Docker(args);
    protected string Probe(params string[] args) => instance.Probe(args);
    protected Task StartAsync() => instance.StartAsync();
    protected Task RestartAsync() => instance.StartAsync(restart: true);
    protected Task WithWriteFailureAsync(string operation, Func<Task> action) => instance.WithWriteFailureAsync(operation, action);
    protected Credentials BootstrapManager() => instance.BootstrapManager();
    protected void RecoverManager(Credentials temporary) => instance.Operator("recover-manager", temporary).EnsureSuccess();
    protected static Credentials CredentialsFor(string username = "manager") => Credentials.Create(username);

    protected async Task<IAPIResponse> WriteAsync(string method, string path, object data, IPage? page = null)
    {
        var client = page?.APIRequest ?? Request;
        var response = await client.GetAsync("/api/auth/csrf");
        Assert.AreEqual(200, response.Status);

        var token = (await response.JsonAsync())!.Value.GetProperty("token").GetString()!;

        return await client.FetchAsync(path, new()
        {
            Method = method,
            DataObject = data,
            Headers = new Dictionary<string, string> { ["X-Monkey-CSRF"] = token }
        });
    }

    protected async Task<JsonElement> LoginAsync(Credentials account, IPage? page = null)
    {
        var response = await WriteAsync("POST", "/api/auth/login", account, page);
        Assert.AreEqual(200, response.Status);

        var profile = (await response.JsonAsync())!.Value;

        if (await SetEnglishAsync(profile, page))
        {
            var updated = await (page?.APIRequest ?? Request).GetAsync("/api/auth/me");

            return (await updated.JsonAsync())!.Value;
        }

        return profile;
    }

    private async Task<bool> SetEnglishAsync(JsonElement profile, IPage? page)
    {
        if (profile.GetProperty("mustChangePassword").GetBoolean() || profile.GetProperty("language").GetString() == "en")
        {
            return false;
        }

        var response = await WriteAsync("PUT", "/api/auth/language", new { language = "en" }, page);
        Assert.AreEqual(204, response.Status);

        return true;
    }

    protected async Task<(JsonElement Profile, Credentials Account)> CreateUserAsync(
        string username, string displayName, string role, IPage? page = null)
    {
        var response = await WriteAsync("POST", "/api/users", new { username, displayName, role }, page);
        Assert.AreEqual(201, response.Status);
        var created = (await response.JsonAsync())!.Value;

        return (created.GetProperty("user"), new Credentials(username, created.GetProperty("temporaryPassword").GetString()!));
    }

    protected async Task<IResponse?> GoToShellAsync(string path, IPage? page = null)
    {
        page ??= Page;
        var response = await page.GotoAsync(path);
        await WaitForShellAsync(page);

        return response;
    }

    protected async Task<IResponse?> ReloadShellAsync(IPage? page = null)
    {
        page ??= Page;
        var response = await page.ReloadAsync();
        await WaitForShellAsync(page);

        return response;
    }

    // The shell is already present during prerendering. Its toggle waits for interactive layout.
    protected static Task WaitForShellAsync(IPage page) =>
        Expect(page.Locator("#shell-navigation-toggle")).ToBeEnabledAsync();

    protected async Task SubmitLoginAsync(Credentials account, string path = "/", IPage? page = null)
    {
        page ??= Page;
        await page.GotoAsync(path);
        await Expect(page.Locator("#login-submit")).ToBeEnabledAsync();
        await page.Locator("#login-username").FillAsync(account.Username);
        await page.Locator("#login-password").FillAsync(account.Password);
        await page.Locator("#login-submit").ClickAsync();
    }

    protected async Task SignInAsync(Credentials account, string path = "/", IPage? page = null)
    {
        page ??= Page;
        await SubmitLoginAsync(account, path, page);
        await Expect(page.Locator("#shell-navigation-toggle, #login-change-password-submit")).ToBeEnabledAsync();

        var response = await page.APIRequest.GetAsync("/api/auth/me");

        if (await SetEnglishAsync((await response.JsonAsync())!.Value, page))
        {
            await ReloadShellAsync(page);
        }
    }
}
