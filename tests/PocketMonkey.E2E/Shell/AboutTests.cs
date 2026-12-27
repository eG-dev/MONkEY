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
        await Expect(Page.Locator("#about-tab-overview")).ToHaveAccessibleNameAsync("Overview");
        await Expect(Page.Locator("#about-tab-license")).ToHaveAccessibleNameAsync("Project license");
        await Expect(Page.Locator("#about-tab-notices")).ToHaveAccessibleNameAsync("Third-party notices");
        await Expect(Page.Locator("#about-tab-legal")).ToHaveAccessibleNameAsync("Legal information");
        await Expect(Page.Locator("#about-tab-overview")).ToHaveAttributeAsync("aria-selected", "true");
        foreach (var (selector, key) in new[] { ("#about-github", "repositoryUrl"), ("#about-source", "sourceUrl") })
        {
            if (metadata.GetProperty(key).GetString() is string link)
            {
                await Expect(Page.Locator(selector)).ToHaveAttributeAsync("href", link);
            }
            else
            {
                await Expect(Page.Locator(selector)).ToHaveAttributeAsync("aria-disabled", "true");
            }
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

        await Page.Locator("#about-tab-overview").FocusAsync();
        await Page.Keyboard.PressAsync("End");

        await Expect(Page.Locator("#about-tab-legal")).ToBeFocusedAsync();
        await Expect(Page.Locator("#about-panel-legal")).ToBeVisibleAsync();
        await Expect(Page.Locator("#about-operator-title")).ToHaveTextAsync("Operator responsibilities");
        await Expect(Page.Locator("#about-warranty-title")).ToHaveTextAsync("Warranty and liability");
        await Expect(Page.Locator("#about-privacy-title")).ToHaveTextAsync("Privacy information");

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
            var paragraphs = Page.Locator($"#about-{sectionId}-section p");

            await Expect(paragraphs).ToHaveTextAsync(expectedParagraphs);
        }

        await Expect(Page.Locator("#about-legal-review")).ToHaveTextAsync("This general software description is not a complete privacy notice for every deployment.");

        await Page.Locator("#about-privacy-section p").Last.ScrollIntoViewIfNeededAsync();

        await Expect(dialog.GetByRole(AriaRole.Tablist)).ToBeInViewportAsync();
        Assert.IsTrue(await dialog.EvaluateAsync<bool>("(element) => element.scrollWidth <= element.clientWidth"));

        await Page.Keyboard.PressAsync("ArrowRight");

        await Expect(Page.Locator("#about-tab-overview")).ToBeFocusedAsync();

        await Page.Keyboard.PressAsync("ArrowRight");

        await Expect(Page.Locator("#about-tab-license")).ToBeFocusedAsync();
        await Expect(Page.Locator("#about-panel-license")).ToBeVisibleAsync();
        await Expect(Page.Locator("#about-license-text")).ToBeVisibleAsync();
        await Expect(Page.Locator("#about-project-license-toggle")).ToHaveCountAsync(0);

        await Page.Keyboard.PressAsync("ArrowRight");

        await Expect(Page.Locator("#about-tab-notices")).ToBeFocusedAsync();
        await Expect(Page.Locator("#about-panel-notices")).ToBeVisibleAsync();
        var noticesResponse = await Page.APIRequest.GetAsync("/about/third-party.json");

        Assert.AreEqual(200, noticesResponse.Status);

        var notices = await ReadJsonAsync(noticesResponse);
        await Expect(Page.Locator("#about-snapshot-created")).ToHaveTextAsync($"Updated: {notices.GetProperty("created").GetDateTimeOffset().UtcDateTime:MM\\/dd\\/yyyy}");
        await Expect(Page.Locator("#about-inventory-review")).ToHaveCountAsync(0);
        await Expect(Page.Locator("#about-notices-file")).ToHaveAttributeAsync("href", "/licenses/THIRD-PARTY-NOTICES.txt");

        var entries = notices.GetProperty("entries").EnumerateArray();
        var known = entries.First(entry => entry.GetProperty("version").GetString() != null && entry.GetProperty("licenseExpression").GetString() != null);
        var unknown = entries.First(entry => entry.GetProperty("licenseExpression").GetString() == null);

        await Page.Locator("#about-search").FillAsync(known.GetProperty("name").GetString()!.ToUpperInvariant());
        await Expect(Page.GetByTestId($"about-component-{IdOf(known)}")).ToContainTextAsync($"{known.GetProperty("version")} · {known.GetProperty("licenseExpression")}");
        await Page.Locator("#about-search").FillAsync(unknown.GetProperty("name").GetString()!);
        await Expect(Page.GetByTestId($"about-component-{IdOf(unknown)}")).ToContainTextAsync("Unknown license");
        await Page.Locator("#about-tab-license").ClickAsync();
        await Page.Locator("#about-tab-notices").ClickAsync();
        await Expect(Page.Locator("#about-search")).ToHaveValueAsync(unknown.GetProperty("name").GetString()!);
        await Page.Locator("#about-search").FillAsync("no-such-component");
        await Expect(Page.Locator("#about-no-results")).ToHaveTextAsync("No matching components.");

        await Page.Locator("#about-tab-notices").FocusAsync();
        await Page.Keyboard.PressAsync("Home");
        await Page.Keyboard.PressAsync("ArrowRight");

        await Expect(Page.Locator("#about-tab-license")).ToBeFocusedAsync();
        await Expect(Page.Locator("#about-panel-license")).ToBeVisibleAsync();
        await Expect(Page.Locator("#about-license-text")).ToBeVisibleAsync();

        var license = await File.ReadAllTextAsync(Path.Combine(Containers.Root, "LICENSE"));

        Assert.AreEqual(license, await Page.Locator("#about-license-text").TextContentAsync());

        await Expect(Page.Locator("#about-license-file")).ToHaveAccessibleNameAsync("Open full license file");

        await Page.Locator("#about-license-text").FocusAsync();
        await Page.Keyboard.PressAsync("Control+End");
        await Expect(Page.Locator("#about-dialog-close")).ToBeInViewportAsync();
        await Expect(dialog.GetByRole(AriaRole.Tablist)).ToBeInViewportAsync();

        await Page.Keyboard.PressAsync("Escape");

        await Expect(dialog).Not.ToBeVisibleAsync();
        await Expect(Page.Locator("#login-about")).ToBeFocusedAsync();
        await Expect(Page.Locator("#login-username")).ToHaveValueAsync(unfinished.Username);
        await Expect(Page.Locator("#login-password")).ToHaveValueAsync(unfinished.Password);

        await Page.Locator("#login-about").ClickAsync();

        await Expect(Page.Locator("#about-tab-overview")).ToHaveAttributeAsync("aria-selected", "true");
        await Page.Locator("#about-tab-notices").ClickAsync();
        await Expect(Page.Locator("#about-search")).ToHaveValueAsync("");

        await Expect(Page.GetByTestId($"about-component-{IdOf(known)}")).ToBeVisibleAsync();

        await Page.Locator("#about-dialog-close").ClickAsync();

        await Expect(dialog).Not.ToBeVisibleAsync();
        await Expect(Page.Locator("#login-about")).ToBeFocusedAsync();
        Assert.IsEmpty(errors);
        Assert.IsEmpty(external);
    }
}
