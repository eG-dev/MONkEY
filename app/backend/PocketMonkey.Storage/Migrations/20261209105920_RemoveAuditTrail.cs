using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PocketMonkey.Storage.Migrations;

/// <inheritdoc />
public partial class _20261209105920_RemoveAuditTrail : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<bool>(
            name: "HasManualTransactions",
            table: "Accounts",
            type: "INTEGER",
            nullable: false,
            defaultValue: false);

        migrationBuilder.Sql("""
            UPDATE "Accounts"
            SET "HasManualTransactions" = 1
            WHERE EXISTS (
                SELECT 1 FROM "AuditEvents"
                WHERE "AuditEvents"."SubjectId" = "Accounts"."Id"
                    AND "AuditEvents"."Action" = 'transaction_posted'
            ) OR EXISTS (
                SELECT 1 FROM "LedgerEntries"
                WHERE "LedgerEntries"."AccountId" = "Accounts"."Id"
                    AND "LedgerEntries"."Source" IN ('deposit', 'withdrawal')
            );
            """);

        migrationBuilder.DropTable(
            name: "AuditEvents");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        throw new NotSupportedException("Restore a pre-upgrade backup to recover audit history.");
    }
}
