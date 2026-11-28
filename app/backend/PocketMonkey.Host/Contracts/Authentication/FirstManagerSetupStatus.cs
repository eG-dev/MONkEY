namespace PocketMonkey.Host.Contracts.Authentication;

/// <summary>Indicates whether the instance has no users.</summary>
public sealed record FirstManagerSetupStatus
{
    public bool SetupAvailable { get; init; }
}
