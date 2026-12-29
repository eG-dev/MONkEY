using System.Net;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Yarp.ReverseProxy.Forwarder;
using static PocketMonkey.Testing.Containers;

namespace PocketMonkey.Testing;

public sealed class AppInstance : IAsyncDisposable
{
    private readonly HttpMessageInvoker transport = new(new SocketsHttpHandler
    {
        UseProxy = false,
        UseCookies = false,
        AllowAutoRedirect = false,
        PooledConnectionLifetime = TimeSpan.Zero
    });

    private readonly X509Certificate2 certificate = CreateCertificate();
    private WebApplication? proxy;
    private bool created;

    public string Container { get; } = $"monkey-e2e-{Guid.NewGuid():N}";
    public string Volume => $"{Container}-data";
    public string Origin => proxy!.Urls.Single();
    public string Upstream { get; private set; } = "";

    public async Task InitializeAsync(string currency = "EUR", int? retentionMonths = null, string locale = "en-US", string? snapshot = null)
    {
        Docker("volume", "create", Volume);
        created = true;
        await RunAsync(currency, retentionMonths, locale, snapshot);
        await StartProxyAsync();
    }

    public async Task InitializeProxyAsync(string existingContainer)
    {
        Upstream = Address(existingContainer);
        await WaitReadyAsync(Upstream);
        await StartProxyAsync();
    }

    private async Task StartProxyAsync()
    {
        var builder = WebApplication.CreateSlimBuilder();
        builder.Logging.ClearProviders();
        builder.WebHost.ConfigureKestrel(options =>
            options.Listen(IPAddress.Loopback, 0, listen => listen.UseHttps(certificate)));
        builder.Services.AddHttpForwarder();
        proxy = builder.Build();
        var forwarder = proxy.Services.GetRequiredService<IHttpForwarder>();

        proxy.Run(async context =>
        {
            var target = context.Features.Get<IHttpRequestFeature>()?.RawTarget;

            if (target is null || !target.StartsWith('/') || target.StartsWith("//", StringComparison.Ordinal) || target.Contains('\\'))
            {
                context.Response.StatusCode = 400;
                return;
            }

            await forwarder.SendAsync(context, Upstream, transport, ForwarderRequestConfig.Empty, HttpTransformer.Empty);
        });

        await proxy.StartAsync();
    }

    public async Task RunAsync(string currency, int? retentionMonths = null, string locale = "en-US", string? snapshot = null)
    {
        string[] retention = retentionMonths.HasValue
            ? ["-e", $"MONKEY_TRANSACTION_RETENTION_MONTHS={retentionMonths}"]
            : [];

        var timezone = snapshot == null ? "Europe/Berlin" : "UTC";
        string[] settings = ["-e", "MONKEY_PUBLIC_URL=https://localhost", "-e", $"TZ={timezone}",
            "-e", $"MONKEY_DEFAULT_LOCALE={locale}", "-e", $"MONKEY_CURRENCY={currency}",
            .. retention, "--mount", $"type=volume,source={Volume},target=/data"];

        if (snapshot != null)
        {
            Docker(["run", "--rm", "--network", "none", "--entrypoint", "dotnet", .. settings,
                "--mount", $"type=bind,source={FinancialSnapshots},target=/fixtures,readonly",
                Image, "/app/PocketMonkey.Host.dll", "import-financial", $"/fixtures/{snapshot}"]);
        }

        Docker(["run", "-d", "--name", Container, "-p", "127.0.0.1::8080", .. settings, Image]);
        await RefreshAsync();
    }

    public async Task StartAsync(bool restart = false)
    {
        Docker(restart ? "restart" : "start", Container);
        await RefreshAsync();
    }

    private async Task RefreshAsync()
    {
        Upstream = Address(Container);
        await WaitReadyAsync(Upstream);
    }

    public CommandResult Operator(string command, Credentials account, string? confirmation = null) =>
        Execute($"{account.Username}\n{account.Password}\n{confirmation ?? account.Password}\n", "exec", "-i",
            "--user", "10001:10001", Container, "dotnet", "/app/PocketMonkey.Host.dll", command);

    public Credentials BootstrapManager()
    {
        var account = Credentials.Create();
        Operator("bootstrap-manager", account).EnsureSuccess();

        return account;
    }

    public string Probe(params string[] args) => Docker([.. ProbeCommand(Volume), .. args]);

    public async Task WithWriteFailureAsync(string operation, Func<Task> action)
    {
        Probe("write-failure", operation);

        try
        {
            await action();
        }
        finally
        {
            Probe("write-failure", "restore");
        }
    }

    public async ValueTask DisposeAsync()
    {
        try
        {
            if (proxy != null)
            {
                await proxy.StopAsync(TimeSpan.FromSeconds(2));
                await proxy.DisposeAsync();
            }
        }
        finally
        {
            certificate.Dispose();
            transport.Dispose();

            if (created)
            {
                Execute(null, "rm", "-f", Container);
                Docker("volume", "rm", Volume);
            }
        }
    }

    private static X509Certificate2 CreateCertificate()
    {
        using var key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        var request = new CertificateRequest("CN=localhost", key, HashAlgorithmName.SHA256);
        var names = new SubjectAlternativeNameBuilder();
        names.AddIpAddress(IPAddress.Loopback);
        names.AddDnsName("localhost");
        request.CertificateExtensions.Add(names.Build());

        using var certificate = request.CreateSelfSigned(DateTimeOffset.UtcNow.AddMinutes(-5), DateTimeOffset.UtcNow.AddDays(1));

        // Windows Schannel needs a key container for the server handshake.
        return X509CertificateLoader.LoadPkcs12(certificate.Export(X509ContentType.Pfx), null);
    }
}
