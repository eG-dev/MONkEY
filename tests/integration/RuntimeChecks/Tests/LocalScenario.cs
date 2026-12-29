using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;
using PocketMonkey.Host.Configuration;
using PocketMonkey.Host.Services;
using PocketMonkey.Storage;

namespace RuntimeChecks.Tests;

internal static class LocalScenario
{
    internal static async Task RunAsync(string scenario)
    {
        var root = Directory.GetCurrentDirectory();
        var target = Path.Combine(root, ".local", "dev");
        var host = Host.CreateApplicationBuilder(new HostApplicationBuilderSettings
        {
            EnvironmentName = Environments.Development
        });
        var settings = InstanceSettings.Read(host.Configuration, host.Environment);
        var comparison = OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal;
        if (!File.Exists(Path.Combine(root, "PocketMonkey.slnx")) || !Path.GetFullPath(settings.DataPath).Equals(target, comparison))
        {
            throw new InvalidOperationException("Run local-scenario from the repository tools. Only .local/dev is supported.");
        }

        Console.WriteLine($"Stop F5 and dotnet watch before continuing. Target: {target}");
        Console.WriteLine($"Replace accounts, assignments, balances, bookings and allowances with {scenario}.");
        Console.WriteLine($"Users and sign-ins stay intact. Sample values use {settings.Currency}, {settings.Timezone}, retention {settings.TransactionRetentionMonths} months.");
        Console.Write("Type LOAD to replace local financial data without a backup: ");
        if (Console.ReadLine() != "LOAD")
        {
            Console.WriteLine("Cancelled. No changes made.");
            return;
        }

        await LoadAsync(settings, scenario);
        Console.WriteLine("Local sample data ready. Start F5 or dev. On a fresh installation, complete Manager setup.");
    }

    internal static async Task LoadAsync(InstanceSettings settings, string scenario)
    {
        var fixture = scenario == "demo-household"
            ? DemoHousehold.Create(DateTimeOffset.UtcNow, settings.Timezone)
            : FinancialScenarioFixtures.All()[scenario];
        var snapshot = fixture with
        {
            Currency = settings.Currency, Timezone = settings.Timezone,
            TransactionRetentionMonths = settings.TransactionRetentionMonths
        };
        FinancialSnapshotValidation.Validate(snapshot);

        var builder = new SqliteConnectionStringBuilder(settings.ConnectionString) { Pooling = false };
        var file = builder.DataSource;
        foreach (var suffix in new[] { "", "-wal", "-shm", "-journal" })
        {
            FinancialExportStore.RejectLinks(file + suffix);
        }

        var existing = File.Exists(file);
        Directory.CreateDirectory(settings.DataPath);
        using var live = new SqliteConnection(builder.ToString());
        try
        {
            live.Open();
            await ReplaceAsync(settings, snapshot, live, existing, scenario == "demo-household");
        }
        catch (SqliteException error) when (error.SqliteErrorCode is 5 or 6)
        {
            throw new InvalidOperationException("Local database is busy. Stop F5 and dotnet watch first.", error);
        }
    }

    private static async Task ReplaceAsync(InstanceSettings settings,
        PocketMonkey.Host.Contracts.Recovery.FinancialSnapshot snapshot, SqliteConnection live, bool existing, bool demoHousehold)
    {
        using var command = live.CreateCommand();
        command.CommandText = "PRAGMA locking_mode=EXCLUSIVE";
        if (!Equals(command.ExecuteScalar(), "exclusive"))
        {
            throw new InvalidOperationException("Could not obtain an exclusive database lock.");
        }

        command.CommandText = "BEGIN EXCLUSIVE";
        command.ExecuteNonQuery();
        command.CommandText = "COMMIT";
        command.ExecuteNonQuery();

        // Keep the exclusive lock while staging. SQLite copies the validated database back atomically.
        using var stage = new SqliteConnection("Data Source=:memory:;Foreign Keys=True");
        stage.Open();
        if (existing)
        {
            live.BackupDatabase(stage);
        }

        await using var db = new PocketMonkeyDbContext(new DbContextOptionsBuilder<PocketMonkeyDbContext>()
            .UseSqlite(stage).Options);
        await db.Database.MigrateAsync();
        await db.MemberAccountAssignments.ExecuteDeleteAsync();
        await db.AllowanceExecutions.ExecuteDeleteAsync();
        await db.AllowanceRevisions.ExecuteDeleteAsync();
        await db.LedgerEntries.ExecuteDeleteAsync();
        await db.RetiredLedgerKeys.ExecuteDeleteAsync();
        await db.LedgerMaintenanceStates.ExecuteDeleteAsync();
        await db.Accounts.ExecuteDeleteAsync();

        var service = new FinancialSnapshotService(db, settings, TimeProvider.System);
        await service.ImportAsync(snapshot, default);
        if (demoHousehold)
        {
            await DemoHousehold.FinishSetupAsync(db, settings, snapshot.CapturedAtUtc);
        }

        FinancialSnapshotValidation.Validate(await service.CaptureAsync(default));

        stage.BackupDatabase(live);
    }
}
