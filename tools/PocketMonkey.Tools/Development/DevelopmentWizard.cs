using System.Text;
using System.Text.Json;
using Spectre.Console;
using static PocketMonkey.Tools.Development.ScenarioStorage;

namespace PocketMonkey.Tools.Development;

internal static class DevelopmentWizard
{
    private const string StageLabel = "org.pocketmonkey.scenario-stage";
    private static readonly string Transfer = Path.GetFullPath("scripts/scenario-volume-transfer.sh");
    private static readonly string Folder = Path.Combine(State, "development");

    private sealed record Context(string Name, string EndpointHash);
    private sealed record Designation(Context Context, string Project, string Service, string Volume, string CreatedAt);
    private sealed record Target(Designation Id, string Container, string Image, Dictionary<string, string> Settings);

    public static void Run()
    {
        PrivateDirectory(Folder);
        RejectLinks(Transfer);
        RejectLinks(Fixtures);
        var target = SelectTarget();
        Verify(target);

        var id = target.Id;
        var file = Path.Combine(Folder, "target.json");
        RejectLinks(file);
        var previous = File.Exists(file)
            ? JsonSerializer.Deserialize<Designation>(File.ReadAllText(file), JsonSerializerOptions.Web)
            : null;

        if (previous != id)
        {
            Require(previous is null || previous.Context.Name != id.Context.Name || previous.Project != id.Project ||
                previous.Service != id.Service, "The previously designated target changed. Review and remove its local designation.");
            Console.WriteLine($"Designate {id.Project}/{id.Service}, volume {id.Volume}, for destructive development resets.");
            Require(Prompt("Type DESIGNATE to continue: ") == "DESIGNATE", "Designation cancelled.");
            WritePrivate(file, id, true);
        }

        var key = Path.Combine(Folder, Hash($"{id.Context.EndpointHash}\n{id.Volume}"));
        var marker = key + ".incomplete.json";
        var guard = key + ".lock";
        RejectLinks(marker);
        WritePrivate(guard, id);

        try
        {
            if (File.Exists(marker))
            {
                Console.WriteLine("A previous reset was interrupted. The target may be incomplete. Do not start it.");
                Require(Prompt("Type RETRY to stage a fresh replacement: ") == "RETRY", "Retry cancelled. Target remains incomplete.");
            }

            string[] scenarios = [.. Names, "clear"];
            var scenario = Select("Scenario", scenarios, name => name);
            Console.WriteLine($"Target {id.Project}/{id.Service}, image {target.Image}, volume {id.Volume}, scenario {scenario}.");
            Console.WriteLine("ALL data in this volume will be erased, including users, financial history, images and keys. No backup will be made.");
            Require(Prompt($"Type RESET {id.Volume} to continue: ") == $"RESET {id.Volume}", "Reset cancelled.");
            var password = Prompt("New manager password: ", true);
            Require(password == Prompt("Confirm manager password: ", true), "Passwords do not match. Target was not changed.");
            Reset(target, scenario, password, marker);
        }
        finally
        {
            File.Delete(guard);
        }

        Console.WriteLine("Scenario ready. Start the selected Compose service and sign in as manager.");
    }

    private static string Prompt(string message, bool secret = false)
    {
        if (!Console.IsInputRedirected && !Console.IsOutputRedirected)
        {
            var prompt = new TextPrompt<string>(Markup.Escape(message.TrimEnd())).AllowEmpty();
            if (secret)
            {
                prompt.Secret();
            }

            return AnsiConsole.Prompt(prompt);
        }

        Console.Write(message);

        if (!secret || Console.IsInputRedirected)
        {
            return Console.ReadLine() ?? throw new EndOfStreamException("Input ended. No reset was performed.");
        }

        var text = new StringBuilder();

        while (true)
        {
            var key = Console.ReadKey(true);

            if (key.Key == ConsoleKey.Enter)
            {
                Console.WriteLine();
                return text.ToString();
            }

            if (key.Key == ConsoleKey.Backspace && text.Length > 0)
            {
                text.Length--;
            }
            else if (!char.IsControl(key.KeyChar))
            {
                text.Append(key.KeyChar);
            }
        }
    }

    private static T Select<T>(string label, T[] items, Func<T, string> display)
    {
        if (!Console.IsInputRedirected && !Console.IsOutputRedirected)
        {
            var selected = AnsiConsole.Prompt(new SelectionPrompt<int>()
                .Title(Markup.Escape(label))
                .UseConverter(index => Markup.Escape(display(items[index])))
                .AddChoices(Enumerable.Range(0, items.Length)));

            return items[selected];
        }

        for (var index = 0; index < items.Length; index++)
        {
            Console.WriteLine($"{index + 1}: {display(items[index])}");
        }

        Require(int.TryParse(Prompt($"{label} number: "), out var choice) && choice > 0 && choice <= items.Length,
            $"Invalid {label.ToLowerInvariant()} selection.");

        return items[choice - 1];
    }

    private static Context CurrentContext()
    {
        var name = Docker("context", "show");
        var endpoint = Inspect("context", name)!.Value.GetProperty("Endpoints").GetProperty("docker").GetProperty("Host").GetString();
        ArgumentException.ThrowIfNullOrWhiteSpace(endpoint);

        return new(name, Hash(endpoint));
    }

    private static Target SelectTarget()
    {
        var context = CurrentContext();
        var ids = Docker("ps", "--all", "--filter", "label=com.docker.compose.project", "--format", "{{.ID}}");
        var groups = ids.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(id => Inspect("container", id)!.Value)
            .GroupBy(ComposeService);
        var targets = groups.Where(group => group.Count() == 1)
            .Select(group => ReadTarget(group.Single(), context))
            .OfType<Target>()
            .ToArray();

        Require(targets.Length > 0, "No eligible Compose service with a named /data volume was found.");
        Console.WriteLine("Select a development Compose installation:");

        return Select("Installation", targets, item =>
            $"{item.Id.Project}/{item.Id.Service} volume={item.Id.Volume} image={item.Image}");
    }

    private static (string? Project, string? Service) ComposeService(JsonElement container)
    {
        var labels = container.GetProperty("Config").GetProperty("Labels");

        return (labels.GetProperty("com.docker.compose.project").GetString(),
            labels.TryGetProperty("com.docker.compose.service", out var service) ? service.GetString() : null);
    }

    private static Target? ReadTarget(JsonElement container, Context context)
    {
        var (project, service) = ComposeService(container);
        var mounts = container.GetProperty("Mounts");
        var env = container.GetProperty("Config").GetProperty("Env").EnumerateArray()
            .Select(item => item.GetString()!.Split('=', 2))
            .ToDictionary(pair => pair[0], pair => pair[1]);

        if (string.IsNullOrEmpty(project) || string.IsNullOrEmpty(service) || mounts.GetArrayLength() != 1 ||
            mounts[0].GetProperty("Type").GetString() != "volume" || !mounts[0].GetProperty("RW").GetBoolean() ||
            mounts[0].GetProperty("Destination").GetString() != "/data" || env.GetValueOrDefault("MONKEY_DATA_PATH", "/data") != "/data")
        {
            return null;
        }

        var volume = mounts[0].GetProperty("Name").GetString()!;
        var details = Inspect("volume", volume)!.Value;
        RequireLocalVolume(details);
        var created = details.GetProperty("CreatedAt").GetString();
        ArgumentException.ThrowIfNullOrWhiteSpace(created);
        var id = new Designation(context, project, service, volume, created);

        return new(id, container.GetProperty("Id").GetString()!, container.GetProperty("Image").GetString()!, new()
        {
            ["TZ"] = env.GetValueOrDefault("TZ", "UTC"),
            ["MONKEY_CURRENCY"] = env.GetValueOrDefault("MONKEY_CURRENCY", "EUR"),
            ["MONKEY_DEFAULT_LOCALE"] = env.GetValueOrDefault("MONKEY_DEFAULT_LOCALE", "de-DE"),
            ["MONKEY_TRANSACTION_RETENTION_MONTHS"] = env.GetValueOrDefault("MONKEY_TRANSACTION_RETENTION_MONTHS", "6"),
            ["MONKEY_PUBLIC_URL"] = env.GetValueOrDefault("MONKEY_PUBLIC_URL", "")
        });
    }

    private static string Users(string volume) =>
        Docker("ps", "--all", "--no-trunc", "--filter", $"volume={volume}", "--format", "{{.ID}}");

    private static void Verify(Target target)
    {
        var container = Inspect("container", target.Container)!.Value;
        var current = ReadTarget(container, CurrentContext());
        Require(current?.Id == target.Id && current.Image == target.Image && current.Settings.SequenceEqual(target.Settings),
            "Compose target, context, image or configuration changed. Reset refused.");
        Require(Users(target.Id.Volume) == target.Container, "Volume is attached to an unrelated container.");
        Require(!container.GetProperty("State").GetProperty("Running").GetBoolean(), "Stop the selected Compose service before resetting.");
    }

    private static void TransferVolume(Target target, string? stage)
    {
        RejectLinks(Transfer);
        string[] source = stage is null ? [] : ["--mount", $"type=volume,source={stage},target=/source,readonly"];
        Docker(["run", "--rm", "--network", "none", "--user", "10001:10001", "--entrypoint", "bash",
            "--mount", $"type=volume,source={target.Id.Volume},target=/target",
            "--mount", $"type=bind,source={Transfer},target=/transfer.sh,readonly",
            .. source, target.Image, "/transfer.sh", stage is null ? "check" : "replace"]);
    }

    private static void Reset(Target target, string scenario, string password, string marker)
    {
        var token = Guid.NewGuid().ToString();
        var stage = $"pm-scenario-stage-{Guid.NewGuid()}";
        Console.WriteLine($"Temporary staging volume {stage}");
        Docker("volume", "create", "--label", $"{StageLabel}={token}", stage);
        var storage = Inspect("volume", stage)!.Value;
        Require(HasLabel(storage, StageLabel, token), "Unowned staging volume.");
        RequireLocalVolume(storage);

        try
        {
            Docker("run", "--rm", "--network", "none", "--user", "0:0", "--entrypoint", "sh",
                "--mount", $"type=volume,source={stage},target=/data", target.Image,
                "-c", "chown 10001:10001 /data && chmod 700 /data");
            Populate(target.Image, stage, scenario, target.Settings, password);
            Verify(target);
            TransferVolume(target, null);
            Verify(target);

            if (!File.Exists(marker))
            {
                WritePrivate(marker, target.Id);
            }

            try
            {
                TransferVolume(target, stage);
                Verify(target);
                File.Delete(marker);
            }
            catch
            {
                Console.Error.WriteLine("Reset incomplete. Do not start the installation. Explicitly retry the wizard. Previous data may be lost.");
                throw;
            }
        }
        finally
        {
            Require(HasLabel(Inspect("volume", stage)!.Value, StageLabel, token) && Users(stage).Length == 0,
                "Refusing to remove an unowned or in-use staging volume.");
            Docker("volume", "rm", stage);
        }
    }
}
