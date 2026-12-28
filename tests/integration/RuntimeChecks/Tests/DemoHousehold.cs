using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using PocketMonkey.Host.Configuration;
using PocketMonkey.Host.Contracts.Recovery;
using PocketMonkey.Host.Services;
using PocketMonkey.Storage;

namespace RuntimeChecks.Tests;

internal static class DemoHousehold
{
    internal static async Task AddImagesAsync(PocketMonkeyDbContext db, InstanceSettings settings)
    {
        FinancialExportStore.RejectLinks(settings.ImagesPath);
        Directory.CreateDirectory(settings.ImagesPath);
        var images = new AccountImages(db, settings, NullLogger<AccountImages>.Instance);
        var accounts = await db.Accounts.ToDictionaryAsync(account => account.Name, account => account.Id);
        (string Name, string Animal)[] portraits =
        [
            ("Amelie", "unicorn"), ("Ben", "fox"), ("Frieda", "koala"), ("Jonas", "penguin"), ("Noah", "panda")
        ];

        foreach (var (name, animal) in portraits)
        {
            using var png = typeof(DemoHousehold).Assembly.GetManifestResourceStream($"accounts/{animal}.png")
                ?? throw new InvalidOperationException($"Missing demo account image: {animal}.");
            var request = new DefaultHttpContext().Request;
            request.ContentType = "image/png";
            request.Body = png;

            var error = await images.ReplaceAsync(accounts[name], request, default);
            if (error is not null)
            {
                throw new InvalidOperationException($"Could not set the demo image for {name}: {error}.");
            }
        }
    }

    internal static FinancialSnapshot Create(DateTimeOffset now, string timezone)
    {
        var zone = TimeZoneInfo.FindSystemTimeZoneById(timezone);
        var local = TimeZoneInfo.ConvertTime(now, zone);
        var first = new DateTime(local.Year, local.Month, 1);
        DateTimeOffset Utc(DateTime date) => TimeZoneInfo.ConvertTimeToUtc(date, zone);
        static int Month(DateTime date) => date.Year * 100 + date.Month;

        var accounts = new List<SnapshotAccount>();
        var entries = new List<SnapshotLedgerEntry>();
        var revisions = new List<SnapshotAllowanceRevision>();
        var executions = new List<SnapshotAllowanceExecution>();
        var examples = FinancialScenarioFixtures.All()["allowance-recovery"];
        (long Cents, string? Comment)[] activity =
        [
            (1500, "Rasen gemäht"), (-450, "Eis mit Freunden"), (-1200, "Kino und Popcorn"),
            (2500, "Geschenk von Oma"), (-895, "Buchhandlung"), (-350, null),
            (1000, "Flohmarkt"), (-1999, "Neues Spiel"), (-650, "Schwimmbad"),
            (2000, "Hilfe im Garten"), (-500, "Bastelmaterial"), (-750, "Pizza nach dem Training")
        ];

        void Add(string name, long? opening, long? allowance = null, long? planned = null, int purchases = 0)
        {
            var id = Guid.NewGuid().ToString();
            var balance = opening;
            var start = first.AddMonths(-3);
            var previous = "";

            void Post(DateTime day, long amount, string source, string? comment = null)
            {
                var key = Guid.NewGuid().ToString();
                var instant = Utc(day);
                var automatic = source == "allowance";
                entries.Add(examples.LedgerEntries[0] with
                {
                    Id = Guid.NewGuid().ToString(), AccountId = id, SequenceNumber = entries.Count + 1,
                    IdempotencyKey = key, OccurredAtUtc = instant, Source = source,
                    Amount = FinancialSnapshotJson.Money(amount), Comment = comment,
                    ActorDisplayName = automatic ? "POCKET MONkEY" : "Alex",
                    ActorId = automatic ? "system:monthly-allowance" : "demo-manager",
                    AllowanceMonth = automatic ? Month(day) : null
                });
                if (automatic)
                {
                    executions.Add(examples.AllowanceExecutions[0] with
                    {
                        Id = executions.Count + 1, AccountId = id, RevisionId = previous,
                        BusinessMonth = Month(day), IdempotencyKey = key,
                        LastAttemptAtUtc = instant, CreditedAtUtc = instant
                    });
                }

                balance += amount;
            }

            void Schedule(DateTime from, long amount)
            {
                var revision = examples.AllowanceRevisions[0] with
                {
                    Id = Guid.NewGuid().ToString(), AccountId = id, SequenceNumber = revisions.Count + 1,
                    PreviousRevisionId = previous, EffectiveMonth = Month(from), ActorId = "demo-manager",
                    OccurredAtUtc = from > first ? now : Utc(from.AddDays(-1).AddHours(12)),
                    Amount = FinancialSnapshotJson.Money(amount)
                };
                revisions.Add(revision);
                previous = revision.Id;
            }

            if (opening is long initial)
            {
                balance = 0;
                Post(start.AddDays(-2).AddHours(10), initial, "opening");
                if (allowance is long monthly)
                {
                    Schedule(start, monthly);
                }

                for (var month = 0; month <= 3; month++)
                {
                    var day = start.AddMonths(month);
                    if (allowance is long credit)
                    {
                        Post(day, credit, "allowance");
                    }

                    for (var i = 0; i < purchases && month < 3; i++)
                    {
                        var item = activity[(month * purchases + i) % activity.Length];
                        Post(day.AddDays(2 + 3 * i).AddHours(16 + i % 4), item.Cents,
                            item.Cents > 0 ? "deposit" : "withdrawal", item.Comment);
                    }
                }

                if (planned is long next)
                {
                    Schedule(first.AddMonths(1), next);
                }
            }

            accounts.Add(examples.Accounts[0] with
            {
                Id = id, Name = name, NormalizedName = name.ToUpperInvariant(),
                Balance = balance is long value ? FinancialSnapshotJson.Money(value) : null,
                HasManualTransactions = purchases > 0
            });
        }

        Add("Amelie", 8450, 2500, 3000, 8);
        Add("Ben", -1250, planned: 1500);
        Add("Clara", 0);
        Add("Elias", 3200, 1200, purchases: 4);
        Add("Frieda", 14500, purchases: 5);
        Add("Jonas", 750, 1000);
        Add("Lina", 2250, planned: 2000, purchases: 3);
        Add("Noah", null);

        return examples with
        {
            SnapshotId = Guid.NewGuid().ToString(), CapturedAtUtc = now, Timezone = timezone,
            Accounts = [.. accounts],
            LedgerEntries = entries.OrderBy(entry => entry.OccurredAtUtc)
                .Select((entry, index) => entry with { SequenceNumber = index + 1 }).ToArray(),
            AllowanceRevisions = [.. revisions],
            AllowanceExecutions = [.. executions],
            LedgerMaintenanceState = examples.LedgerMaintenanceState with { LastAllocatedSequenceNumber = entries.Count }
        };
    }
}
