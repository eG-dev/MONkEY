using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace PocketMonkey.Tools.Development;

internal static class ScenarioStorage
{
    public const string Host = "/app/PocketMonkey.Host.dll";

    public static readonly string[] Names = ["uninitialized", "signed-balances", "retained-history", "allowance-recovery"];

    public static string Fixtures => Path.GetFullPath("tests/fixtures/financial-snapshots");

    public static string State => Path.GetFullPath(".local/financial-scenarios");

    public static string Hash(string value) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(value)));

    public static string Docker(params string[] args) => Invoke(args, null, false);

    public static JsonElement? Inspect(string kind, string name, bool optional = false)
    {
        var result = Invoke([kind, "inspect", name], null, optional);

        return result.Length == 0 ? null : JsonSerializer.Deserialize<JsonElement>(result)[0];
    }

    private static string Invoke(string[] args, string? input, bool optional)
    {
        var start = new ProcessStartInfo("docker")
        {
            UseShellExecute = false,
            RedirectStandardInput = true,
            RedirectStandardError = true,
            RedirectStandardOutput = true
        };

        foreach (var argument in args)
        {
            start.ArgumentList.Add(argument);
        }

        using var process = Process.Start(start)!;
        var output = process.StandardOutput.ReadToEndAsync();
        var error = process.StandardError.ReadToEndAsync();
        process.StandardInput.Write(input);
        process.StandardInput.Close();

        if (!process.WaitForExit(120000))
        {
            process.Kill(true);
            throw new TimeoutException($"Docker {args[0]} timed out.");
        }

        var diagnostic = error.GetAwaiter().GetResult();

        if (process.ExitCode == 0)
        {
            return output.GetAwaiter().GetResult().Trim();
        }

        if (optional && diagnostic.Contains("no such", StringComparison.OrdinalIgnoreCase))
        {
            return "";
        }

        throw new InvalidOperationException(input is null ? diagnostic : "Manager bootstrap failed.");
    }

    public static void Require(bool condition, string message)
    {
        if (!condition)
        {
            throw new InvalidOperationException(message);
        }
    }

    public static void RejectLinks(string path)
    {
        for (var current = Path.GetFullPath(path); current is not null; current = Path.GetDirectoryName(current))
        {
            var attributes = new FileInfo(current).Attributes;

            if ((int)attributes != -1)
            {
                Require(!attributes.HasFlag(FileAttributes.ReparsePoint), "Scenario paths must not contain links or reparse points.");
            }
        }
    }

    public static void PrivateDirectory(string path)
    {
        RejectLinks(path);

        if (OperatingSystem.IsWindows())
        {
            Directory.CreateDirectory(path);
        }
        else
        {
            const UnixFileMode mode = UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute;
            Directory.CreateDirectory(path, mode);
            File.SetUnixFileMode(path, mode);
        }
    }

    public static void WritePrivate(string path, object data, bool overwrite = false)
    {
        RejectLinks(path);
        var options = new FileStreamOptions { Access = FileAccess.Write, Mode = FileMode.CreateNew, Share = FileShare.None };

        if (!OperatingSystem.IsWindows())
        {
            options.UnixCreateMode = UnixFileMode.UserRead | UnixFileMode.UserWrite;
        }

        var temporary = overwrite ? $"{path}.{Guid.NewGuid():N}" : path;

        using (var stream = new FileStream(temporary, options))
        {
            JsonSerializer.Serialize(stream, data, JsonSerializerOptions.Web);
            stream.Flush(true);
        }

        if (overwrite)
        {
            File.Move(temporary, path, true);
        }
    }

    public static Dictionary<string, string> Settings(string name)
    {
        Require(Names.Contains(name), "Unknown scenario.");
        var file = Path.Combine(Fixtures, name + ".json");
        RejectLinks(file);
        using var document = JsonDocument.Parse(File.ReadAllBytes(file));
        var fixture = document.RootElement;

        return new()
        {
            ["MONKEY_PUBLIC_URL"] = "https://localhost",
            ["MONKEY_DEFAULT_LOCALE"] = "en-US",
            ["TZ"] = fixture.GetProperty("timezone").GetString()!,
            ["MONKEY_CURRENCY"] = fixture.GetProperty("currency").GetString()!,
            ["MONKEY_TRANSACTION_RETENTION_MONTHS"] = fixture.GetProperty("transactionRetentionMonths").GetInt32().ToString()
        };
    }

    public static string[] EnvironmentArgs(Dictionary<string, string> settings) =>
        ["-e", "MONKEY_DATA_PATH=/data", "-e", "MONKEY_EXPORT_PATH=",
            .. settings.SelectMany(pair => new[] { "-e", $"{pair.Key}={pair.Value}" })];

    public static void Populate(string image, string volume, string scenario, Dictionary<string, string> settings, string password)
    {
        string[] args = ["run", "--rm", "--network", "none", "--entrypoint", "dotnet", .. EnvironmentArgs(settings),
            "--mount", $"type=volume,source={volume},target=/data"];

        if (scenario != "clear")
        {
            var fixture = Settings(scenario);
            Require(new[] { "TZ", "MONKEY_CURRENCY", "MONKEY_TRANSACTION_RETENTION_MONTHS" }.All(key => settings[key] == fixture[key]),
                "Scenario configuration does not match the selected installation (TZ, currency or retention).");
            Docker([.. args, "--mount", $"type=bind,source={Fixtures},target=/fixtures,readonly", image, Host,
                "import-financial", $"/fixtures/{scenario}.json"]);
        }

        Invoke([.. args, "--interactive", image, Host, "bootstrap-manager"], $"manager\n{password}\n{password}\n", false);
    }

    public static bool HasLabel(JsonElement item, string label, string value) =>
        item.TryGetProperty("Labels", out var labels) && labels.ValueKind == JsonValueKind.Object &&
        labels.TryGetProperty(label, out var actual) && actual.GetString() == value;

    public static void RequireLocalVolume(JsonElement volume)
    {
        var options = volume.GetProperty("Options");
        Require(volume.GetProperty("Driver").GetString() == "local" &&
            (options.ValueKind is JsonValueKind.Null || !options.EnumerateObject().Any()),
            "Only ordinary local Docker named volumes are supported.");
    }
}
