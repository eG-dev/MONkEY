using Microsoft.Data.Sqlite;

namespace RuntimeChecks.Tests;

internal static class SetupDatabaseFixture
{
    internal static async Task PrintStateAsync()
    {
        await using var connection = new SqliteConnection("Data Source=/data/monkey.db;Mode=ReadOnly");
        await connection.OpenAsync();

        await using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT json_array(
                (SELECT count(*) FROM AspNetUsers),
                (SELECT count(*) FROM AspNetUserRoles),
                (SELECT count(*) FROM sqlite_master WHERE type='table' AND name='AuditEvents'))
            """;

        Console.WriteLine(await command.ExecuteScalarAsync());
    }

    internal static async Task HoldWriteLockAsync()
    {
        await using var connection = new SqliteConnection("Data Source=/data/monkey.db;Mode=ReadWrite");
        await connection.OpenAsync();

        await using var transaction = connection.BeginTransaction(deferred: false);
        Console.WriteLine("locked");
        await Console.In.ReadLineAsync();
        await transaction.RollbackAsync();
    }
}
