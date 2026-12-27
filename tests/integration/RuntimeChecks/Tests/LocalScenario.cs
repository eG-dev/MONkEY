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
        Console.Write("Type LOAD to back up and replace local financial data: ");
        if (Console.ReadLine() != "LOAD")
        {
            Console.WriteLine("Cancelled. No changes made.");
            return;
        }

        var backup = await LoadAsync(settings, scenario);
        if (backup != null)
        {
            Console.WriteLine($"Previous data backed up in {backup}");
        }
        Console.WriteLine("Local sample data ready. Start F5 or dev. On a fresh installation, complete Manager setup.");
    }

    internal static async Task<string?> LoadAsync(InstanceSettings settings, string scenario)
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
            return await ReplaceAsync(settings, snapshot, live, existing);
        }
        catch (SqliteException error) when (error.SqliteErrorCode is 5 or 6)
        {
            throw new InvalidOperationException("Local database is busy. Stop F5 and dotnet watch first.", error);
        }
    }

    private static async Task<string?> ReplaceAsync(InstanceSettings settings,
        PocketMonkey.Host.Contracts.Recovery.FinancialSnapshot snapshot, SqliteConnection live, bool existing)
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

        // Keep the exclusive lock while staging. The final SQLite backup commits atomically.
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
        FinancialSnapshotValidation.Validate(await service.CaptureAsync(default));

        var backup = existing ? Backup(settings, live) : null;
        stage.BackupDatabase(live);
        return backup;
    }

    private static string Backup(InstanceSettings settings, SqliteConnection live)
    {
        var directory = Path.Combine(Path.GetDirectoryName(settings.DataPath)!, "dev-backups",
            $"{DateTime.UtcNow:yyyyMMdd-HHmmss}-{Guid.NewGuid():N}");
        FinancialExportStore.RejectLinks(directory);
        if (OperatingSystem.IsWindows())
        {
            Directory.CreateDirectory(directory);
        }
        else
        {
            Directory.CreateDirectory(directory, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
        }

        using var backup = new SqliteConnection(new SqliteConnectionStringBuilder
        {
            DataSource = Path.Combine(directory, "monkey.db"), Pooling = false
        }.ToString());
        backup.Open();
        live.BackupDatabase(backup);

        foreach (var source in new[] { settings.ImagesPath, settings.KeysPath })
        {
            FinancialExportStore.RejectLinks(source);
            if (!Directory.Exists(source))
            {
                continue;
            }

            var destination = Directory.CreateDirectory(Path.Combine(directory, Path.GetFileName(source)));
            foreach (var path in Directory.EnumerateFiles(source))
            {
                FinancialExportStore.RejectLinks(path);
                File.Copy(path, Path.Combine(destination.FullName, Path.GetFileName(path)));
            }
        }

        return directory;
    }
}
