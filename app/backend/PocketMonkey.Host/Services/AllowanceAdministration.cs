using System.Data;
using System.Globalization;
using Microsoft.EntityFrameworkCore;
using PocketMonkey.Host.Configuration;
using PocketMonkey.Host.Contracts.Accounts;
using PocketMonkey.Storage.Entities;
using PocketMonkey.Storage;

namespace PocketMonkey.Host.Services;

public sealed class AllowanceAdministration
{
    private readonly PocketMonkeyDbContext database;
    private readonly InstanceSettings settings;
    private readonly TimeProvider clock;

    public AllowanceAdministration(PocketMonkeyDbContext database, InstanceSettings settings, TimeProvider clock)
    {
        this.database = database ?? throw new ArgumentNullException(nameof(database));
        this.settings = settings ?? throw new ArgumentNullException(nameof(settings));
        this.clock = clock ?? throw new ArgumentNullException(nameof(clock));
    }

    public async Task<AllowanceResponse?> FindAsync(string accountId, CancellationToken cancellationToken,
        bool includeExecutionDetails = false, string? memberId = null)
    {
        if (!await AccountReadAccess.Accounts(database, memberId).AnyAsync(account => account.Id == accountId, cancellationToken))
        {
            return null;
        }

        return await DescribeAsync(accountId, clock.GetUtcNow(), cancellationToken, includeExecutionDetails);
    }

    public async Task<(AllowanceResponse? Configuration, string? Error)> SaveAsync(
        string accountId, AllowanceRequest request, string actor, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        ArgumentException.ThrowIfNullOrWhiteSpace(actor);

        long? amount = null;

        if (request.Enabled)
        {
            if (!CurrencyAmount.TryParse(request.Amount, out var parsed) || parsed <= 0)
            {
                return (null, "invalid_allowance_amount");
            }

            amount = parsed;
        }

        await using var transaction = await database.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        var account = await database.Accounts.AsNoTracking().SingleOrDefaultAsync(account => account.Id == accountId, cancellationToken);

        if (account is null)
        {
            return (null, "not_found");
        }

        if (account.RetiredAtUtc is not null)
        {
            return (null, "account_retired");
        }

        if (request.Enabled && account.BalanceMinorUnits is null)
        {
            return (null, "not_initialized");
        }

        var latest = await database.AllowanceRevisions.AsNoTracking()
            .Where(revision => revision.AccountId == accountId)
            .OrderByDescending(revision => revision.SequenceNumber)
            .FirstOrDefaultAsync(cancellationToken);
        amount = request.Enabled ? amount : latest?.AmountMinorUnits;
        var now = clock.GetUtcNow();

        if (request.ExpectedRevisionId != latest?.Id)
        {
            if (latest is not null && latest.PreviousRevisionId == (request.ExpectedRevisionId ?? "") &&
                latest.ActorId == actor && latest.Enabled == request.Enabled && latest.AmountMinorUnits == amount)
            {
                return (await DescribeAsync(accountId, now, cancellationToken, true), null);
            }

            return (null, "allowance_conflict");
        }

        var effective = BusinessMonth(now).AddMonths(1);

        if (latest is not null && latest.Enabled == request.Enabled && latest.AmountMinorUnits == amount)
        {
            return (await DescribeAsync(accountId, now, cancellationToken, true), null);
        }

        var revision = new AllowanceRevision
        {
            AccountId = accountId,
            PreviousRevisionId = latest?.Id ?? "",
            ActorId = actor,
            OccurredAtUtc = now,
            EffectiveMonth = MonthKey(effective),
            Enabled = request.Enabled,
            AmountMinorUnits = amount
        };
        database.AllowanceRevisions.Add(revision);
        database.AuditEvents.Add(new AuditEvent
        {
            ActorId = actor,
            SubjectId = accountId,
            Action = "allowance_configured",
            OccurredAtUtc = now
        });

        await database.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return (await DescribeAsync(accountId, now, cancellationToken, true), null);
    }

    private async Task<AllowanceResponse> DescribeAsync(string accountId, DateTimeOffset now,
        CancellationToken cancellationToken, bool includeExecutionDetails)
    {
        var month = BusinessMonth(now);
        var monthKey = MonthKey(month);
        var revisions = database.AllowanceRevisions.AsNoTracking().Where(revision => revision.AccountId == accountId);
        var latest = await revisions.OrderByDescending(revision => revision.SequenceNumber).FirstOrDefaultAsync(cancellationToken);
        var current = await revisions.Where(revision => revision.EffectiveMonth <= monthKey)
            .OrderByDescending(revision => revision.SequenceNumber).FirstOrDefaultAsync(cancellationToken);

        var executions = database.AllowanceExecutions.AsNoTracking().Where(execution => execution.AccountId == accountId);
        var latestExecution = await executions
            .Where(execution => execution.CreditedAtUtc != null)
            .OrderByDescending(execution => execution.BusinessMonth)
            .FirstOrDefaultAsync(cancellationToken);
        var outstandingExecution = await executions
            .Where(execution => execution.CreditedAtUtc == null && execution.DroppedAtUtc == null)
            .OrderBy(execution => execution.BusinessMonth)
            .FirstOrDefaultAsync(cancellationToken);
        var recentExecutions = await DescribeRecentExecutionsAsync(executions, cancellationToken, includeExecutionDetails);

        return new AllowanceResponse
        {
            Currency = settings.Currency,
            Timezone = settings.Timezone,
            BusinessMonth = month.ToString("yyyy-MM", CultureInfo.InvariantCulture),
            NextEffectiveMonth = month.AddMonths(1).ToString("yyyy-MM", CultureInfo.InvariantCulture),
            LatestRevisionId = latest?.Id,
            Current = Describe(current),
            Scheduled = latest?.EffectiveMonth > monthKey ? Describe(latest) : null,
            LatestExecution = await DescribeExecutionAsync(latestExecution, cancellationToken, includeExecutionDetails),
            OutstandingExecution = await DescribeExecutionAsync(outstandingExecution, cancellationToken, includeExecutionDetails),
            RecentExecutions = recentExecutions
        };
    }

    private async Task<IReadOnlyList<AllowanceExecutionResponse>> DescribeRecentExecutionsAsync(
        IQueryable<AllowanceExecution> executions, CancellationToken cancellationToken, bool includeExecutionDetails)
    {
        var recentIds = executions.Where(execution => execution.DroppedAtUtc == null)
            .OrderByDescending(execution => execution.BusinessMonth)
            .Select(execution => execution.Id)
            .Take(3);
        var outstandingIds = executions.Where(execution => execution.CreditedAtUtc == null && execution.DroppedAtUtc == null)
            .OrderBy(execution => execution.BusinessMonth)
            .Select(execution => execution.Id)
            .Take(1);
        var candidates = await (
            from execution in executions
            where recentIds.Contains(execution.Id) || outstandingIds.Contains(execution.Id)
            join revision in database.AllowanceRevisions.AsNoTracking() on execution.RevisionId equals revision.Id into revisions
            from revision in revisions.DefaultIfEmpty()
            select new { Execution = execution, Amount = revision == null ? null : revision.AmountMinorUnits }
        ).ToListAsync(cancellationToken);

        var selected = candidates.OrderByDescending(candidate => candidate.Execution.BusinessMonth).Take(3).ToList();
        var oldestOutstanding = candidates.Where(candidate => candidate.Execution.CreditedAtUtc is null)
            .MinBy(candidate => candidate.Execution.BusinessMonth);

        if (oldestOutstanding is not null && selected.All(candidate => candidate.Execution.Id != oldestOutstanding.Execution.Id))
        {
            selected[^1] = oldestOutstanding;
        }

        return selected.OrderByDescending(candidate => candidate.Execution.BusinessMonth)
            .Select(candidate => DescribeExecution(candidate.Execution,
                candidate.Amount ?? throw new InvalidOperationException("Allowance execution has no revision amount."),
                includeExecutionDetails))
            .ToArray();
    }

    private async Task<AllowanceExecutionResponse?> DescribeExecutionAsync(AllowanceExecution? execution,
        CancellationToken cancellationToken, bool includeExecutionDetails)
    {
        if (execution is null)
        {
            return null;
        }

        var amount = await database.AllowanceRevisions.AsNoTracking()
            .Where(revision => revision.Id == execution.RevisionId)
            .Select(revision => revision.AmountMinorUnits)
            .SingleAsync(cancellationToken);

        return DescribeExecution(execution, amount ?? throw new InvalidOperationException("Allowance execution has no revision amount."),
            includeExecutionDetails);
    }

    private static AllowanceExecutionResponse DescribeExecution(AllowanceExecution execution, long amount, bool includeExecutionDetails)
    {
        return new AllowanceExecutionResponse
        {
            BusinessMonth = $"{execution.BusinessMonth / 100:D4}-{execution.BusinessMonth % 100:D2}",
            Amount = CurrencyAmount.Format(amount),
            Status = execution.CreditedAtUtc is not null ? "credited" : execution.ErrorCode is not null ? "failed" : "pending",
            Attempts = includeExecutionDetails ? execution.Attempts : null,
            LastAttemptAtUtc = includeExecutionDetails ? execution.LastAttemptAtUtc : null,
            CreditedAtUtc = execution.CreditedAtUtc,
            ErrorCode = includeExecutionDetails ? execution.ErrorCode : null
        };
    }

    private DateTime BusinessMonth(DateTimeOffset now)
    {
        var local = TimeZoneInfo.ConvertTime(now, TimeZoneInfo.FindSystemTimeZoneById(settings.Timezone));
        return new DateTime(local.Year, local.Month, 1);
    }

    private static int MonthKey(DateTime month) => month.Year * 100 + month.Month;

    private static AllowanceConfigurationResponse? Describe(AllowanceRevision? revision) => revision is null ? null : new()
    {
        RevisionId = revision.Id,
        EffectiveMonth = $"{revision.EffectiveMonth / 100:D4}-{revision.EffectiveMonth % 100:D2}",
        Enabled = revision.Enabled,
        Amount = revision.AmountMinorUnits is { } amount ? CurrencyAmount.Format(amount) : null
    };
}