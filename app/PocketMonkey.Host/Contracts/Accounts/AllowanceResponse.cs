namespace PocketMonkey.Host.Contracts.Accounts;

/// <summary>Allowance configuration and durable execution status for an account.</summary>
public sealed record AllowanceResponse
{
    public required string Currency { get; init; }
    public required string Timezone { get; init; }
    public required string BusinessMonth { get; init; }
    public required string NextEffectiveMonth { get; init; }
    public string? LatestRevisionId { get; init; }
    public AllowanceConfigurationResponse? Current { get; init; }
    public AllowanceConfigurationResponse? Scheduled { get; init; }

    public AllowanceExecutionResponse? LatestExecution { get; init; }

    public AllowanceExecutionResponse? OutstandingExecution { get; init; }

    public required IReadOnlyList<AllowanceExecutionResponse> RecentExecutions { get; init; }
}