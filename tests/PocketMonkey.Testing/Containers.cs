using System.Diagnostics;

namespace PocketMonkey.Testing;

public sealed record Credentials(string Username, string Password)
{
    public static Credentials Create(string username = "manager") => new(username, $"Disposable-Aa1-{Guid.NewGuid():N}"[..31]);
}

public sealed record CommandResult(int ExitCode, string Output, string Error)
{
    public string EnsureSuccess()
    {
        if (ExitCode != 0)
        {
            throw new InvalidOperationException($"Docker exited with {ExitCode}. {Error}");
        }

        return Output.Trim();
    }
}

public static class Containers
{
    public static string Image => Environment.GetEnvironmentVariable("MONKEY_TEST_IMAGE") ?? "pocket-monkey:local";

    public static string Root => Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "../../../../.."));

    public static string FinancialSnapshots => Path.Combine(Root, "tests", "fixtures", "financial-snapshots");

    public static string Docker(params string[] args) => Execute(null, args).EnsureSuccess();

    public static Process Launch(params string[] args)
    {
        var start = new ProcessStartInfo("docker")
        {
            WorkingDirectory = Root,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
            CreateNoWindow = true
        };

        foreach (var argument in args)
        {
            start.ArgumentList.Add(argument);
        }

        return Process.Start(start) ?? throw new InvalidOperationException("Failed to start Docker.");
    }

    public static CommandResult Execute(string? input, params string[] args)
    {
        using var process = Launch(args);
        var output = process.StandardOutput.ReadToEndAsync();
        var error = process.StandardError.ReadToEndAsync();

        process.StandardInput.Write(input);
        process.StandardInput.Close();

        if (!process.WaitForExit(90000))
        {
            process.Kill(true);
            throw new TimeoutException($"Docker {args[0]} timed out.");
        }

        return new(process.ExitCode, output.GetAwaiter().GetResult(), error.GetAwaiter().GetResult());
    }

    public static string Address(string name)
    {
        var port = Docker("inspect", "--format", "{{(index (index .NetworkSettings.Ports \"8080/tcp\") 0).HostPort}}", name);

        return $"http://127.0.0.1:{int.Parse(port)}";
    }

    public static string[] ProbeCommand(string? volume = null)
    {
        var configuration = Directory.GetParent(AppContext.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar))!.Name;
        var path = Path.Combine(Root, "tests", "integration", "RuntimeChecks", "bin", configuration, "net11.0");
        var args = new List<string>
        {
            "run", "--rm", "-i", "--network", "none", "--user", "10001:10001", "--entrypoint", "dotnet",
            "-e", "TZ=Europe/Berlin", "--mount", $"type=bind,source={path},target=/checks,readonly"
        };

        if (volume != null)
        {
            if (!System.Text.RegularExpressions.Regex.IsMatch(volume, "^monkey-e2e-[a-f0-9-]+-data$"))
            {
                throw new ArgumentException("Only temporary test volumes are allowed.", nameof(volume));
            }

            args.AddRange(["--mount", $"type=volume,source={volume},target=/data"]);
        }

        return [.. args, Image, "/checks/RuntimeChecks.dll"];
    }

    public static async Task WaitReadyAsync(string address)
    {
        using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(2) };
        var timer = Stopwatch.StartNew();

        while (timer.Elapsed < TimeSpan.FromSeconds(45))
        {
            try
            {
                using var response = await client.GetAsync($"{address}/health/ready");

                if (response.IsSuccessStatusCode)
                {
                    return;
                }
            }
            catch (Exception error) when (error is HttpRequestException or TaskCanceledException)
            {
                // Docker publishes the port before the host has finished migrating SQLite.
            }

            await Task.Delay(250);
        }

        throw new TimeoutException($"Application at {address} did not become ready.");
    }
}
