using Microsoft.Data.Sqlite;

namespace RuntimeChecks.Tests;

internal static class WriteFailureFixture
{
    internal static async Task ConfigureAsync(string operation)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(operation);

        await using var connection = new SqliteConnection("Data Source=/data/monkey.db;Mode=ReadWrite");
        await connection.OpenAsync();

        await using var command = connection.CreateCommand();
        command.CommandText = operation switch
        {
            "delete" => "CREATE TRIGGER RejectTestWrite BEFORE DELETE ON Accounts BEGIN SELECT RAISE(ABORT, 'test delete failure'); END;",

            "assignment" => "CREATE TRIGGER RejectTestWrite BEFORE INSERT ON MemberAccountAssignments BEGIN SELECT RAISE(ABORT, 'test assignment failure'); END;",

            "allowance" => "CREATE TRIGGER RejectTestWrite BEFORE INSERT ON AllowanceRevisions BEGIN SELECT RAISE(ABORT, 'test allowance failure'); END;",

            "restore" => "DROP TRIGGER RejectTestWrite;",

            _ => throw new ArgumentOutOfRangeException(nameof(operation))
        };

        await command.ExecuteNonQueryAsync();
    }
}
