using System.Text.RegularExpressions;

namespace PocketMonkey.E2E.Shell;

[TestClass]
public sealed class AboutTests : WorkflowTest
{
    [TestMethod]
    [TestCategory("Responsive")]
    public async Task AboutSupportsKeyboardAndPreservesLogin()
    {
        BootstrapManager();
        var errors = new List<string>();
        var external = new List<string>();
        var unfinished = CredentialsFor("unfinished");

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

        if (IsMobile)
        {
            await Page.SetViewportSizeAsync(320, 740);
        }

        await Page.GotoAsync("/");
        var metadata = await ReadJsonAsync(await Page.APIRequest.GetAsync("/about/build-info.json"));
        await Expect(Page.Locator("#login-version")).ToHaveTextAsync($"Version {metadata.GetProperty("version")}");

        var firstRender = await Page.APIRequest.GetAsync("/");

        Assert.Contains($"Version {metadata.GetProperty("version")}", await firstRender.TextAsync());
        await Expect(Page.Locator("#login-about")).ToBeEnabledAsync();
        await Expect(Page.Locator("#login-about")).ToHaveAccessibleNameAsync("About");
        await Page.Locator("#login-username").FillAsync(unfinished.Username);
        await Page.Locator("#login-password").FillAsync(unfinished.Password);
        await Page.Locator("#login-about").ClickAsync();

        var dialog = Page.Locator("#about-dialog");

        await Expect(dialog).ToBeVisibleAsync();
        await Expect(dialog).ToHaveRoleAsync(AriaRole.Dialog);
        await Expect(dialog).ToHaveAccessibleNameAsync("About");
        await Expect(Page.Locator("#about-version")).ToHaveTextAsync($"Version {metadata.GetProperty("version")}");

        await Expect(Page.Locator("#about-dialog-close")).ToBeFocusedAsync();
        Assert.IsTrue(await dialog.EvaluateAsync<bool>("el => el.offsetWidth <= 560 && el.offsetHeight < innerHeight * 0.9"));
        await CaptureAsync("about-overview.png");
        await Page.Locator("#about-dialog summary").ClickAsync();
        await Expect(Page.Locator("#about-revision")).ToBeVisibleAsync();
        await Page.Locator("#about-dialog-close").FocusAsync();
        if (metadata.GetProperty("revision").ValueKind == JsonValueKind.String)
        {
            await Expect(Page.Locator("#about-revision")).ToContainTextAsync(metadata.GetProperty("revision").GetString()!);
            await Expect(Page.Locator("#about-revision")).ToContainTextAsync(metadata.GetProperty("kind").GetString() == "release" ? "Release" : "Development build");

            if (metadata.GetProperty("dirty").ValueKind == JsonValueKind.True)
            {
                await Expect(Page.Locator("#about-revision")).ToContainTextAsync("uncommitted changes");
                Assert.IsNull(metadata.GetProperty("sourceUrl").GetString());
            }
        }
        else
        {
            await Expect(Page.Locator("#about-revision")).ToHaveTextAsync("Source revision unavailable in this build.");
        }
        await Expect(Page.Locator("#about-dialog-close")).ToBeFocusedAsync();
        await Expect(dialog.GetByRole(AriaRole.Tablist)).ToHaveCountAsync(0);
        var repository = metadata.GetProperty("repositoryUrl").GetString() ?? "https://github.com/eG-dev/MONkEY";
        await Expect(Page.Locator("#about-github")).ToHaveAttributeAsync("href", repository);
        var source = Page.Locator("#about-source");
        if (metadata.GetProperty("sourceUrl").GetString() is string link)
        {
            await Expect(source).ToHaveAttributeAsync("href", link);
        }
        else
        {
            await Expect(source).ToBeVisibleAsync();
        }
        Assert.IsTrue(await dialog.EvaluateAsync<bool>("(element) => element.scrollWidth <= element.clientWidth"));
        Assert.IsTrue(await Page.Locator("#about-product-title").EvaluateAsync<bool>("""
            (element) => {
              const image = element.previousElementSibling;

              return image.complete && image.naturalWidth > 0;
            }
            """));

        await Page.Locator("#login-username").FocusAsync();

        await Expect(Page.Locator("#about-dialog-close")).ToBeFocusedAsync();
        Assert.IsTrue(await dialog.EvaluateAsync<bool>("(element) => element.matches(':modal')"));

        await Expect(Page.Locator("#about-license-file")).ToHaveAttributeAsync("href", "/licenses/AGPL-3.0-only.txt");
        await Expect(Page.Locator("#about-license-file")).ToHaveAttributeAsync("target", "_blank");
        var legal = await Context.RunAndWaitForPageAsync(() => Page.Locator("#about-legal").ClickAsync());
        await ExpectInteractiveMainAsync(legal);
        await Expect(legal.Locator("#about-operator-title")).ToHaveTextAsync("Operator responsibilities");
        await Expect(legal.Locator("#about-warranty-title")).ToHaveTextAsync("Warranty and liability");
        await Expect(legal.Locator("#about-privacy-title")).ToHaveTextAsync("Privacy information");

        var legalDocument = await File.ReadAllTextAsync(Path.Combine(Containers.Root, "docs/terms/self_hosted_legal_information.md"));
        var english = Regex.Match(legalDocument, @"## English\r?\n([\s\S]*?)\r?\n## Deutsch");
        Assert.IsTrue(english.Success);

        var sections = Regex.Split(english.Groups[1].Value, "^### ", RegexOptions.Multiline);
        string[] ids = ["operator", "warranty", "privacy"];

        for (var index = 0; index < ids.Length; index++)
        {
            var sectionId = ids[index];
            var expectedParagraphs = Regex.Split(sections[index + 1].Trim(), @"\r?\n\r?\n")
                .Skip(1)
                .Select(paragraph => Regex.Replace(paragraph.Replace("`", ""), @"\s+", " ").Trim())
                .ToArray();
            var paragraphs = legal.Locator($"#about-{sectionId}-section p");

            await Expect(paragraphs).ToHaveTextAsync(expectedParagraphs);
        }

        await Expect(legal.Locator("#about-legal-review")).ToHaveTextAsync("This general software description is not a complete privacy notice for every deployment.");

        var lastParagraph = legal.Locator("#about-privacy-section p").Last;
        await lastParagraph.ScrollIntoViewIfNeededAsync();

        await Expect(lastParagraph).ToBeInViewportAsync();
        Assert.IsTrue(await legal.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));
        await legal.CloseAsync();

        var inventory = await Context.RunAndWaitForPageAsync(() => Page.Locator("#about-notices").ClickAsync());
        await ExpectInteractiveMainAsync(inventory);
        var noticesResponse = await Page.APIRequest.GetAsync("/about/third-party.json");

        Assert.AreEqual(200, noticesResponse.Status);

        var notices = await ReadJsonAsync(noticesResponse);
        var updated = notices.GetProperty("created").GetDateTimeOffset().UtcDateTime.ToString("d", System.Globalization.CultureInfo.GetCultureInfo("en-US"));
        await Expect(inventory.Locator("#about-snapshot-created")).ToHaveTextAsync($"Updated: {updated}");
        await Expect(inventory.Locator("#about-notices-file")).ToHaveAttributeAsync("href", "/licenses/THIRD-PARTY-NOTICES.txt");
        var entries = notices.GetProperty("entries").EnumerateArray();
        var known = entries.First(entry => entry.GetProperty("version").GetString() != null && entry.GetProperty("licenseExpression").GetString() != null);
        var unknown = entries.First(entry => entry.GetProperty("licenseExpression").GetString() == null);
        var search = inventory.Locator("#about-search");
        var filter = inventory.Locator("#about-license-filter");
        var rows = inventory.GetByTestId(new Regex("^about-component-"));
        await Expect(rows).ToHaveCountAsync(entries.Count());
        await Expect(search).ToBeEditableAsync();
        Assert.IsTrue(await inventory.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));
        await inventory.ScreenshotAsync(new() { Path = Path.Combine(AppContext.BaseDirectory, IsMobile ? "notices-mobile.png" : "notices-desktop.png") });
        await search.FillAsync(known.GetProperty("name").GetString()!.ToUpperInvariant());
        await Expect(rows).Not.ToHaveCountAsync(entries.Count());
        var match = inventory.GetByTestId($"about-component-{IdOf(known)}");
        await Expect(match).ToContainTextAsync(known.GetProperty("version").GetString()!);
        await Expect(match).ToContainTextAsync(known.GetProperty("licenseExpression").GetString()!);
        await filter.SelectOptionAsync("Unknown license");
        await Expect(match).ToHaveCountAsync(0);
        await search.FillAsync(unknown.GetProperty("name").GetString()!);
        await Expect(inventory.GetByTestId($"about-component-{IdOf(unknown)}")).ToContainTextAsync("Unknown license");
        await search.FillAsync("no-such-component");
        await Expect(inventory.Locator("#about-no-results")).ToHaveTextAsync("No matching components.");
        await inventory.CloseAsync();

        await Page.BringToFrontAsync();
        await Page.Keyboard.PressAsync("Escape");

        await Expect(dialog).Not.ToBeVisibleAsync();
        await Expect(Page.Locator("#login-about")).ToBeFocusedAsync();
        await Expect(Page.Locator("#login-username")).ToHaveValueAsync(unfinished.Username);
        await Expect(Page.Locator("#login-password")).ToHaveValueAsync(unfinished.Password);

        await Page.Locator("#login-about").ClickAsync();

        await Expect(Page.Locator("#about-revision")).ToBeHiddenAsync();
        await Page.Locator("#about-dialog-close").ClickAsync();

        await Expect(dialog).Not.ToBeVisibleAsync();
        await Expect(Page.Locator("#login-about")).ToBeFocusedAsync();
        Assert.IsEmpty(errors);
        Assert.IsEmpty(external);
    }

    private static async Task ExpectInteractiveMainAsync(IPage page)
    {
        // These standalone pages have no shell toggle. Blazor replaces the inert prerendered content.
        await Expect(page.Locator("main:not([inert] *)")).ToBeVisibleAsync();
        await Expect(page.GetByRole(AriaRole.Main)).ToBeVisibleAsync();
    }
}
