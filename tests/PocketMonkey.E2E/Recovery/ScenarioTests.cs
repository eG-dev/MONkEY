namespace PocketMonkey.E2E.Recovery;

[TestClass]
public sealed class ScenarioTests : WorkflowTest
{
    [TestMethod]
    [TestCategory("Desktop")]
    public async Task RecoveredBalancesRespectPermissionsAndExplicitReset()
    {
        const string id = "10000000-0000-0000-0000-000000000001";
        const string scenario = "signed-balances";
        var name = $"test{Guid.NewGuid():N}"[..15];
        var source = Path.Combine(ScenarioRunner.Fixtures, scenario + ".json");
        var before = File.ReadAllText(source);

        JsonElement Load(params string[] args) =>
            JsonSerializer.Deserialize<JsonElement>(ScenarioRunner.Load([scenario, "--name", name, "--json", .. args]).EnsureSuccess());

        var instance = Load();
        var container = instance.GetProperty("container").GetString()!;
        var volume = instance.GetProperty("volume").GetString()!;
        var file = instance.GetProperty("credentialsPath").GetString()!;
        Credentials Manager() => JsonSerializer.Deserialize<Credentials>(File.ReadAllText(file), JsonSerializerOptions.Web)!;

        try
        {
            Assert.Contains("Unknown scenario", ScenarioRunner.Load("unknown", "--reset").Error);
            Assert.Contains("Scenario instance names", ScenarioRunner.Load(scenario, "--name", "../outside", "--reset").Error);
            Assert.Contains("Use --reset", ScenarioRunner.Load(scenario, "--name", name).Error);
            var unowned = volume.Replace($"{name}-data", $"{name}-unowned-data");
            Containers.Docker("volume", "create", unowned);

            try
            {
                var details = Containers.Docker("volume", "inspect", unowned);
                Assert.Contains("unowned volume", ScenarioRunner.Load(scenario, "--name", name + "-unowned", "--reset").Error);
                Assert.AreEqual(details, Containers.Docker("volume", "inspect", unowned));
            }
            finally
            {
                Containers.Docker("volume", "rm", unowned);
            }

            if (!OperatingSystem.IsWindows())
            {
                var link = Path.Combine(Path.GetDirectoryName(Path.GetDirectoryName(file))!, name + "-linked");
                Directory.CreateSymbolicLink(link, Path.GetDirectoryName(file)!);

                try
                {
                    Assert.Contains("must not contain links", ScenarioRunner.Load(scenario, "--name", name + "-linked", "--reset").Error);
                }
                finally
                {
                    Directory.Delete(link);
                }
            }

            await using (var app = new AppInstance())
            {
                await app.InitializeProxyAsync(container);
                var page = await Browser.NewPageAsync(new() { BaseURL = app.Origin, IgnoreHTTPSErrors = true, Locale = "en-US" });
                await LoginAsync(Manager(), page);
                var accounts = await ReadJsonAsync(await page.APIRequest.GetAsync("/api/accounts"));
                Assert.AreEqual(3, accounts.GetArrayLength());
                Assert.AreEqual("12.50", accounts.EnumerateArray().Single(item => item.GetProperty("id").GetString() == id)
                    .GetProperty("balance").GetString());

                var path = $"/api/accounts/{id}/transactions";
                var posted = await WriteAsync("POST", path,
                    new { source = "deposit", amount = "1.25", idempotencyKey = Guid.NewGuid(), comment = "After recovery" }, page);

                Assert.AreEqual(200, posted.Status);
                await page.GotoAsync($"/accounts/{id}");
                await Expect(page.Locator("#account-details-balance")).ToHaveTextAsync("+13.75 €");
                await page.Locator("#account-details-tab-bookings").ClickAsync();
                await Expect(page.GetByTestId("ledger-entry").First).ToContainTextAsync("After recovery");
                await CaptureAsync("recovered-account.png", page);

                var member = await CreateMemberAsync([id], page);
                var denied = await WriteAsync("POST", path, new { source = "deposit", amount = "1.00", idempotencyKey = Guid.NewGuid() }, page);
                Assert.AreEqual(403, denied.Status);
                await page.Context.ClearCookiesAsync();
                await SignInAsync(member, $"/accounts/{id}", page);
                await Expect(page.Locator("#account-details-balance")).ToHaveTextAsync("+13.75 €");
                await page.CloseAsync();
            }

            Load("--reset");
            await using var reset = new AppInstance();
            await reset.InitializeProxyAsync(container);
            var fresh = await Browser.NewPageAsync(new() { BaseURL = reset.Origin, IgnoreHTTPSErrors = true });
            await LoginAsync(Manager(), fresh);
            var account = await ReadJsonAsync(await fresh.APIRequest.GetAsync($"/api/accounts/{id}"));
            Assert.AreEqual("12.50", account.GetProperty("balance").GetString());
            Assert.AreEqual(before, File.ReadAllText(source));
            await fresh.CloseAsync();
        }
        finally
        {
            Containers.Execute(null, "rm", "--force", container);
            Containers.Docker("volume", "rm", volume);
            File.Delete(file);
            Directory.Delete(Path.GetDirectoryName(file)!);
        }
    }
}
