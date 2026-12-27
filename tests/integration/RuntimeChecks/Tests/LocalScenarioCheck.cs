using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using PocketMonkey.Host.Configuration;
using PocketMonkey.Storage;
using PocketMonkey.Storage.Entities;

namespace RuntimeChecks.Tests;

internal static class LocalScenarioCheck
{
    internal static async Task RunAsync()
    {
        var root = Directory.CreateTempSubdirectory("monkey-local-");
        var settings = new InstanceSettings
        {
            DataPath = Path.Combine(root.FullName, "dev"), Timezone = "Europe/Berlin", DefaultLocale = "de-DE"
        };
        static PocketMonkeyDbContext Open(InstanceSettings settings) => new(
            new DbContextOptionsBuilder<PocketMonkeyDbContext>()
                .UseSqlite(new SqliteConnectionStringBuilder(settings.ConnectionString) { Pooling = false }.ToString()).Options);
        try
        {
            await LocalScenario.LoadAsync(settings, "signed-balances");
            await using (var db = Open(settings))
            {
                db.Users.Add(new ApplicationUser { UserName = "local", DisplayName = "Local", PasswordHash = "test-hash" });
                await db.SaveChangesAsync();
                await db.Database.ExecuteSqlRawAsync("PRAGMA journal_mode=WAL;");
            }

            Directory.CreateDirectory(settings.ImagesPath);
            File.WriteAllText(Path.Combine(settings.ImagesPath, "example.png"), "example");
            var backup = await LocalScenario.LoadAsync(settings, "demo-household");
            await using (var original = Open(settings with { DataPath = backup! }))
            {
                if (await original.Accounts.CountAsync() != 3 || !File.Exists(Path.Combine(backup!, "images", "example.png")))
                {
                    throw new InvalidOperationException("Backup does not contain original data.");
                }
            }

            await using (var db = Open(settings))
            {
                if (await db.Accounts.CountAsync() != 8 || await db.LedgerEntries.CountAsync() < 60
                    || !await db.AllowanceExecutions.AnyAsync() || (await db.Users.SingleAsync()).PasswordHash != "test-hash")
                {
                    throw new InvalidOperationException("Unexpected demo data or changed identity.");
                }
            }

            using (var busy = new SqliteConnection(new SqliteConnectionStringBuilder(settings.ConnectionString) { Pooling = false }.ToString()))
            {
                busy.Open();
                using var transaction = busy.BeginTransaction();
                try
                {
                    await LocalScenario.LoadAsync(settings, "uninitialized");
                    throw new InvalidOperationException("Replaced a database in use.");
                }
                catch (InvalidOperationException failure) when (failure.InnerException is SqliteException { SqliteErrorCode: 5 or 6 })
                {
                    // The running host must keep its original data.
                }
            }

            await using (var db = Open(settings))
            {
                if (await db.Accounts.CountAsync() != 8)
                {
                    throw new InvalidOperationException("Busy database was changed.");
                }
            }

            foreach (var scenario in FinancialScenarioFixtures.All().Keys)
            {
                await LocalScenario.LoadAsync(settings, scenario);
            }
        }
        finally
        {
            root.Delete(true);
        }
    }
}
