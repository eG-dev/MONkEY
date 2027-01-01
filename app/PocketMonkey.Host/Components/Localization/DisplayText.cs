using System.Globalization;
using Microsoft.Extensions.Localization;

namespace PocketMonkey.Host.Components.Localization;

public sealed class DisplayText
{
    private readonly IStringLocalizer<DisplayText> texts;

    public DisplayText(
        IStringLocalizer<DisplayText> texts)
    {
        this.texts = texts ?? throw new ArgumentNullException(nameof(texts));
    }

    public string Language { get; internal set; } = "de";
    public CultureInfo Culture => CultureInfo.GetCultureInfo(Language == "de" ? "de-DE" : "en-US");

    public string Get(string key, params (string Name, object? Value)[] values)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(key);
        ArgumentNullException.ThrowIfNull(values);

        var previous = CultureInfo.CurrentUICulture;

        try
        {
            CultureInfo.CurrentUICulture = Culture;
            var text = texts[key].Value;

            foreach (var (name, value) in values)
            {
                text = text.Replace("{" + name + "}", value?.ToString());
            }

            return text;
        }
        finally
        {
            CultureInfo.CurrentUICulture = previous;
        }
    }

    public string CurrencySymbol(string currency) => currency == "EUR" ? "€" : "$";

    public string Money(decimal value, string currency)
    {
        var format = decimal.Truncate(value) == value ? "N0" : "N2";
        var sign = value > 0 ? "+" : "";

        return sign + value.ToString(format, Culture) + "\u00a0" + CurrencySymbol(currency);
    }

    public string Month(string? month, bool includeYear = true) =>
        DateTime.TryParseExact(month, "yyyy-MM", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date)
            ? date.ToString(includeYear ? "MMMM yyyy" : "MMMM", Culture)
            : month ?? "";

    public string FirstOfMonth(string month) =>
        DateTime.ParseExact(month, "yyyy-MM", CultureInfo.InvariantCulture)
            .ToString(Language == "de" ? "dd.MM.yyyy" : "MMM d, yyyy", Culture);

    public string TransactionTime(DateTimeOffset date, string timezone) =>
        TimeZoneInfo.ConvertTime(date, TimeZoneInfo.FindSystemTimeZoneById(timezone))
            .ToString(Language == "de" ? "dd.MM.yyyy, HH:mm" : "MMM d, yyyy, h:mm tt", Culture);

    public string Timestamp(DateTimeOffset date, string timezone) =>
        TimeZoneInfo.ConvertTime(date, TimeZoneInfo.FindSystemTimeZoneById(timezone))
            .ToString(Language == "de" ? "dd.MM.yyyy, HH:mm:ss" : "MMM d, yyyy, h:mm:ss tt", Culture);

    public string Date(DateTimeOffset date, string timezone) =>
        TimeZoneInfo.ConvertTime(date, TimeZoneInfo.FindSystemTimeZoneById(timezone)).ToString(Language == "de" ? "dd.MM.yyyy" : "MMM d, yyyy", Culture);
}
