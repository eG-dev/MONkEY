using PocketMonkey.Integration.Api;
using static PocketMonkey.Testing.Containers;

namespace PocketMonkey.Integration.Recovery;

[TestClass]
public sealed class DevelopmentScenarioTests
{
    [TestMethod]
    public async Task WizardReplacesOnlyDesignatedStoppedComposeVolume()
    {
        var temp = Directory.CreateTempSubdirectory("monkey-reset-");
        var project = $"pmwizard{Guid.NewGuid():N}";
        var volume = $"{project}-data";
        var password = Credentials.Create().Password;
        var file = Path.Combine(temp.FullName, "compose.yaml");
        var transfer = Path.Combine(temp.CreateSubdirectory("scripts").FullName, "scenario-volume-transfer.sh");
        var fixture = Path.Combine(temp.CreateSubdirectory("tests/fixtures/financial-snapshots").FullName, "signed-balances.json");
        File.Copy(Path.Combine(Root, "scripts", "scenario-volume-transfer.sh"), transfer);
        File.Copy(Path.Combine(ScenarioRunner.Fixtures, "signed-balances.json"), fixture);
        File.WriteAllText(file, $$"""
            services:
              app:
                image: {{Image}}
                environment:
                  MONKEY_PUBLIC_URL: https://localhost
                  TZ: UTC
                  MONKEY_CURRENCY: EUR
                  MONKEY_TRANSACTION_RETENTION_MONTHS: '24'
                ports: ['127.0.0.1::8080']
                volumes: ['{{volume}}:/data']
            volumes:
              {{volume}}:
                name: {{volume}}
            """);

        string Compose(params string[] args) => Docker(["compose", "-p", project, "-f", file, .. args]);

        async Task Wizard(string selection, string? failure = null, string? supplied = null, string? confirmation = null, bool cancel = false)
        {
            var answer = supplied ?? password;
            var reset = cancel ? "cancel" : $"RESET {volume}";
            var result = await ScenarioRunner.RunAsync(temp.FullName, project,
                $"{selection}\n{reset}\n{answer}\n{confirmation ?? answer}\n");

            Assert.DoesNotContain(answer, result.Output + result.Error);

            if (failure is null)
            {
                Assert.AreEqual(0, result.ExitCode, result.Error);
                Assert.Contains("Scenario ready", result.Output);
            }
            else
            {
                Assert.AreNotEqual(0, result.ExitCode);
                Assert.Contains(failure, result.Error);
            }
        }

        string Digest() => Docker("run", "--rm", "--network", "none", "--entrypoint", "sha256sum",
            "--mount", $"type=volume,source={volume},target=/data,readonly", Image, "/data/monkey.db");

        try
        {
            Compose("up", "--detach");
            var container = Compose("ps", "--quiet", "app");
            string session;

            await using (var app = new AppInstance())
            {
                await app.InitializeProxyAsync(container);
                var manager = Credentials.Create();
                Execute($"{manager.Username}\n{manager.Password}\n{manager.Password}\n", "exec", "-i", "--user", "10001:10001",
                    container, "dotnet", "/app/PocketMonkey.Host.dll", "bootstrap-manager").EnsureSuccess();
                using var client = new ApiClient(app.Origin);
                await client.LoginAsync(manager);
                var account = await client.AccountAsync("Before reset");
                var member = await client.SendAsync("POST", "/api/users",
                    new { username = "old-member", displayName = "Old Member", role = "Member" }, 201);
                await client.SendAsync("PUT", $"/api/users/{member["user"]!["id"]}/account-assignments",
                    new { accountIds = new[] { account.Split('/')[^1] } });
                Docker("exec", container, "touch", "/data/images/old-image");
                session = client.Session;
                await Wizard("2", "Stop the selected Compose service");
            }

            Compose("stop", "app");
            var digest = Digest();
            await Wizard("DESIGNATE\n2", "Manager bootstrap failed", "short");
            await Wizard("2", "Passwords do not match", confirmation: "Different-Aa1-password");
            var unrelated = $"{project}-unrelated";
            Docker("create", "--name", unrelated, "--mount", $"type=volume,source={volume},target=/unrelated", Image);

            try
            {
                await Wizard("2", "Volume is attached to an unrelated container");
            }
            finally
            {
                Docker("rm", unrelated);
            }

            var snapshot = File.ReadAllText(fixture);
            File.WriteAllText(fixture, snapshot.Replace("\"UTC\"", "\"Europe/Berlin\""));
            await Wizard("2", "Scenario configuration does not match");
            File.WriteAllText(fixture, snapshot);
            Assert.AreEqual(digest, Digest());

            await Wizard("2");
            Compose("start", "app");

            await using (var app = new AppInstance())
            {
                await app.InitializeProxyAsync(container);
                using var client = new ApiClient(app.Origin);
                await client.LoginAsync(new Credentials("manager", password));
                var names = (await client.GetAsync("/api/accounts")).AsArray()
                    .Select(account => account!["name"]!.ToString())
                    .Order()
                    .ToArray();

                CollectionAssert.AreEqual(new[] { "Negative", "Positive", "Zero" }, names);
                Assert.AreEqual(1, (await client.GetAsync("/api/users")).AsArray().Count);
                Assert.AreEqual("", Docker("exec", container, "ls", "-A", "/data/images"));

                using var old = new ApiClient(app.Origin);
                old.Http.DefaultRequestHeaders.Add("Cookie", $"__Host-monkey-session={session}");
                await old.GetAsync("/api/accounts", 401);
            }

            Compose("stop", "app");
            await Wizard("5", "Reset cancelled", cancel: true);

            var script = File.ReadAllText(transfer);
            File.WriteAllText(transfer, "if [[ $1 == replace ]]; then exit 1; fi\n" + script);
            await Wizard("5", "Reset incomplete");
            File.WriteAllText(transfer, script);
            await Wizard("RETRY\n5");
            Compose("start", "app");

            await using var empty = new AppInstance();
            await empty.InitializeProxyAsync(container);
            using var current = new ApiClient(empty.Origin);
            await current.LoginAsync(new Credentials("manager", password));
            Assert.AreEqual(0, (await current.GetAsync("/api/accounts")).AsArray().Count);
        }
        finally
        {
            Compose("down", "--volumes");
            temp.Delete(true);
        }
    }
}
