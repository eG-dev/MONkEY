using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace PocketMonkey.Tools.Build;

internal static class AboutAssets
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        WriteIndented = true,
        NewLine = "\n"
    };

    public static BuildIdentity Prepare(
        string root,
        string? tag = null,
        string? repository = null,
        bool check = false,
        Func<string, string?>? packagedInputs = null)
    {
        var snapshot = Path.Combine(root, ".build", "about");
        var generated = Path.Combine(root, ".build", "generated", "about");
        var packaged = packagedInputs is not null;
        var source = packaged ? snapshot : root;
        var version = ApplicationVersion.Read(root);
        var license = File.ReadAllBytes(Path.Combine(source, "LICENSE"));
        var hash = Convert.ToHexStringLower(SHA256.HashData(license));
        var notices = File.ReadAllBytes(Path.Combine(source, "THIRD-PARTY-NOTICES.txt"));
        var sbom = File.ReadAllBytes(Path.Combine(packaged ? Path.Combine(snapshot, "inputs") : root, DependencyOverview.FileName));
        var overview = DependencyOverview.Parse(sbom);

        if (notices.Length == 0 || license.Length == 0)
        {
            throw new InvalidDataException("License and notices must contain text.");
        }

        if (packaged && (tag is not null || repository is not null))
        {
            throw new InvalidDataException("Packaged builds must use captured provenance.");
        }

        var info = packaged
            ? JsonSerializer.Deserialize<BuildIdentity>(File.ReadAllBytes(Path.Combine(snapshot, "build-info.json")), Json)
                ?? throw new InvalidDataException("Missing packaged metadata.")
            : BuildIdentity.Capture(root, version, hash, tag, repository);
        info.Validate(version, hash);

        if (packagedInputs is not null)
        {
            foreach (var (name, value) in info.Labels())
            {
                if (packagedInputs($"MONKEY_{name}") != value)
                {
                    throw new InvalidDataException($"Docker label input disagrees with metadata for {name}.");
                }
            }
        }
        else
        {
            Output(snapshot, Path.Combine("inputs", DependencyOverview.FileName), sbom, check);
            Output(snapshot, "LICENSE", license, check);
            Output(snapshot, "THIRD-PARTY-NOTICES.txt", notices, check);
            Output(snapshot, "build-info.json", Serialize(info), check);
        }

        Output(generated, "build-info.json", Serialize(info), check);
        Output(generated, "project-license.json", Serialize(new { text = Encoding.UTF8.GetString(license) }), check);
        Output(generated, "AGPL-3.0-only.txt", license, check);
        Output(generated, "THIRD-PARTY-NOTICES.txt", notices, check);
        Output(generated, "third-party.json", Serialize(overview), check);

        return info;
    }

    private static byte[] Serialize<T>(T value) => Encoding.UTF8.GetBytes(JsonSerializer.Serialize(value, Json) + "\n");

    private static void Output(string directory, string name, byte[] bytes, bool check)
    {
        var file = Path.Combine(directory, name);

        if (check)
        {
            if (!File.ReadAllBytes(file).AsSpan().SequenceEqual(bytes))
            {
                throw new InvalidDataException($"Stale generated About asset '{file}'.");
            }

            return;
        }

        Directory.CreateDirectory(Path.GetDirectoryName(file)!);
        File.WriteAllBytes(file, bytes);
    }
}
