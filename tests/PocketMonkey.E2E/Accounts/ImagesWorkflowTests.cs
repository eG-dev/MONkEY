namespace PocketMonkey.E2E.Accounts;

[TestClass]
public sealed class ImagesWorkflowTests : WorkflowTest
{
    [TestMethod]
    public async Task PrivateImagesEnforceLimitsAccessAndPersistence()
    {
        await Page.GotoAsync("/");
        var png = await PictureAsync(Page);
        var manager = BootstrapManager();
        await LoginAsync(manager);
        var account = await CreateAccountAsync("Private images");
        var path = $"/api/accounts/{IdOf(account)}/image";

        async Task<IAPIResponse> UploadAsync(byte[] bytes, string type = "image/png", bool csrf = true)
        {
            var headers = new Dictionary<string, string> { ["Content-Type"] = type };
            if (csrf)
            {
                headers["X-Monkey-CSRF"] = (await GetJsonAsync("/api/auth/csrf")).GetProperty("token").GetString()!;
            }

            return await Request.PutAsync(path, new() { DataByte = bytes, Headers = headers });
        }

        async Task RejectAsync(byte[] bytes, string code, string type = "image/png")
        {
            var response = await UploadAsync(bytes, type);
            Assert.AreEqual(400, response.Status);
            Assert.AreEqual(code, (await ReadJsonAsync(response)).GetProperty("code").GetString());
        }

        Assert.AreEqual(404, (await Request.GetAsync(path)).Status);
        Assert.AreEqual(400, (await UploadAsync(png, csrf: false)).Status);
        var oversized = await UploadAsync(new byte[20 * 1024 * 1024 + 1]);
        Assert.AreEqual(413, oversized.Status);
        Assert.AreEqual("image_too_large", (await ReadJsonAsync(oversized)).GetProperty("code").GetString());
        await RejectAsync(await PictureAsync(Page, 513, 1), "image_dimensions");
        await RejectAsync(await PictureAsync(Page, 1, 513), "image_dimensions");
        await RejectAsync(png, "invalid_image", "image/jpeg");
        await RejectAsync(await PictureAsync(Page, 200, 100, "image/jpeg"), "invalid_image", "image/jpeg");
        await RejectAsync(await PictureAsync(Page, 200, 100, "image/webp"), "invalid_image", "image/webp");
        Assert.AreEqual(204, (await UploadAsync(png)).Status);
        var stored = await Request.GetAsync(path);
        Assert.AreEqual(200, stored.Status);
        Assert.Contains("image/png", stored.Headers["content-type"]);
        Assert.Contains("no-store", stored.Headers["cache-control"]);
        Assert.AreEqual("nosniff", stored.Headers["x-content-type-options"]);
        var first = await stored.BodyAsync();
        Assert.AreEqual(204, (await UploadAsync(await PictureAsync(Page, 16, 16, color: "#00000000"))).Status);
        var last = await (await Request.GetAsync(path)).BodyAsync();
        Assert.IsFalse(first.SequenceEqual(last));
        Assert.AreEqual(400, (await UploadAsync("not an image"u8.ToArray())).Status);
        CollectionAssert.AreEqual(last, await (await Request.GetAsync(path)).BodyAsync());
        await RestartAsync();
        CollectionAssert.AreEqual(last, await (await Request.GetAsync(path)).BodyAsync());
        await CreateMemberAsync([IdOf(account)]);
        Assert.AreEqual(200, (await Request.GetAsync(path)).Status);
        Assert.AreEqual(403, (await UploadAsync(png)).Status);
        Assert.AreEqual(403, (await WriteAsync("DELETE", path, new { })).Status);
        await WriteAsync("POST", "/api/auth/logout", new { });
        Assert.AreEqual(401, (await Request.GetAsync(path)).Status);
        await LoginAsync(manager);
        Assert.AreEqual(204, (await WriteAsync("DELETE", path, new { })).Status);
        Assert.AreEqual(404, (await Request.GetAsync(path)).Status);
    }

    private static async Task<byte[]> PictureAsync(IPage page, int width = 512, int height = 512, string type = "image/png", string color = "#d32748")
    {
        var data = await page.EvaluateAsync<string>("""
            ({ width, height, type, color }) => {
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const context = canvas.getContext('2d');
                context.fillStyle = color;
                context.fillRect(0, 0, width, height);
                return canvas.toDataURL(type).split(',')[1];
            }
            """, new { width, height, type, color });

        return Convert.FromBase64String(data);
    }

    [TestMethod]
    [TestCategory("Responsive")]
    public async Task ManageImageAndFallback()
    {
        var manager = BootstrapManager();

        await LoginAsync(manager, Page);

        var account = await CreateAccountAsync("Image account", Page);
        var path = $"/api/accounts/{IdOf(account)}";

        var errors = new List<string>();

        Page.PageError += (_, error) => errors.Add(error);

        await GoToShellAsync($"/accounts/{IdOf(account)}");

        var avatar = Page.Locator("#account-details-avatar");
        var dialog = Page.Locator("#account-details-image-dialog");
        var edit = Page.Locator("#account-details-image-edit");
        var upload = Page.Locator("#account-details-image-upload");
        var preview = Page.Locator("#account-details-image-preview img");
        var save = Page.Locator("#account-details-image-save");
        var crop = Page.Locator("#account-details-crop-stage");
        var apply = Page.Locator("#account-details-crop-apply");
        var discard = Page.Locator("#account-details-crop-discard");
        var png = await PictureAsync(Page);

        await Expect(avatar).ToHaveTextAsync("I");
        await Expect(edit).ToHaveAccessibleNameAsync("Change image of Image account");

        var radius = await avatar.EvaluateAsync<string>("element => getComputedStyle(element).getPropertyValue('--radius-lg').trim()");
        await Expect(avatar).ToHaveCSSAsync("border-radius", radius);
        await Expect(edit).ToHaveCSSAsync("border-radius", radius);

        var pencil = Page.Locator("#account-details-image-edit-badge");
        await Expect(pencil).ToHaveCSSAsync("border-radius", radius);
        await Expect(pencil).ToBeHiddenAsync();
        if (!IsMobile)
        {
            await edit.HoverAsync();
            await Expect(pencil).ToBeVisibleAsync();
            await CaptureAsync("avatar-hover.png");
            await Page.Locator("#account-details-title").HoverAsync();
            await Expect(pencil).ToBeHiddenAsync();
            await Page.Locator("#account-details-back").FocusAsync();
            await Page.Keyboard.PressAsync("Tab");
            await Expect(pencil).ToBeVisibleAsync();
        }

        await edit.ClickAsync();

        await Expect(dialog).ToHaveAccessibleNameAsync("Account image");
        await Expect(upload).ToHaveAccessibleNameAsync("Upload image");
        await Expect(save).ToHaveTextAsync("Save");

        await upload.SetInputFilesAsync(new FilePayload { Name = "../../image.png", MimeType = "image/png", Buffer = png });

        await Expect(crop).ToBeVisibleAsync();
        await Expect(crop).ToHaveAccessibleNameAsync("Crop area");
        await Expect(crop).ToHaveCSSAsync("border-radius", radius);
        await discard.ClickAsync();

        await Expect(upload).ToBeFocusedAsync();
        await Expect(save).ToBeDisabledAsync();
        await upload.SetInputFilesAsync(new FilePayload { Name = "../../image.png", MimeType = "image/png", Buffer = png });
        await Expect(crop).ToBeVisibleAsync();
        await apply.ClickAsync();
        await Expect(preview).ToBeVisibleAsync();
        await Expect(Page.Locator("#account-details-image-preview")).ToHaveCSSAsync("border-radius", radius);

        await CaptureAsync("image-dialog.png");

        Assert.IsTrue(await Page.EvaluateAsync<bool>("() => document.documentElement.scrollWidth <= innerWidth"));
        await Expect(Page.Locator("#account-details-image-cancel")).ToHaveTextAsync("Cancel");

        await Page.Locator("#account-details-image-cancel").ClickAsync();

        await Expect(avatar).ToHaveTextAsync("I");

        await edit.ClickAsync();
        await upload.SetInputFilesAsync(new FilePayload
        {
            Name = "large.png",
            MimeType = "image/png",
            Buffer = await PictureAsync(Page, 513, 1)
        });

        await Expect(crop).ToBeVisibleAsync();
        await discard.ClickAsync();
        await upload.SetInputFilesAsync(new FilePayload
        {
            Name = "too-wide.png",
            MimeType = "image/png",
            Buffer = await PictureAsync(Page, 16385, 1)
        });

        await Expect(Page.Locator("#account-details-image-error")).ToContainTextAsync("16,384");

        await upload.SetInputFilesAsync(new FilePayload { Name = "image.png", MimeType = "image/png", Buffer = png });

        await Expect(crop).ToBeVisibleAsync();
        await apply.ClickAsync();
        await Expect(preview).ToBeVisibleAsync();

        await Page.RouteAsync($"**{path}/image", route => route.AbortAsync("failed"), new() { Times = 1 });
        await save.ClickAsync();

        await Expect(Page.Locator("#account-details-image-error")).ToBeVisibleAsync();
        await Expect(preview).ToBeVisibleAsync();
        await Expect(save).ToBeEnabledAsync();
        await save.ClickAsync();

        await Expect(dialog).Not.ToBeVisibleAsync();
        await Expect(avatar.Locator("img")).ToBeVisibleAsync();
        await EventuallyAsync(() => avatar.Locator("img").EvaluateAsync<int>("(element) => (element).naturalWidth"), 512);

        await ReloadShellAsync();

        await Expect(avatar.Locator("img")).ToBeVisibleAsync();

        await GoToShellAsync("/");

        await Expect(Page.GetByTestId("account-card").Locator("img")).ToBeVisibleAsync();

        await GoToShellAsync("/accounts");

        await Expect(Page.GetByTestId("account-row-link").Locator("img")).ToBeVisibleAsync();

        await GoToShellAsync($"/accounts/{IdOf(account)}");
        await edit.ClickAsync();
        await upload.SetInputFilesAsync(new FilePayload
        {
            Name = "replacement.webp",
            MimeType = "image/webp",
            Buffer = await PictureAsync(Page, 80, 40, "image/webp", "#17855a")
        });

        await Expect(crop).ToBeVisibleAsync();
        await apply.ClickAsync();
        await Expect(preview).ToBeVisibleAsync();

        await save.ClickAsync();

        await Expect(dialog).Not.ToBeVisibleAsync();
        await EventuallyAsync(() => avatar.Locator("img").EvaluateAsync<int>("(element) => (element).naturalWidth"), 40);

        await CreateMemberAsync([IdOf(account)], Page);
        await ReloadShellAsync();

        await Expect(avatar.Locator("img")).ToBeVisibleAsync();
        await Expect(edit).ToHaveCountAsync(0);

        await LoginAsync(manager, Page);
        await ReloadShellAsync();
        await Page.RouteAsync($"**{path}/image?*", route => route.FulfillAsync(new() { Status = 404 }));
        await ReloadShellAsync();

        await Expect(avatar).ToHaveTextAsync("I");

        await Page.UnrouteAsync($"**{path}/image?*");
        await ReloadShellAsync();
        await edit.ClickAsync();

        await Expect(Page.Locator("#account-details-image-remove")).ToHaveTextAsync("Remove image");

        await Page.Locator("#account-details-image-remove").ClickAsync();
        await save.ClickAsync();

        await Expect(dialog).Not.ToBeVisibleAsync();
        await Expect(avatar).ToHaveTextAsync("I");

        await ReloadShellAsync();

        await Expect(avatar).ToHaveTextAsync("I");
        Assert.IsEmpty(errors);
    }

    [TestMethod]
    [TestCategory("Responsive")]
    public async Task CropAndStoreSelectedImageArea()
    {
        await LoginAsync(BootstrapManager(), Page);

        var account = await CreateAccountAsync("Crop account", Page);

        await GoToShellAsync($"/accounts/{IdOf(account)}");
        await Expect(Page.Locator("#account-details-image-edit")).ToBeEnabledAsync();
        await Page.Locator("#account-details-image-edit").ClickAsync();

        var wide = await Page.EvaluateAsync<string>("""
            () => {
              const canvas = document.createElement('canvas');
              canvas.width = 400;
              canvas.height = 200;
              const context = canvas.getContext('2d');
              context.fillStyle = '#ff0000';
              context.fillRect(0, 0, 200, 200);
              context.fillStyle = '#0000ff';
              context.fillRect(200, 0, 200, 200);
              return canvas.toDataURL('image/png').split(',')[1];
            }
            """);

        await Page.Locator("#account-details-image-upload").SetInputFilesAsync(new FilePayload
        {
            Name = "wide.png",
            MimeType = "image/png",
            Buffer = Convert.FromBase64String(wide)
        });

        var stage = Page.Locator("#account-details-crop-stage");
        var zoom = Page.Locator("#account-details-crop-zoom");
        Task<int[]> CenterPixelAsync() => stage.EvaluateAsync<int[]>("""
            (element) => {
              const context = element.getContext('2d');

              return Array.from(context.getImageData(element.width / 2 - 2, element.height / 2, 1, 1).data);
            }
            """);

        await Expect(stage).ToBeFocusedAsync();
        await Expect(zoom).ToHaveAccessibleNameAsync("Zoom");
        Assert.IsTrue(await stage.EvaluateAsync<bool>("""
            canvas => {
                const bounds = name => document.getElementById('account-details-crop-' + name).getBoundingClientRect();
                const image = canvas.getBoundingClientRect();
                const minus = bounds('zoom-out');
                const plus = bounds('zoom-in');
                const slider = bounds('zoom');
                const hint = bounds('hint');
                return Math.abs(image.width - image.height) < 1
                    && Math.abs(minus.left - image.left) < 1 && Math.abs(plus.right - image.right) < 1
                    && Math.abs(slider.left + slider.right - image.left - image.right) < 1
                    && minus.top > image.bottom && hint.top > plus.bottom
                    && Math.abs(hint.left - image.left) < 1 && Math.abs(hint.right - image.right) < 1;
            }
            """), "The zoom controls and hint should align with the square crop preview and have vertical spacing.");
        await CaptureAsync("image-crop.png");

        await Page.Locator("#account-details-crop-zoom-in").ClickAsync();
        await Expect(zoom).ToHaveValueAsync("1.1");
        await Page.Locator("#account-details-crop-zoom-out").ClickAsync();
        await Expect(zoom).ToHaveValueAsync("1");
        await zoom.FocusAsync();
        await Page.Keyboard.PressAsync("ArrowRight");
        await Expect(zoom).ToHaveValueAsync("1.01");
        await Page.Keyboard.PressAsync("Home");
        await Expect(zoom).ToHaveValueAsync("1");
        await stage.FocusAsync();

        var before = await CenterPixelAsync();
        await Page.Keyboard.PressAsync("ArrowLeft");
        await EventuallyAsync(async () => !(await CenterPixelAsync()).SequenceEqual(before), true);
        await Page.Keyboard.PressAsync("+");
        await Expect(zoom).ToHaveValueAsync("1.1");
        await Page.Keyboard.PressAsync("-");
        await Expect(zoom).ToHaveValueAsync("1");

        var bounds = await stage.BoundingBoxAsync();

        Assert.IsNotNull(bounds);

        if (IsMobile)
        {
            var session = await Page.Context.NewCDPSessionAsync(Page);
            var y = bounds.Y + bounds.Height / 2;
            Task TouchAsync(string type, params object[] points) => session.SendAsync("Input.dispatchTouchEvent", new()
            {
                ["type"] = type,
                ["touchPoints"] = points
            });

            await TouchAsync("touchStart", new { x = bounds.X + bounds.Width / 2, y });
            await TouchAsync("touchMove", new { x = bounds.X + bounds.Width - 1, y });
            await TouchAsync("touchEnd");
            await session.DetachAsync();
        }
        else
        {
            await Page.Mouse.MoveAsync(bounds.X + bounds.Width / 2, bounds.Y + bounds.Height / 2);
            await Page.Mouse.DownAsync();
            await Page.Mouse.MoveAsync(bounds.X + bounds.Width, bounds.Y + bounds.Height / 2);
            await Page.Mouse.UpAsync();
        }
        await Page.Locator("#account-details-crop-apply").ClickAsync();
        await Page.Locator("#account-details-image-save").ClickAsync();
        await Expect(Page.Locator("#account-details-image-dialog")).Not.ToBeVisibleAsync();

        var result = await Page.EvaluateAsync<JsonElement>("""
            async (id) => {
              const response = await fetch(`/api/accounts/${id}/image`);
              const bitmap = await createImageBitmap(await response.blob());
              const canvas = document.createElement('canvas');
              canvas.width = bitmap.width;
              canvas.height = bitmap.height;
              const context = canvas.getContext('2d');
              context.drawImage(bitmap, 0, 0);
              const pixel = Array.from(context.getImageData(Math.floor(bitmap.width / 2), Math.floor(bitmap.height / 2), 1, 1).data);
              return { width: bitmap.width, height: bitmap.height, pixel };
            }
            """, IdOf(account));

        Assert.AreEqual(200, result.GetProperty("width").GetInt32());
        Assert.AreEqual(200, result.GetProperty("height").GetInt32());
        CollectionAssert.AreEqual(new[] { 255, 0, 0, 255 }, result.GetProperty("pixel").Deserialize<int[]>());

        await Page.Locator("#account-details-image-edit").ClickAsync();
        await Page.Locator("#account-details-image-upload").SetInputFilesAsync(new FilePayload
        {
            Name = "wide.png",
            MimeType = "image/png",
            Buffer = Convert.FromBase64String(wide)
        });
        await Expect(stage).ToBeVisibleAsync();
        await Page.Locator("#account-details-crop-discard").ClickAsync();
        await Expect(Page.Locator("#account-details-image-preview img")).ToBeVisibleAsync();
        await Expect(Page.Locator("#account-details-image-save")).ToBeDisabledAsync();
    }

    [TestMethod]
    public async Task RejectAnimationsAndMislabeledSources()
    {
        await LoginAsync(BootstrapManager(), Page);

        var account = await CreateAccountAsync("Invalid image account", Page);

        await GoToShellAsync($"/accounts/{IdOf(account)}");
        await Expect(Page.Locator("#account-details-image-edit")).ToBeEnabledAsync();
        await Page.Locator("#account-details-image-edit").ClickAsync();

        var png = await PictureAsync(Page, 16, 16);

        // Two-frame, 16 by 16 pixel fixtures. Confirm the browser can decode each before testing rejection.
        var animations = new[]
        {
            new FilePayload
            {
                Name = "animated.png",
                MimeType = "image/png",
                Buffer = Convert.FromBase64String("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAACGFjVEwAAAACAAAAAPONk3AAAAAaZmNUTAAAAAAAAAAQAAAAEAAAAAAAAAAAAAEACgAAY0bPJQAAADRJREFUeAHsk7ENAAAIwgjP+Ir/e5DGGxhYIGFlaCinepUSYjIAhEEYvEb+HxwAAAD//wMAOUIkMUtIggYAAAAaZmNUTAAAAAEAAAAQAAAAEAAAAAAAAAAAAAEACgAA+DUl8QAAADhmZEFUAAAAAngB7JOxDQAACMIIz/iK/3uQxhsYWCBhZWgop3qVEmIyAIRBGLxG/h8cAAAA//8DADlCJDGAKuNJAAAAAElFTkSuQmCC")
            },
            new FilePayload
            {
                Name = "animated.webp",
                MimeType = "image/webp",
                Buffer = Convert.FromBase64String("UklGRrwAAABXRUJQVlA4WAoAAAACAAAADwAADwAAQU5JTQYAAAAAAAAAAABBTk1GRAAAAAAAAAAAAA8AAA8AAGQAAABWUDggLAAAAHABAJ0BKhAAEAABQCYloAJ0AXUAAP7vdta4ubIij/7xn//3Gf//cZ/8iAAAQU5NRkQAAAAAAAAAAAAPAAAPAABkAAAAVlA4ICwAAABwAQCdASoQABAAAUAmJaACdAF1AAD+73bWuLmyIo/+8Z//9xn//3Gf/IgAAA==")
            }
        };
        var upload = Page.Locator("#account-details-image-upload");
        var error = Page.Locator("#account-details-image-error");

        foreach (var animation in animations)
        {
            var decodable = await Page.EvaluateAsync<bool>("""
                async ({ data, type }) => {
                  const bitmap = await createImageBitmap(new Blob([new Uint8Array(data)], { type }));
                  bitmap.close();
                  return true;
                }
                """, new { data = animation.Buffer.Select(value => (int)value).ToArray(), type = animation.MimeType });

            Assert.IsTrue(decodable);
            await upload.SetInputFilesAsync(animation);
            await Expect(error).ToContainTextAsync("non-animated");
            await Expect(Page.Locator("#account-details-crop-stage")).ToBeHiddenAsync();
        }

        await upload.SetInputFilesAsync(new FilePayload { Name = "wrong.jpg", MimeType = "image/jpeg", Buffer = png });
        await Expect(error).ToContainTextAsync("non-animated");
        await Expect(Page.Locator("#account-details-image-save")).ToBeDisabledAsync();
    }
}
