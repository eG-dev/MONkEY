using System.Diagnostics;
using System.Runtime.InteropServices;

namespace PocketMonkey.Tools.Commands;

internal static class CommandLine
{
    public static Dictionary<string, string> Options(string[] args, params string[] names)
    {
        var values = new Dictionary<string, string>(StringComparer.Ordinal);

        for (var index = 0; index < args.Length; index++)
        {
            var name = args[index];

            if (!names.Contains(name) || values.ContainsKey(name))
            {
                throw new ArgumentException($"Unexpected option '{name}'.");
            }

            if (name == "--check")
            {
                values.Add(name, "true");
                continue;
            }

            if (++index >= args.Length || string.IsNullOrWhiteSpace(args[index]) || args[index].StartsWith("--", StringComparison.Ordinal))
            {
                throw new ArgumentException($"Missing value for '{name}'.");
            }

            values.Add(name, args[index]);
        }

        return values;
    }

    public static string Git(string root, params string[] args) => GitWithInput(root, null, args);

    public static string GitWithInput(string root, string? input, params string[] args)
    {
        var start = new ProcessStartInfo("git")
        {
            WorkingDirectory = root,
            RedirectStandardInput = input != null,
            StandardInputEncoding = input == null ? null : new System.Text.UTF8Encoding(false),
            UseShellExecute = false,
            RedirectStandardOutput = true,
            RedirectStandardError = true
        };

        foreach (var arg in args)
        {
            start.ArgumentList.Add(arg);
        }

        using var process = Process.Start(start)!;
        var errors = process.StandardError.ReadToEndAsync();
        if (input != null)
        {
            process.StandardInput.Write(input);
            process.StandardInput.Close();
        }

        var output = process.StandardOutput.ReadToEnd();
        process.WaitForExit();

        if (process.ExitCode != 0)
        {
            throw new InvalidOperationException($"git {args[0]} failed. {errors.GetAwaiter().GetResult().Trim()}");
        }

        return output.Trim();
    }

    public static ProcessStartInfo StartInfo(string file, IEnumerable<string> args, Dictionary<string, string>? environment = null)
    {
        var start = new ProcessStartInfo(file) { UseShellExecute = false };

        foreach (var arg in args)
        {
            start.ArgumentList.Add(arg);
        }

        if (environment is not null)
        {
            foreach (var (key, value) in environment)
            {
                start.Environment[key] = value;
            }
        }

        return start;
    }

    public static int Run(string file, IEnumerable<string> args, Dictionary<string, string>? environment = null)
    {
        using var process = Process.Start(StartInfo(file, args, environment))!;

        void Stop(PosixSignalContext context)
        {
            context.Cancel = true;

            if (!process.HasExited)
            {
                process.Kill(entireProcessTree: true);
            }
        }

        using var interrupt = PosixSignalRegistration.Create(PosixSignal.SIGINT, Stop);
        using var terminate = PosixSignalRegistration.Create(PosixSignal.SIGTERM, Stop);
        process.WaitForExit();

        return process.ExitCode;
    }
}
