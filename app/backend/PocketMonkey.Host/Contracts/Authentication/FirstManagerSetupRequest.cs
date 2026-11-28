namespace PocketMonkey.Host.Contracts.Authentication;

/// <summary>Credentials and display name for the first Manager.</summary>
public sealed record FirstManagerSetupRequest
{
    public string Username { get; init; } = string.Empty;

    public string DisplayName { get; init; } = string.Empty;

    public string Password { get; init; } = string.Empty;
}
