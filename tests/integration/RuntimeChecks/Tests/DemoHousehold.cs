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
    internal static async Task FinishSetupAsync(PocketMonkeyDbContext db, InstanceSettings settings, DateTimeOffset capturedAtUtc)
    {
        FinancialExportStore.RejectLinks(settings.ImagesPath);
        Directory.CreateDirectory(settings.ImagesPath);
        var images = new AccountImages(db, settings, NullLogger<AccountImages>.Instance);
        var accounts = await db.Accounts.ToDictionaryAsync(account => account.Name, account => account.Id);
        (string Name, string Animal)[] portraits =
        [
            ("Ben", "fox"), ("Charlotte", "unicorn"), ("Emma", "rabbit"), ("Jonas", "penguin"),
            ("Luis", "cat"), ("Mia", "koala"), ("Alex", "bear")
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

        // Retired accounts no longer accept image changes.
        var alex = await db.Accounts.SingleAsync(account => account.Id == accounts["Alex"]);
        alex.RetiredAtUtc = capturedAtUtc;
        await db.SaveChangesAsync();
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

        void Add(string name, long? opening, long? allowance, (long Cents, string Comment)[] activity,
            long? planned = null, bool retired = false)
        {
            var id = Guid.NewGuid().ToString();
            var balance = opening;
            var start = first.AddMonths(retired ? -1 : -3);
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
                    ActorDisplayName = automatic ? "POCKET MONkEY" : "Mara Example",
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
                if (allowance is long credit)
                {
                    // Alex's current month is due only if the account is reactivated.
                    var effective = retired ? first : start;
                    Schedule(effective, credit);
                    for (var month = effective; !retired && month <= first; month = month.AddMonths(1))
                    {
                        Post(month, credit, "allowance");
                    }
                }

                // Spread purchases and deposits over completed months, even on the first day of a month.
                for (var i = 0; i < activity.Length; i++)
                {
                    var item = activity[i];
                    var day = start.AddDays(2 + i * (first - start).Days / activity.Length);
                    Post(day.AddHours(16 + i % 4), item.Cents, item.Cents > 0 ? "deposit" : "withdrawal", item.Comment);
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
                HasManualTransactions = activity.Length > 0
            });
        }

        Add("Ben", null, null, []);
        Add("Charlotte", 117000, 1000,
        [
            (1500, "Rasen gemäht"), (-450, "Eis mit Freunden"), (-1200, "Kino und Popcorn"),
            (2500, "Geschenk von Oma"), (-895, "Buchhandlung"), (-350, "Busfahrt"),
            (1000, "Flohmarkt"), (-2105, "Skizzenbuch und Stifte"), (4000, "Babysitting")
        ], planned: 1500);
        Add("Emma", 3500, 500,
        [
            (-350, "Eis"), (1000, "Flohmarkt"), (-799, "Comic"), (-250, "Sticker"),
            (2000, "Geburtstagsgeld von Oma"), (-1299, "Schwimmbrille"), (-300, "Kino-Snacks"),
            (500, "Hilfe im Garten"), (-450, "Stifte"), (-199, "Busfahrt"), (300, "Pfand"),
            (-600, "Anteil am Brettspiel"), (-150, "Kaugummi"), (200, "Kleingeld"),
            (-277, "Notizbuch"), (-1000, "Für das Fahrrad gespart")
        ]);
        Add("Jonas", 0, 500,
        [
            (2000, "Hilfe im Garten"), (-500, "Bastelmaterial"), (-750, "Pizza nach dem Training"),
            (-750, "Fußball"), (1000, "Flohmarkt"), (-350, "Eis"), (-650, "Schwimmbad"),
            (5000, "Geburtstagsgeld"), (-6500, "Fahrradreparatur"), (-1299, "Buch")
        ]);
        Add("Luis", 70, 250,
        [
            (1000, "Flohmarkt"), (-450, "Eis mit Freunden"), (-1050, "Modellauto"),
            (500, "Hilfe im Garten"), (-500, "Bastelmaterial"), (-250, "Sticker")
        ]);
        Add("Mia", 0, null, [(1000, "Flohmarkt"), (-350, "Eis"), (-650, "Schwimmbad")]);
        Add("Alex", 1000, 500, [(500, "Hilfe im Garten")], retired: true);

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
