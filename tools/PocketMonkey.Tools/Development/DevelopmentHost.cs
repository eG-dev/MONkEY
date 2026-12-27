using System.Globalization;
using System.Net;
using System.Net.Sockets;
using PocketMonkey.Tools.Commands;

namespace PocketMonkey.Tools.Development;

internal static class DevelopmentHost
{
    public static Dictionary<string, string> EnvironmentVariables(string root, int webPort)
    {
        return new()
        {
            ["ASPNETCORE_ENVIRONMENT"] = "Development",
            ["MONKEY_DATA_PATH"] = Path.Combine(root, ".local", "dev"),
            ["MONKEY_PUBLIC_URL"] = $"http://127.0.0.1:{webPort}",
            ["MONKEY_TRUSTED_PROXIES"] = "",
            ["MONKEY_DEFAULT_LOCALE"] = Environment.GetEnvironmentVariable("MONKEY_DEFAULT_LOCALE") ?? "de-DE",
            ["MONKEY_CURRENCY"] = Environment.GetEnvironmentVariable("MONKEY_CURRENCY") ?? "EUR",
            ["TZ"] = Environment.GetEnvironmentVariable("TZ") ?? "Europe/Berlin",
            ["DOTNET_WATCH_SUPPRESS_LAUNCH_BROWSER"] = "1",
            ["DOTNET_WATCH_SUPPRESS_BROWSER_REFRESH"] = "1",
            ["RestoreLockedMode"] = "true"
        };
    }

    public static int Watch(string root, string[] args)
    {
        var options = CommandLine.Options(args, "--web-port");
        var port = options.GetValueOrDefault("--web-port", "4180");

        if (!ushort.TryParse(port, NumberStyles.None, CultureInfo.InvariantCulture, out var webPort) || webPort == 0)
        {
            throw new ArgumentException("--web-port must be an integer between 1 and 65535.");
        }

        try
        {
            using var probe = new TcpListener(IPAddress.Loopback, webPort);
            probe.Start();
        }
        catch (SocketException error)
        {
            throw new InvalidOperationException($"Port {webPort} is unavailable. Choose another --web-port.", error);
        }

        var environment = EnvironmentVariables(root, webPort);
        var origin = environment["MONKEY_PUBLIC_URL"];
        Console.WriteLine($"POCKET MONkEY development at {origin}");
        Console.WriteLine($"Persistent development data in {environment["MONKEY_DATA_PATH"]}");
        Console.WriteLine("Blazor watches for changes. Ctrl+C stops the host.");

        return CommandLine.Run("dotnet",
            ["watch", "--project", "app/PocketMonkey.Host", "--non-interactive", "run", "--no-launch-profile", "--urls", origin],
            environment);
    }
}
