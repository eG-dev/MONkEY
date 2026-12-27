using System.Text.Json;
using System.Text.RegularExpressions;
using PocketMonkey.Tools.Commands;
using static PocketMonkey.Tools.Development.ScenarioStorage;

namespace PocketMonkey.Tools.Development;

internal sealed class ScenarioCommand : ICommand
{
    private const string Label = "org.pocketmonkey.scenario-owner";

    public IEnumerable<string> Names => ["scenario", "development-scenarios", "local-scenario"];

    public int Run(string command, string[] args)
    {
        if (command == "local-scenario")
        {
            Require(args.Length == 1 && (args[0] == "demo-household" || ScenarioStorage.Names.Contains(args[0])),
                $"Choose demo-household or {string.Join(", ", ScenarioStorage.Names)}.");
            var root = Directory.GetCurrentDirectory();
            Require(File.Exists(Path.Combine(root, "PocketMonkey.slnx")), "Run from the repository root.");
            var environment = DevelopmentHost.EnvironmentVariables(root, 4180);
            return CommandLine.Run("dotnet",
                ["run", "--project", "tests/integration/RuntimeChecks", "--no-launch-profile", "--", "local-scenario", args[0]],
                environment);
        }

        if (args.Length == 0)
        {
            DevelopmentWizard.Run();
            return 0;
        }

        Require(command == "scenario", "The development wizard takes no arguments.");
        var settings = Settings(args[0]);
        var flags = args.Skip(1).ToList();
        var reset = flags.Remove("--reset");
        var json = flags.Remove("--json");
        var name = CommandLine.Options([.. flags], "--name").GetValueOrDefault("--name", "manual");
        Require(Regex.IsMatch(name, @"\A[a-z][a-z0-9-]{0,30}\z") && name != "development",
            "Scenario instance names must be lowercase letters, digits or hyphens. The name development is reserved.");

        var owner = Hash(Directory.GetCurrentDirectory().ToLowerInvariant())[..16];
        var container = $"pm-scenario-{owner}-{name}";
        var volume = $"{container}-data";
        var image = Environment.GetEnvironmentVariable("MONKEY_TEST_IMAGE") ?? "pocket-monkey:local";
        var folder = Path.Combine(State, name);
        var credentialsPath = Path.Combine(folder, "login.json");
        RejectLinks(credentialsPath);

        var app = Inspect("container", container, true);
        var data = Inspect("volume", volume, true);

        if (app is { } existing)
        {
            Require(HasLabel(existing.GetProperty("Config"), Label, owner), "Refusing to reset an unowned container.");
            Require(existing.GetProperty("Mounts").EnumerateArray().All(mount =>
                mount.GetProperty("Type").GetString() == "volume" && mount.GetProperty("Name").GetString() == volume),
                "Unexpected scenario mounts.");
        }

        if (data is { } storage)
        {
            Require(HasLabel(storage, Label, owner), "Refusing to reset an unowned volume.");
            RequireLocalVolume(storage);
            var users = Docker("ps", "--all", "--filter", $"volume={volume}", "--format", "{{.Names}}");
            Require(users.Length == 0 || users == container, "Scenario volume is used by an unrelated container.");
        }

        Require(reset || (app is null && data is null), "Scenario storage exists. Use --reset to discard only this owned test instance.");

        if (image == "pocket-monkey:local")
        {
            Require(Inspect("image", image, true) != null,
                "Build pocket-monkey:local with build-image first. For Local Dev use local-scenario instead.");
        }

        if (app is not null)
        {
            Docker("rm", "--force", container);
        }

        if (data is not null)
        {
            Docker("volume", "rm", volume);
        }

        var label = $"{Label}={owner}";
        Docker("volume", "create", "--label", label, volume);
        var created = Inspect("volume", volume)!.Value;
        Require(HasLabel(created, Label, owner), "Volume ownership changed.");
        RequireLocalVolume(created);

        var password = $"Disposable-Aa1-{Guid.NewGuid():N}"[..31];
        Populate(image, volume, args[0], settings, password);
        PrivateDirectory(folder);
        WritePrivate(credentialsPath, new { username = "manager", password }, true);

        Docker(["run", "--detach", "--name", container, "--label", label, "--publish", "127.0.0.1::8080",
            .. EnvironmentArgs(settings), "--mount", $"type=volume,source={volume},target=/data", image]);
        var port = Docker("inspect", "--format", "{{(index (index .NetworkSettings.Ports \"8080/tcp\") 0).HostPort}}", container);
        var origin = $"http://127.0.0.1:{int.Parse(port)}";

        try
        {
            WaitReadyAsync(origin).GetAwaiter().GetResult();
        }
        catch
        {
            Docker("stop", container);
            throw;
        }

        Console.WriteLine(json
            ? JsonSerializer.Serialize(new { origin, container, volume, credentialsPath })
            : $"Ready at {origin}\nContainer {container}\nVolume {volume}\nDisposable login details in {credentialsPath}");

        return 0;
    }

    private static async Task WaitReadyAsync(string origin)
    {
        using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(2) };
        var deadline = DateTime.UtcNow.AddMinutes(1);

        while (DateTime.UtcNow < deadline)
        {
            try
            {
                using var response = await client.GetAsync($"{origin}/health/ready");

                if (response.IsSuccessStatusCode)
                {
                    return;
                }
            }
            catch (Exception error) when (error is TaskCanceledException or HttpRequestException)
            {
                // Docker has published the port while the host is starting.
            }

            await Task.Delay(250);
        }

        throw new TimeoutException("Scenario instance did not become ready.");
    }
}
