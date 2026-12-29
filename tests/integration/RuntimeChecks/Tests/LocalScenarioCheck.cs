using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using PocketMonkey.Host.Configuration;
using PocketMonkey.Host.Services;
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
            await LocalScenario.LoadAsync(settings, "demo-household");
            if (Directory.Exists(Path.Combine(root.FullName, "dev-backups")))
            {
                throw new InvalidOperationException("Loading sample data created a backup.");
            }

            var balances = new Dictionary<string, long?>
            {
                ["Alex"] = 1500, ["Ben"] = null, ["Charlotte"] = 125000, ["Emma"] = 3826,
                ["Jonas"] = -799, ["Luis"] = 320, ["Mia"] = 0
            };
            await using (var db = Open(settings))
            {
                if (await db.Accounts.CountAsync() != balances.Count || await db.LedgerEntries.CountAsync() < 60
                    || !await db.AllowanceExecutions.AnyAsync() || (await db.Users.SingleAsync()).PasswordHash != "test-hash")
                {
                    throw new InvalidOperationException("Unexpected demo data or changed identity.");
                }

                var images = new AccountImages(db, settings, NullLogger<AccountImages>.Instance);
                foreach (var account in await db.Accounts.ToListAsync())
                {
                    if (account.BalanceMinorUnits != balances[account.Name] || (account.RetiredAtUtc != null) != (account.Name == "Alex"))
                    {
                        throw new InvalidOperationException($"Unexpected demo balance or retirement for {account.Name}.");
                    }

                    using var image = await images.OpenAsync(account.Id, default);
                    if (image is not { Length: > 0 } || account.ImageKey is null)
                    {
                        throw new InvalidOperationException($"Unexpected demo image for {account.Name}.");
                    }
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
                if (await db.Accounts.CountAsync() != balances.Count)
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
