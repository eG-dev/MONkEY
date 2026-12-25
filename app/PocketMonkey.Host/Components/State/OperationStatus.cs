using PocketMonkey.Host.Components.Localization;

namespace PocketMonkey.Host.Components.State;

public sealed class OperationStatus
{
    private readonly DisplayText text;

    public OperationStatus(
        DisplayText text)
    {
        this.text = text ?? throw new ArgumentNullException(nameof(text));
    }

    public bool Busy { get; internal set; }
    public string? ErrorKey { get; private set; }
    public string? Error => ErrorKey == null ? null : text.Get(ErrorKey);

    public void Clear() => ErrorKey = null;

    public void Fail(string key) => ErrorKey = key;
}
