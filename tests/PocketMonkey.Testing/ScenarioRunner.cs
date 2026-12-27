using System.Diagnostics;
using System.Text;
using System.Text.RegularExpressions;

namespace PocketMonkey.Testing;

public static class ScenarioRunner
{
    public static string Fixtures => Path.Combine(Containers.Root, "tests", "fixtures", "financial-snapshots");

    public static CommandResult Load(params string[] args) =>
        RunAsync(Containers.Root, null, "", args).GetAwaiter().GetResult();

    public static async Task<CommandResult> RunAsync(string directory, string? project, string answers, params string[] args)
    {
        var configuration = Directory.GetParent(AppContext.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar))!.Name;
        var assembly = Path.Combine(Containers.Root, "tools", "PocketMonkey.Tools", "bin", configuration, "net11.0", "PocketMonkey.Tools.dll");
        var start = new ProcessStartInfo("dotnet")
        {
            WorkingDirectory = directory,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
            ArgumentList = { assembly, "scenario" }
        };

        foreach (var arg in args)
        {
            start.ArgumentList.Add(arg);
        }

        using var process = Process.Start(start)!;
        using var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(2));
        var error = process.StandardError.ReadToEndAsync(timeout.Token);
        var output = new StringBuilder();

        try
        {
            if (project is not null)
            {
                var buffer = new char[2048];

                while (!output.ToString().Contains("Installation number: "))
                {
                    var count = await process.StandardOutput.ReadAsync(buffer, timeout.Token);

                    if (count == 0)
                    {
                        throw new InvalidOperationException(await error);
                    }

                    output.Append(buffer, 0, count);
                }

                var choice = Regex.Match(output.ToString(), $@"(?m)^(\d+): {Regex.Escape(project)}/app ");

                if (!choice.Success)
                {
                    throw new InvalidOperationException("Temporary test Compose service not found.");
                }

                process.StandardInput.WriteLine(choice.Groups[1].Value);
                process.StandardInput.Write(answers);
            }

            process.StandardInput.Close();
            output.Append(await process.StandardOutput.ReadToEndAsync(timeout.Token));
            await process.WaitForExitAsync(timeout.Token);

            return new(process.ExitCode, output.ToString(), await error);
        }
        finally
        {
            if (!process.HasExited)
            {
                process.Kill(true);
            }
        }
    }
}
