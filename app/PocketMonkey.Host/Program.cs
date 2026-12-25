using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using MudBlazor.Services;
using PocketMonkey.Host.Components.About;
using PocketMonkey.Host.Components.Interop;
using PocketMonkey.Host.Components.Localization;
using PocketMonkey.Host.Components.State;
using PocketMonkey.Host.Components;
using PocketMonkey.Host.Configuration;
using PocketMonkey.Host.Endpoints;
using PocketMonkey.Host.Health;
using PocketMonkey.Host.HostedServices;
using PocketMonkey.Host.Identity;
using PocketMonkey.Host.Operations;
using PocketMonkey.Host.Services;
using PocketMonkey.Host.Startup;
using PocketMonkey.Storage;

var builder = WebApplication.CreateBuilder(args);
var isOperatorCommand = args.Length > 0 && args[0] is "bootstrap-manager" or "recover-manager";

InstanceSettings settings;

try
{
    settings = InstanceSettings.Read(builder.Configuration, builder.Environment);
    settings.PrepareStorage();
}
catch (InvalidOperationException exception)
{
    Console.Error.WriteLine(exception.Message);
    Environment.ExitCode = 1;
    return;
}

if (args.Length > 0 && args[0] == "import-financial")
{
    if (args is not ["import-financial", var snapshotPath])
    {
        Console.Error.WriteLine("Usage: import-financial <absolute-json-path>");
        Environment.ExitCode = 1;
        return;
    }

    Environment.ExitCode = await FinancialImportCommand.RunAsync(settings, snapshotPath, CancellationToken.None);
    return;
}

builder.Logging.ClearProviders();

if (isOperatorCommand)
{
    builder.Logging.AddSimpleConsole(options => options.SingleLine = true);
}
else
{
    builder.Logging.AddJsonConsole();
}

builder.Logging.SetMinimumLevel(isOperatorCommand ? LogLevel.Warning : settings.LogLevel);
builder.Logging.AddFilter("Microsoft.EntityFrameworkCore", LogLevel.Warning);

builder.Services.AddSingleton(settings);
builder.Services.AddProblemDetails();

builder.Services
    .AddRazorComponents()
    .AddInteractiveServerComponents();

builder.Services.AddCascadingAuthenticationState();
builder.Services.AddMudServices();
builder.Services.AddLocalization();
builder.Services.AddSingleton<BuildInformation>();
builder.Services.AddScoped<DisplayText>();
builder.Services.AddScoped<OperationStatus>();
builder.Services.AddScoped<BrowserInterop>();
builder.Services.AddScoped<WorkspaceAccess>();

builder.Services.AddOpenApi();
builder.Services.AddLocalIdentity(builder.Environment.IsDevelopment());
builder.Services.AddScoped<AccountAdministration>();
builder.Services.AddScoped<MemberAccountAssignments>();
builder.Services.AddScoped<LedgerAdministration>();
builder.Services.AddScoped<AccountImages>();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddScoped<AllowanceAdministration>();
builder.Services.AddScoped<AllowanceExecutor>();
builder.Services.AddScoped<TransactionRetention>();
builder.Services.AddScoped<FinancialSnapshotService>();

if (!isOperatorCommand && settings.ExportPath is { } exportPath)
{
    var exportStore = new FinancialExportStore(exportPath, settings.ExportKeepCount);
    exportStore.Prepare();
    builder.Services.AddSingleton(exportStore);
    builder.Services.AddHostedService<FinancialExportWorker>();
}

if (!isOperatorCommand)
{
    builder.Services.AddHostedService<OrphanCleanup>();
    builder.Services.AddHostedService<AllowanceWorker>();
    builder.Services.AddHostedService<TransactionRetentionWorker>();
}

builder.Services.AddDbContext<PocketMonkeyDbContext>(options => options.UseSqlite(settings.ConnectionString));

builder.Services
    .AddHealthChecks()
    .AddCheck<StorageReadinessCheck>("storage");

builder.Services
    .AddDataProtection()
    .SetApplicationName("POCKET MONkEY")
    .PersistKeysToFileSystem(new DirectoryInfo(settings.KeysPath));

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();

var publicOrigin = app.Environment.IsDevelopment()
    ? null
    : new Uri(builder.Configuration["MONKEY_PUBLIC_URL"]!);

app.Use(async (context, next) =>
{
    context.Response.Headers.CacheControl = "no-store";

    context.Response.Headers.XContentTypeOptions = "nosniff";

    var request = context.Request;

    if (publicOrigin != null)
    {
        if (!string.Equals(request.Host.Value, publicOrigin.Authority, StringComparison.OrdinalIgnoreCase)
            && request.Host.Host is not ("127.0.0.1" or "localhost"))
        {
            context.Response.StatusCode = StatusCodes.Status400BadRequest;
            return;
        }

        // TLS terminates at the reverse proxy. Ignore client-supplied forwarding headers.
        request.Scheme = publicOrigin.Scheme;
    }

    if (HttpMethods.IsPut(request.Method)
        && request.Path.StartsWithSegments("/api/accounts")
        && request.Path.Value!.EndsWith("/image", StringComparison.OrdinalIgnoreCase)
        && request.ContentLength > 30_000_000)
    {
        context.Response.StatusCode = StatusCodes.Status413PayloadTooLarge;
        await context.Response.WriteAsJsonAsync(new { code = "image_too_large" }, context.RequestAborted);
        return;
    }

    if (request.Path.StartsWithSegments("/_blazor")
        && request.Headers.Origin.Count > 0
        && !string.Equals(request.Headers.Origin, $"{request.Scheme}://{request.Host}", StringComparison.OrdinalIgnoreCase))
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return;
    }

    await next(context);
});

await BackendInitialization.InitializeAsync(app.Services, app.Lifetime.ApplicationStopping);

if (isOperatorCommand)
{
    Environment.ExitCode = await OperatorCommands.RunAsync(app.Services, args[0], app.Lifetime.ApplicationStopping);

    return;
}

app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.UseAntiforgery();
app.MapStaticAssets();

app.MapGet("/about/{file}", (string file) =>
    {
        return file is "build-info.json" or "third-party.json" or "project-license.json"
            ? Results.File(Path.Combine(AppContext.BaseDirectory, "wwwroot", "about", file), "application/json")
            : Results.NotFound();
    });

app.MapGet("/licenses/{file}", (string file) =>
    {
        return file is "AGPL-3.0-only.txt" or "THIRD-PARTY-NOTICES.txt"
            ? Results.File(Path.Combine(AppContext.BaseDirectory, "wwwroot", "about", file), "text/plain; charset=utf-8")
            : Results.NotFound();
    });

app.MapRazorComponents<App>()
    .AddInteractiveServerRenderMode()
    .Add(endpoint =>
    {
        foreach (var options in endpoint.Metadata.OfType<Microsoft.AspNetCore.Http.Connections.HttpConnectionDispatcherOptions>())
        {
            options.CloseOnAuthenticationExpiration = true;
        }
    });

app.Use(async (context, next) =>
{
    if (context.Request.Path.StartsWithSegments("/api") && context.GetEndpoint() is not RouteEndpoint)
    {
        context.Response.StatusCode = StatusCodes.Status404NotFound;
        return;
    }

    if (context.Request.Path.StartsWithSegments("/api") &&
        !HttpMethods.IsGet(context.Request.Method) && !HttpMethods.IsHead(context.Request.Method))
    {
        try
        {
            await context.RequestServices
                .GetRequiredService<IAntiforgery>()
                .ValidateRequestAsync(context);
        }
        catch (AntiforgeryValidationException)
        {
            context.Response.StatusCode = StatusCodes.Status400BadRequest;
            await context.Response.WriteAsJsonAsync(new { code = "csrf_invalid" }, context.RequestAborted);

            return;
        }
    }

    await next(context);
});

app.MapGet("/health/live", () => Results.Ok(new { status = "healthy" }));
app.MapHealthChecks("/health/ready");

app.MapAuthentication();
app.MapFirstManagerSetup();
app.MapUsers();
app.MapAccounts();
app.MapAccountImages();
app.MapOpeningBalances();
app.MapTransactions();
app.MapAllowances();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.Run();
