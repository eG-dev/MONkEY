using System.Globalization;

namespace PocketMonkey.E2E;

public abstract class WorkflowTest : BrowserTest
{
    protected static string IdOf(JsonElement record) => record.GetProperty("id").GetString()!;

    protected async Task<JsonElement> GetJsonAsync(string path)
    {
        return await ReadJsonAsync(await Request.GetAsync(path));
    }

    protected static async Task<JsonElement> ReadJsonAsync(IAPIResponse response)
    {
        return await response.JsonAsync() ?? throw new InvalidDataException($"Missing JSON from {response.Url}.");
    }

    protected async Task<JsonElement> CreateAccountAsync(string name, IPage? page = null)
    {
        var response = await WriteAsync("POST", "/api/accounts", new { name }, page);

        Assert.AreEqual(201, response.Status);

        return await ReadJsonAsync(response);
    }

    protected async Task PostOpeningAsync(JsonElement account, string amount)
    {
        var response = await WriteAsync("POST", $"/api/accounts/{IdOf(account)}/opening", new
        {
            amount,
            idempotencyKey = Guid.NewGuid().ToString()
        });

        Assert.AreEqual(200, response.Status);
    }

    protected async Task<Credentials> CreateReaderAsync()
    {
        var accounts = await GetJsonAsync("/api/accounts");
        var ids = accounts.EnumerateArray().Select(IdOf).ToArray();

        return await CreateMemberAsync(ids);
    }

    protected async Task<Credentials> CreateMemberAsync(string[]? accountIds = null, IPage? page = null)
    {
        var permanent = CredentialsFor("reader");
        var (profile, temporary) = await CreateUserAsync(permanent.Username, "Reader", "Member", page);

        if (accountIds is { Length: > 0 })
        {
            var id = IdOf(profile);
            var assigned = await WriteAsync("PUT", $"/api/users/{id}/account-assignments", new { accountIds }, page);

            Assert.AreEqual(200, assigned.Status);
        }

        await WriteAsync("POST", "/api/auth/logout", new { }, page);
        await LoginAsync(temporary, page);

        var changed = await WriteAsync("POST", "/api/auth/password", new
        {
            currentPassword = temporary.Password,
            newPassword = permanent.Password
        }, page);

        Assert.AreEqual(204, changed.Status);
        await LoginAsync(permanent, page);

        return permanent;
    }

    protected static string MonthName(string month, bool includeYear = true)
    {
        return DateTime.ParseExact(month, "yyyy-MM", CultureInfo.InvariantCulture)
            .ToString(includeYear ? "MMMM yyyy" : "MMMM", CultureInfo.GetCultureInfo("en-US"));
    }

    protected static async Task EventuallyAsync<T>(Func<Task<T>> read, T expected)
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(15));
        using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(200));
        var actual = await read();

        while (!EqualityComparer<T>.Default.Equals(actual, expected))
        {
            if (timeout.IsCancellationRequested)
            {
                Assert.AreEqual(expected, actual);
            }

            await timer.WaitForNextTickAsync();
            actual = await read();
        }
    }

    protected static async Task ExpectRowMenuAlignedAsync(ILocator trigger)
    {
        await Expect(trigger.Locator("..").Locator(".row-actions-menu")).ToBeInViewportAsync(new() { Ratio = 1 });
        Assert.IsTrue(await trigger.EvaluateAsync<bool>("""
            button => {
              const anchor = button.getBoundingClientRect();
              const menu = button.nextElementSibling.getBoundingClientRect();
              return Math.abs(menu.right - anchor.right) < 2 &&
                Math.min(Math.abs(menu.top - anchor.bottom), Math.abs(menu.bottom - anchor.top)) < 10;
            }
            """), "The menu should open next to its row's action button.");
    }

    protected async Task ResizeShellAsync(int width, int height)
    {
        await Page.SetViewportSizeAsync(width, height);
        await Expect(Page.Locator("#shell-navigation-toggle")).ToHaveAttributeAsync("aria-expanded", width >= 1440 ? "true" : "false");
    }

    protected async Task CaptureAsync(string name, IPage? page = null)
    {
        var path = Path.Combine(TestContext.TestRunDirectory!, $"{Guid.NewGuid():N}-{Path.GetFileNameWithoutExtension(name)}.png");
        await (page ?? Page).ScreenshotAsync(new() { Path = path, FullPage = true });
        TestContext.AddResultFile(path);
    }

    protected static async Task ExpectFeedbackAlignedAsync(ILocator feedback)
    {
        var layout = await feedback.EvaluateAsync<double[]>("""
            async element => {
                await document.fonts.ready;
                const icon = element.querySelector('.icon');
                const body = element.querySelector('.message-body') ?? element;
                const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
                let text = walker.nextNode();
                while (text && !text.textContent?.trim()) {
                    text = walker.nextNode();
                }

                const range = document.createRange();
                range.selectNodeContents(text);
                const firstLine = range.getClientRects()[0];
                const bounds = icon.getBoundingClientRect();
                return [
                    Math.abs(bounds.top + bounds.height / 2 - firstLine.top - firstLine.height / 2),
                    firstLine.left - bounds.right
                ];
            }
            """);

        Assert.IsLessThanOrEqualTo(1d, layout[0]);
        Assert.IsGreaterThanOrEqualTo(4d, layout[1]);
    }
}
