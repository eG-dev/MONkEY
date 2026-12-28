using System.Diagnostics;
using System.Globalization;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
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

        var environment = EnvironmentVariables(root, webPort);
        var origin = environment["MONKEY_PUBLIC_URL"];
        var start = CommandLine.StartInfo("dotnet",
            ["watch", "--project", "app/PocketMonkey.Host", "--non-interactive", "run", "--no-launch-profile", "--urls", origin],
            environment);
        start.WorkingDirectory = root;

        Console.WriteLine($"POCKET MONkEY development at {origin}");
        Console.WriteLine($"Persistent development data in {environment["MONKEY_DATA_PATH"]}");
        Console.WriteLine("Blazor watches for changes. Automatic restart enabled. Ctrl+C stops the host.");

        using var stop = new CancellationTokenSource();
        void Stop(PosixSignalContext context)
        {
            context.Cancel = true;
            stop.Cancel();
        }

        using var interrupt = PosixSignalRegistration.Create(PosixSignal.SIGINT, Stop);
        using var terminate = PosixSignalRegistration.Create(PosixSignal.SIGTERM, Stop);
        return Supervise(start, webPort, stop.Token);
    }

    internal static int Supervise(ProcessStartInfo start, int port, CancellationToken stop)
    {
        const int limit = 10;
        var failures = 0;
        while (!stop.IsCancellationRequested)
        {
            EnsurePortAvailable(port);
            using var watcher = Process.Start(start)!;
            try
            {
                // dotnet watch can stay alive waiting for edits after the web host exits.
                var offline = Stopwatch.StartNew();
                var online = new Stopwatch();
                while (!watcher.WaitForExit(2000) && !stop.IsCancellationRequested)
                {
                    if (Listening(port))
                    {
                        offline.Reset();
                        online.Start();
                        if (failures > 0 && online.Elapsed >= TimeSpan.FromSeconds(30))
                        {
                            failures = 0;
                            Console.WriteLine("Development server stable. Restart counter reset.");
                        }
                    }
                    else
                    {
                        online.Reset();
                        offline.Start();
                        if (offline.Elapsed >= TimeSpan.FromSeconds(60))
                        {
                            Console.Error.WriteLine($"Development server unavailable on port {port} for 60 seconds.");
                            break;
                        }
                    }
                }

                if (!stop.IsCancellationRequested && watcher.HasExited)
                {
                    Console.Error.WriteLine($"dotnet watch exited with code {watcher.ExitCode}.");
                }
            }
            finally
            {
                if (!watcher.HasExited)
                {
                    try
                    {
                        watcher.Kill(entireProcessTree: true);
                    }
                    catch (InvalidOperationException) when (watcher.HasExited)
                    {
                        // Ctrl+C can reach dotnet watch at the same time.
                    }
                    watcher.WaitForExit();
                }
            }

            if (stop.IsCancellationRequested)
            {
                break;
            }

            if (++failures >= limit)
            {
                Console.Error.WriteLine($"Stopping after {limit} consecutive failed development runs. Check the errors above.");
                return 1;
            }

            var seconds = Math.Min(30, 1 << failures);
            Console.Error.WriteLine($"Development run failed ({failures}/{limit}). Restarting in {seconds}s. Ctrl+C to stop.");
            stop.WaitHandle.WaitOne(TimeSpan.FromSeconds(seconds));
        }

        return 0;
    }

    private static bool Listening(int port)
    {
        using var client = new TcpClient();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(1));
        try
        {
            client.ConnectAsync(IPAddress.Loopback, port, timeout.Token).AsTask().GetAwaiter().GetResult();
            return true;
        }
        catch (OperationCanceledException)
        {
            return false;
        }
        catch (SocketException)
        {
            return false;
        }
    }

    private static void EnsurePortAvailable(int port)
    {
        try
        {
            using var probe = new TcpListener(IPAddress.Loopback, port);
            probe.Start();
        }
        catch (SocketException error)
        {
            throw new InvalidOperationException($"Port {port} is unavailable. Choose another --web-port.", error);
        }
    }
}
