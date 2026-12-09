using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using PocketMonkey.Host.Configuration;
using PocketMonkey.Host.Services;
using PocketMonkey.Storage;

namespace RuntimeChecks.Tests;

internal static class AuditTrailRemovalUpgradeCheck
{
    private const string PreviousMigration = "20261031161242_MemberAccountAssignments";

    public static async Task RunAsync()
    {
        await CheckPopulatedUpgradeAsync();
        await CheckMigrationRollbackAsync();
        Console.WriteLine("audit_trail_upgrade_passed");
    }

    private static async Task CheckPopulatedUpgradeAsync()
    {
        var path = Path.Combine(Path.GetTempPath(), $"audit-upgrade-{Guid.NewGuid():N}.db");
        var options = new DbContextOptionsBuilder<PocketMonkeyDbContext>()
            .UseSqlite($"Data Source={path};Foreign Keys=True")
            .Options;

        try
        {
            await using var database = new PocketMonkeyDbContext(options);
            await database.GetService<IMigrator>().MigrateAsync(PreviousMigration);
            await SeedPreviousSchemaAsync(database);
            await database.Database.MigrateAsync();

            var accounts = await database.Accounts.AsNoTracking().ToDictionaryAsync(account => account.Id);
            var keyedRetired = await database.RetiredLedgerKeys.AsNoTracking().ToListAsync();
            var auditTables = await database.Database
                .SqlQueryRaw<int>("SELECT COUNT(*) AS Value FROM sqlite_master WHERE type = 'table' AND name = 'AuditEvents'")
                .SingleAsync();

            Require(accounts.Count == 4, "The upgrade did not retain all accounts.");
            Require(accounts["retained-manual"].BalanceMinorUnits == 1100 &&
                accounts["retained-manual"].HasManualTransactions,
                "A retained manual transaction did not backfill the account flag and balance.");
            Require(accounts["audited-pruned"].BalanceMinorUnits == 1100 &&
                accounts["audited-pruned"].HasManualTransactions &&
                accounts["audited-pruned"].RetiredAtUtc is not null,
                "A transaction_posted audit event did not backfill a retired account with pruned history.");
            Require(accounts["opening-only"].BalanceMinorUnits == 500 &&
                !accounts["opening-only"].HasManualTransactions,
                "An opening-only account was incorrectly marked as having manual transactions.");
            Require(accounts["allowance-only"].BalanceMinorUnits == 700 &&
                !accounts["allowance-only"].HasManualTransactions &&
                await database.AllowanceExecutions.AnyAsync(execution => execution.AccountId == "allowance-only" &&
                    execution.CreditedAtUtc != null),
                "Allowance-only activity was not preserved independently of manual transactions.");
            Require(await database.LedgerEntries.CountAsync() == 5 &&
                await database.RetiredLedgerKeys.CountAsync() == 2 &&
                keyedRetired.Any(key => key.IdempotencyKey == "50000000-0000-0000-0000-000000000001" &&
                    key.AccountId == "audited-pruned") &&
                keyedRetired.Any(key => key.IdempotencyKey == "50000000-0000-0000-0000-000000000002" &&
                    key.AccountId is null),
                "The upgrade changed retained ledger rows or retired idempotency keys.");
            Require(auditTables == 0, "The audit table remains after the upgrade.");

            var settings = new InstanceSettings { DataPath = Path.GetDirectoryName(path)!, Timezone = "UTC", DefaultLocale = "en-US" };
            var deletion = await new AccountAdministration(database, settings).DeleteAsync("allowance-only", default);
            Require(deletion.Error is null && deletion.PurgeAtUtc is not null,
                "Credited allowance activity no longer prevents immediate deletion after upgrade.");
        }
        finally
        {
            SqliteConnection.ClearAllPools();
            File.Delete(path);
            File.Delete(path + "-wal");
            File.Delete(path + "-shm");
        }
    }

    private static async Task SeedPreviousSchemaAsync(PocketMonkeyDbContext database)
    {
        await database.Database.ExecuteSqlRawAsync(
            "INSERT INTO Accounts (Id, Name, NormalizedName, BalanceMinorUnits, RetiredAtUtc) VALUES " +
            "('retained-manual', 'Retained manual', 'RETAINED MANUAL', 1100, NULL), " +
            "('audited-pruned', 'Audited pruned', 'AUDITED PRUNED', 1100, '2026-01-01T00:00:00.0000000+00:00'), " +
            "('opening-only', 'Opening only', 'OPENING ONLY', 500, NULL), " +
            "('allowance-only', 'Allowance only', 'ALLOWANCE ONLY', 700, NULL)");
        await database.Database.ExecuteSqlRawAsync(
            "INSERT INTO LedgerEntries (Id, AccountId, AmountMinorUnits, SequenceNumber, IdempotencyKey, ActorId, ActorDisplayName, OccurredAtUtc, Source, Comment) VALUES " +
            "('retained-opening', 'retained-manual', 1000, 1, '60000000-0000-0000-0000-000000000001', 'manager', 'Manager', '2025-01-01T00:00:00.0000000+00:00', 'opening', NULL), " +
            "('retained-deposit', 'retained-manual', 100, 2, '60000000-0000-0000-0000-000000000002', 'manager', 'Manager', '2025-01-02T00:00:00.0000000+00:00', 'deposit', NULL), " +
            "('opening-entry', 'opening-only', 500, 3, '60000000-0000-0000-0000-000000000003', 'manager', 'Manager', '2025-01-03T00:00:00.0000000+00:00', 'opening', NULL), " +
            "('allowance-opening', 'allowance-only', 500, 4, '60000000-0000-0000-0000-000000000004', 'manager', 'Manager', '2025-01-03T00:00:00.0000000+00:00', 'opening', NULL)");
        await database.Database.ExecuteSqlRawAsync(
            "INSERT INTO LedgerEntries (Id, AccountId, AmountMinorUnits, SequenceNumber, IdempotencyKey, ActorId, ActorDisplayName, OccurredAtUtc, Source, AllowanceMonth) VALUES " +
            "('allowance-credit', 'allowance-only', 200, 5, '60000000-0000-0000-0000-000000000005', 'system:monthly-allowance', 'POCKET MONkEY', '2025-02-01T00:00:00.0000000+00:00', 'allowance', 202502)");
        await database.Database.ExecuteSqlRawAsync(
            "INSERT INTO AllowanceRevisions (Id, AccountId, PreviousRevisionId, ActorId, OccurredAtUtc, EffectiveMonth, Enabled, AmountMinorUnits) VALUES " +
            "('40000000-0000-0000-0000-000000000001', 'allowance-only', '', 'manager', '2025-01-01T00:00:00.0000000+00:00', 202502, 1, 200)");
        await database.Database.ExecuteSqlRawAsync(
            "INSERT INTO AllowanceExecutions (AccountId, BusinessMonth, RevisionId, IdempotencyKey, Attempts, LastAttemptAtUtc, CreditedAtUtc) VALUES " +
            "('allowance-only', 202502, '40000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000005', 1, '2025-02-01T00:00:00.0000000+00:00', '2025-02-01T00:00:00.0000000+00:00')");
        await database.Database.ExecuteSqlRawAsync(
            "UPDATE LedgerMaintenanceStates SET LastAllocatedSequenceNumber = 5 WHERE Id = 1");
        await database.Database.ExecuteSqlRawAsync(
            "INSERT INTO AuditEvents (OccurredAtUtc, ActorId, SubjectId, Action) VALUES " +
            "('2025-02-01T00:00:00.0000000+00:00', 'manager', 'audited-pruned', 'transaction_posted'), " +
            "('2025-02-01T00:00:00.0000000+00:00', 'system:monthly-allowance', 'allowance-only', 'allowance_posted')");
        await database.Database.ExecuteSqlRawAsync(
            "INSERT INTO RetiredLedgerKeys (IdempotencyKey, RetiredAtUtc, AccountId) VALUES " +
            "('50000000-0000-0000-0000-000000000001', '2025-03-01T00:00:00.0000000+00:00', 'audited-pruned'), " +
            "('50000000-0000-0000-0000-000000000002', '2025-03-01T00:00:00.0000000+00:00', NULL)");
    }

    private static async Task CheckMigrationRollbackAsync()
    {
        var path = Path.Combine(Path.GetTempPath(), $"audit-upgrade-rollback-{Guid.NewGuid():N}.db");
        var options = new DbContextOptionsBuilder<PocketMonkeyDbContext>()
            .UseSqlite($"Data Source={path};Foreign Keys=True")
            .Options;

        try
        {
            await using var database = new PocketMonkeyDbContext(options);
            var migrator = database.GetService<IMigrator>();
            await migrator.MigrateAsync(PreviousMigration);
            await database.Database.ExecuteSqlRawAsync(
                "INSERT INTO Accounts (Id, Name, NormalizedName, BalanceMinorUnits) VALUES ('rollback', 'Rollback', 'ROLLBACK', 100)");
            await database.Database.ExecuteSqlRawAsync(
                "INSERT INTO AuditEvents (OccurredAtUtc, ActorId, SubjectId, Action) VALUES " +
                "('2025-02-01T00:00:00.0000000+00:00', 'manager', 'rollback', 'transaction_posted')");
            await database.Database.ExecuteSqlRawAsync(
                "CREATE TRIGGER RejectFlagBackfill BEFORE UPDATE ON Accounts WHEN NEW.Id = 'rollback' " +
                "BEGIN SELECT RAISE(ABORT, 'migration probe'); END;");

            try
            {
                await database.Database.MigrateAsync();
                throw new InvalidOperationException("The injected backfill failure did not fail the migration.");
            }
            catch (SqliteException)
            {
            }

            var columns = await database.Database
                .SqlQueryRaw<string>("SELECT name AS Value FROM pragma_table_info('Accounts')")
                .ToListAsync();
            var migrationHistory = await database.Database
                .SqlQueryRaw<string>("SELECT MigrationId AS Value FROM __EFMigrationsHistory ORDER BY MigrationId DESC LIMIT 1")
                .SingleAsync();
            var auditTables = await database.Database
                .SqlQueryRaw<int>("SELECT COUNT(*) AS Value FROM sqlite_master WHERE type = 'table' AND name = 'AuditEvents'")
                .SingleAsync();

            Require(!columns.Contains("HasManualTransactions", StringComparer.Ordinal) &&
                migrationHistory == PreviousMigration && auditTables == 1 &&
                await database.Database.SqlQueryRaw<long>("SELECT BalanceMinorUnits AS Value FROM Accounts WHERE Id = 'rollback'")
                    .SingleAsync() == 100,
                "A failed migration left partial schema, data or history changes.");
        }
        finally
        {
            SqliteConnection.ClearAllPools();
            File.Delete(path);
            File.Delete(path + "-wal");
            File.Delete(path + "-shm");
        }
    }

    private static void Require(bool condition, string message)
    {
        if (!condition)
        {
            throw new InvalidOperationException(message);
        }
    }
}
