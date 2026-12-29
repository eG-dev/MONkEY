using System.Globalization;
using PocketMonkey.Tools.Build;
using PocketMonkey.Tools.Development;
using Spectre.Console;
using static PocketMonkey.Tools.ConsoleApplication.InteractiveMenu;

namespace PocketMonkey.Tools.ConsoleApplication;

internal static class CommandArguments
{
    public static string[]? Prompt(string command)
    {
        return command switch
        {
            "dev" => DevelopmentArguments(),
            "prepare-about" or "build-image" => BuildArguments(command),
            "prerelease" => ReleaseArguments(),
            "local-scenario" => LocalScenarioArguments(),
            "scenario" => ScenarioArguments(),
            "wiki" => WikiArguments(),
            "test" => TestArguments(),
            _ => []
        };
    }

    private static string[] DevelopmentArguments()
    {
        var port = AnsiConsole.Prompt(new TextPrompt<int>("Web port")
            .DefaultValue(4180)
            .Validate(port => port is > 0 and <= 65535
                ? ValidationResult.Success()
                : ValidationResult.Error("Enter a port between 1 and 65535.")));

        return ["--web-port", port.ToString(CultureInfo.InvariantCulture)];
    }

    private static string[]? BuildArguments(string command)
    {
        var args = new List<string>();
        if (command == "build-image")
        {
            args.AddRange(["--tag", Ask("Image tag", "pocket-monkey:local")]);
        }

        var kind = Choose("Build identity", ["Development", "Release", Back]);
        if (kind == Back)
        {
            return null;
        }

        if (kind == "Release")
        {
            args.AddRange(["--release-tag", Ask("Release tag", $"v{ApplicationVersion.Read(Directory.GetCurrentDirectory())}")]);
            args.AddRange(["--repository-url", Ask("Public repository URL")]);
        }

        if (command == "prepare-about" && AnsiConsole.Confirm("Only check existing assets?", false))
        {
            args.Add("--check");
        }

        return [.. args];
    }

    private static string[]? ReleaseArguments()
    {
        var action = Choose("Release action", ["Prepare", "Tag", "Retag", Back]);

        return action switch
        {
            "Prepare" => ["--action", action, "--version", Ask("New application version")],
            "Tag" or "Retag" => ["--action", action],
            _ => null
        };
    }

    private static string[]? LocalScenarioArguments()
    {
        var scenario = Choose("Local Dev sample data", ["demo-household", .. ScenarioStorage.Names, Back]);
        return scenario == Back ? null : [scenario];
    }

    private static string[]? ScenarioArguments()
    {
        var scenario = Choose("Financial scenario", [.. ScenarioStorage.Names, Back]);
        if (scenario == Back)
        {
            return null;
        }

        var name = Ask("Disposable instance name", "manual");

        return AnsiConsole.Confirm($"Replace existing owned scenario instance {Markup.Escape(name)}?", false)
            ? [scenario, "--name", name, "--reset"]
            : [scenario, "--name", name];
    }

    private static string[]? WikiArguments()
    {
        var action = Choose("Wiki operation", ["Render local preview", "Compare existing Wiki directory", Back]);
        if (action == Back)
        {
            return null;
        }

        var output = action == "Render local preview"
            ? new[] { "--output", Ask("Output directory", ".local/wiki-preview") }
            : ["--check-directory", Ask("Wiki directory", ".local/wiki-remote")];
        var revision = AnsiConsole.Prompt(new TextPrompt<string>("Source revision (optional)").AllowEmpty());

        return string.IsNullOrWhiteSpace(revision) ? output : [.. output, "--revision", revision];
    }

    private static string[]? TestArguments()
    {
        var suite = Choose("Test suite (requires a Release build and test image)", ["Smoke", "All", "Shard 1/3", "Shard 2/3", "Shard 3/3", Back]);

        return suite switch
        {
            "All" => [],
            "Smoke" => ["--shard", "smoke"],
            Back => null,
            _ => ["--shard", suite["Shard ".Length..]]
        };
    }

    private static string Ask(string title, string? defaultValue = null)
    {
        var prompt = new TextPrompt<string>(Markup.Escape(title));
        if (defaultValue != null)
        {
            prompt.DefaultValue(defaultValue);
        }

        return AnsiConsole.Prompt(prompt);
    }
}
