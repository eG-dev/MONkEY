using PocketMonkey.Tools.Commands;

namespace PocketMonkey.Tools.Testing;

internal sealed class TestCommand : ICommand
{
    public IEnumerable<string> Names => ["test", "install-browser"];

    public int Run(string command, string[] args)
    {
        if (command == "install-browser")
        {
            CommandLine.Options(args);
            var installer = Path.GetFullPath("tests/PocketMonkey.E2E/bin/Release/net11.0/playwright.ps1");
            if (!File.Exists(installer))
            {
                throw new InvalidOperationException("Build the solution in Release before installing Chromium.");
            }

            var installerArguments = new List<string> { "-NoProfile", "-File", installer, "install", "chromium", "--only-shell" };
            if (OperatingSystem.IsLinux())
            {
                installerArguments.Add("--with-deps");
            }

            return CommandLine.Run("pwsh", installerArguments);
        }

        var options = CommandLine.Options(args, "--shard");
        var shard = options.GetValueOrDefault("--shard", "all");
        var filter = shard switch
        {
            "all" => null,
            "smoke" => "TestCategory=Smoke",
            "1/3" => "FullyQualifiedName~.Shell.|FullyQualifiedName~.Authentication.",
            "2/3" => "FullyQualifiedName~.Accounts.",
            "3/3" => "FullyQualifiedName~.Ledger.|FullyQualifiedName~.Recovery.",
            _ => throw new ArgumentException($"Unsupported test shard '{shard}'.")
        };

        var result = 0;
        if (shard is "all" or "1/3" or "smoke")
        {
            result |= RunTests("Integration", shard == "smoke" ? "TestCategory=Smoke" : null, false);
        }

        result |= RunTests("E2E", filter, false);

        if (shard != "smoke")
        {
            var mobile = filter == null ? "TestCategory=Responsive" : $"({filter})&TestCategory=Responsive";
            result |= RunTests("E2E", mobile, true);
        }

        return result == 0 ? 0 : 1;
    }

    private static int RunTests(string project, string? filter, bool mobile)
    {
        var variant = mobile ? "mobile" : "desktop";
        var directory = Path.GetFullPath(Path.Combine("tests", "TestResults", project, variant));
        var args = new List<string>
        {
            "test", $"tests/PocketMonkey.{project}", "-c", "Release", "--no-build",
            "--results-directory", directory, "--logger", "trx"
        };

        if (filter != null)
        {
            args.AddRange(["--filter", filter]);
        }

        if (OperatingSystem.IsLinux())
        {
            args.AddRange(["--", "MSTest.Parallelize.Workers=1"]);
        }

        return CommandLine.Run("dotnet", args, new() { ["MONKEY_MOBILE"] = mobile ? "1" : "0" });
    }
}
