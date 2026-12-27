using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using PocketMonkey.Tools.Commands;
using PocketMonkey.Tools.Wiki;
using YamlDotNet.Serialization;

namespace PocketMonkey.Tools.Repository;

internal sealed class RepositoryChecks : ICommand
{
    public IEnumerable<string> Names => ["wiki", "check-wiki", "check-docs", "test-migration-layout", "verify-workflows", "deployment-json"];

    public int Run(string command, string[] args)
    {
        if (command != "wiki" && args.Length != 0)
        {
            throw new ArgumentException($"Unexpected arguments for {command}.");
        }

        switch (command)
        {
            case "wiki":
                WikiPublication.Run(args);
                break;

            case "check-wiki":
                WikiChecks.Run();
                break;

            case "check-docs":
                Documentation.Check();
                break;

            case "test-migration-layout":
                MigrationLayout("app/PocketMonkey.Storage/Migrations");
                CheckMigrationFixtures();
                break;

            case "verify-workflows":
                WorkflowChecks.Run();
                break;

            case "deployment-json":
                var deployment = ReadYaml(File.ReadAllText("deploy/compose.yaml"));
                Require(deployment["services"]!["app"]!.AsObject().Remove("build"), "Compose build section is missing.");
                Directory.CreateDirectory(".local/rehearsal");
                File.WriteAllText(".local/rehearsal/deployment.json", deployment.ToJsonString(new JsonSerializerOptions { WriteIndented = true }) + "\n");
                break;

            default:
                throw new ArgumentException(command);
        }

        return 0;
    }

    internal static JsonObject ReadYaml(string source)
    {
        var document = new DeserializerBuilder()
            .WithDuplicateKeyChecking()
            .Build()
            .Deserialize<Dictionary<string, object>>(source);

        return JsonSerializer.SerializeToNode(document)?.AsObject() ?? throw new InvalidDataException("Expected a YAML mapping.");
    }

    internal static void Require(bool valid, string message)
    {
        if (!valid)
        {
            throw new InvalidDataException(message);
        }
    }

    internal static void Reject(Action action, string reason)
    {
        try
        {
            action();
        }
        catch (InvalidDataException)
        {
            return;
        }

        throw new InvalidOperationException($"Unexpectedly accepted {reason}.");
    }

    private static void MigrationLayout(string path)
    {
        var files = new HashSet<string>(StringComparer.Ordinal);
        foreach (var item in new DirectoryInfo(path).EnumerateFileSystemInfos())
        {
            Require(item is FileInfo && item.LinkTarget == null, "Keep EF files directly in Migrations.");

            if (item.Extension == ".cs")
            {
                files.Add(item.Name);
            }
        }

        var snapshots = 0;

        foreach (var name in files)
        {
            var source = File.ReadAllText(Path.Combine(path, name));
            Require(Regex.IsMatch(source, @"\bnamespace PocketMonkey\.Storage\.Migrations\s*[;{]"), $"Incorrect EF namespace in {name}.");

            if (Regex.IsMatch(source, @"\bclass\s+\w+\s*:\s*ModelSnapshot\b"))
            {
                snapshots++;
                continue;
            }

            var counterpart = name.EndsWith(".Designer.cs", StringComparison.Ordinal)
                ? name[..^".Designer.cs".Length] + ".cs"
                : name[..^3] + ".Designer.cs";
            Require(files.Contains(counterpart), $"Missing migration file {counterpart}.");
        }

        Require(snapshots == 1, "Keep exactly one EF model snapshot.");
    }

    private static void CheckMigrationFixtures()
    {
        var temp = Directory.CreateTempSubdirectory("pocket-monkey-migrations-");

        try
        {
            const string valid = "namespace PocketMonkey.Storage.Migrations; class Example {}";
            const string snapshot = "namespace PocketMonkey.Storage.Migrations; class Snapshot : ModelSnapshot {}";
            void Write(string name, string content) => File.WriteAllText(Path.Combine(temp.FullName, name), content);
            void Check() => MigrationLayout(temp.FullName);

            Write("Example.cs", valid);
            Write("Snapshot.cs", snapshot);
            Reject(Check, "missing migration designer");
            Write("Example.Designer.cs", valid);
            Check();

            Write("Example.cs", "namespace Wrong; class Example {}");
            Reject(Check, "invalid namespace");
            Write("Example.cs", valid);
            Write("Other.cs", snapshot);
            Reject(Check, "extra snapshot");
            File.Delete(Path.Combine(temp.FullName, "Other.cs"));
            temp.CreateSubdirectory("Nested");
            Reject(Check, "nested directory");
        }
        finally
        {
            temp.Delete(true);
        }

        Console.WriteLine("Verified EF namespaces, migration pairs, snapshot and invalid layouts.");
    }
}
