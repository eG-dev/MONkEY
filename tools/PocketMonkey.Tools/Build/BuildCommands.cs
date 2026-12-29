using PocketMonkey.Tools.Commands;
using PocketMonkey.Tools.Development;

namespace PocketMonkey.Tools.Build;

internal sealed class BuildCommands : ICommand
{
    public IEnumerable<string> Names => ["prepare-about", "build-image", "build-debug", "build-release", "dev", "load-demo", "version"];

    public int Run(string command, string[] args)
    {
        var root = Directory.GetCurrentDirectory();

        switch (command)
        {
            case "version":
                CommandLine.Options(args);
                Console.WriteLine(ApplicationVersion.Read(root));

                return 0;

            case "dev":
                AboutAssets.Prepare(root);

                return DevelopmentHost.Watch(root, args);

            case "load-demo":
                CommandLine.Options(args);

                return CommandLine.Run("dotnet",
                    ["run", "--project", "tests/integration/RuntimeChecks", "--no-launch-profile", "--", "load-demo"],
                    DevelopmentHost.EnvironmentVariables(root, 4180));

            case "build-debug":
                CommandLine.Options(args);
                AboutAssets.Prepare(root);

                return CommandLine.Run("dotnet", ["build", "app/PocketMonkey.Host", "-c", "Debug", "-p:RestoreLockedMode=true"]);

            case "build-release":
                CommandLine.Options(args);
                AboutAssets.Prepare(root);

                return CommandLine.Run("dotnet", ["build", "PocketMonkey.slnx", "-c", "Release", "-p:RestoreLockedMode=true"]);

            case "build-image":
                return BuildImage(root, args);

            default:
                var options = CommandLine.Options(args, "--release-tag", "--repository-url", "--check");
                var packaged = Environment.GetEnvironmentVariable("MONKEY_PACKAGED_BUILD") == "1";
                var info = AboutAssets.Prepare(root,
                    options.GetValueOrDefault("--release-tag"),
                    options.GetValueOrDefault("--repository-url"),
                    options.ContainsKey("--check"),
                    packaged ? Environment.GetEnvironmentVariable : null);
                Console.WriteLine($"About assets for {info.Kind} {info.Version} ({info.Revision ?? "unknown revision"}).");

                return 0;
        }
    }

    private static int BuildImage(string root, string[] args)
    {
        var options = CommandLine.Options(args, "--tag", "--release-tag", "--repository-url");
        var tag = options.GetValueOrDefault("--release-tag");
        var repository = options.GetValueOrDefault("--repository-url");
        var identity = AboutAssets.Prepare(root, tag, repository);
        var image = options.GetValueOrDefault("--tag", "pocket-monkey:local");
        var arguments = new List<string> { "build", "--file", "deploy/Dockerfile", "--tag", image };

        foreach (var (name, value) in identity.Labels())
        {
            arguments.Add("--build-arg");
            arguments.Add($"{name}={value}");
        }

        arguments.Add(root);
        var result = CommandLine.Run("docker", arguments);

        if (result == 0)
        {
            AboutAssets.Prepare(root, tag, repository, check: true);
        }

        return result;
    }
}
