---
description: "Use when adding translation catalogs: German/English completeness, stable keys, placeholders, pluralization, language registration, and safe community contributions."
applyTo: "app/PocketMonkey.Host/Components/Localization/*.resx"
---
# Translation Catalogs

- Follow [language and timezone](../../docs/ADR/ADR-0004-language-and-timezone.md) and the [translation guide](../../docs/wiki/contributors/Translation-Contributions.md). German and English must cover all shipped UI.
- Keep DisplayText.resx and DisplayText.de.resx in the Components/Localization directory.
- Use stable semantic keys, not source-language sentences. Do not concatenate translated sentence fragments or translate user-entered names/comments.
- Preserve named placeholders. Run `dotnet run --file scripts/CheckCatalogs.cs` to validate both resources.
- Treat catalog values as text, not unrestricted HTML. Include validation messages, page titles, tooltips, and accessibility labels.
- Add languages through the central DisplayText service and documented contributor workflow; document incomplete-language fallback and verify text direction/layout before advertising RTL support.
- Do not change currency, persisted amounts, timestamps, or business periods through translation changes. Preview affected UI and rerun relevant language E2E scenarios.
- English source/fallback and .NET localization are selected in [ADR-0007](../../docs/ADR/ADR-0007-application-foundation.md). German is the instance default; presentation language never selects financial currency or business periods.