using PocketMonkey.Tools.Build;
using PocketMonkey.Tools.Commands;
using Spectre.Console;

namespace PocketMonkey.Tools.ConsoleApplication;

internal sealed class InteractiveMenu
{
    internal const string Back = "Back";
    private const string Exit = "Exit";
    private readonly CommandDispatcher dispatcher;

    private static readonly Dictionary<string, Dictionary<string, string>> Groups = new()
    {
        ["Development"] = new()
        {
            ["Start development server"] = "dev",
            ["Build application (Debug)"] = "build-debug",
            ["Load sample data into local development"] = "local-scenario",
            ["Create a disposable financial scenario (Docker)"] = "scenario",
            ["Reset a designated development Compose volume"] = "development-scenarios"
        },
        ["Build and release"] = new()
        {
            ["Show application version"] = "version",
            ["Generate or verify About assets"] = "prepare-about",
            ["Build production image"] = "build-image",
            ["Prepare a release branch or tag"] = "prerelease",
            ["Check About metadata and notices"] = "check-about",
            ["Check release safeguards"] = "check-prerelease"
        },
        ["Repository and Wiki"] = new()
        {
            ["Check documentation links"] = "check-docs",
            ["Check Wiki publication"] = "check-wiki",
            ["Render or compare Wiki"] = "wiki",
            ["Check database migration layout"] = "test-migration-layout",
            ["Check workflow safeguards"] = "verify-workflows",
            ["Generate deployment JSON"] = "deployment-json"
        },
        ["Tests"] = new()
        {
            ["Build solution and tests (Release)"] = "build-release",
            ["Install Chromium for tests"] = "install-browser",
            ["Run tests"] = "test"
        }
    };

    public InteractiveMenu(CommandDispatcher dispatcher)
    {
        this.dispatcher = dispatcher ?? throw new ArgumentNullException(nameof(dispatcher));
    }

    public int Run()
    {
        if (!FindRepository())
        {
            AnsiConsole.MarkupLine("[red]Open the tools from the POCKET MONkEY repository.[/]");
            return 2;
        }

        AnsiConsole.Write(new Rule("[bold maroon]POCKET MONkEY[/] [grey]Tools[/]").LeftJustified());
        AnsiConsole.MarkupLine($"[grey]{Markup.Escape(ApplicationVersion.Read(Directory.GetCurrentDirectory()))} · {Markup.Escape(Directory.GetCurrentDirectory())}[/]");
        AnsiConsole.WriteLine();

        while (true)
        {
            var group = Choose("Choose an area", [.. Groups.Keys, Exit]);
            if (group == Exit)
            {
                return 0;
            }

            var actions = Groups[group];
            var action = Choose(group, [.. actions.Keys, Back]);
            if (action == Back)
            {
                continue;
            }

            var command = actions[action];
            var arguments = CommandArguments.Prompt(command);

            if (arguments == null)
            {
                continue;
            }

            AnsiConsole.Write(new Rule($"[bold]{Markup.Escape(action)}[/]").LeftJustified());
            var result = dispatcher.Run([command, .. arguments]);
            AnsiConsole.MarkupLine(result == 0
                ? "[green]Completed.[/]"
                : $"[red]Command exited with code {result}.[/]");
            AnsiConsole.WriteLine();
        }
    }

    internal static string Choose(string title, string[] items) =>
        AnsiConsole.Prompt(new SelectionPrompt<string>()
            .Title(Markup.Escape(title))
            .PageSize(12)
            .AddChoices(items));

    private static bool FindRepository()
    {
        foreach (var start in new[] { Directory.GetCurrentDirectory(), AppContext.BaseDirectory })
        {
            for (var directory = new DirectoryInfo(start); directory != null; directory = directory.Parent)
            {
                if (File.Exists(Path.Combine(directory.FullName, "PocketMonkey.slnx")))
                {
                    Directory.SetCurrentDirectory(directory.FullName);
                    return true;
                }
            }
        }

        return false;
    }
}
