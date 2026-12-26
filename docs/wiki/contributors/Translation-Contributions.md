# Translation Contributions

POCKET MONkEY bundles German and English locally. Translation changes are
maintained in this repository, reviewed in pull requests and shipped with the
application. No external translation service or CDN is used.

Set up the locked toolchain through
[Development and Testing](Development-and-Testing.md), then run commands from the
repository root.

## Edit the Catalogs

- [English resources](../../../app/PocketMonkey.Host/Components/Localization/DisplayText.resx) provide the fallback.
- [German resources](../../../app/PocketMonkey.Host/Components/Localization/DisplayText.de.resx) must cover every key.
- [DisplayText](../../../app/PocketMonkey.Host/Components/Localization/DisplayText.cs) selects the formatting culture.

Edit these resources directly. Avoid editing generated assets, build output or the published Wiki. Include headings, buttons,
validation, notifications, tooltips, accessible names, empty/error/loading states
and authentication messages.

For every change:

- use stable semantic keys, not translated sentences as identifiers;
- add a new key to every supported language in the same pull request;
- translate complete messages instead of concatenating fragments;
- preserve named placeholders in every translation;
- treat catalog values as text, never executable or rendered HTML.

Do not translate placeholders such as `{name}`, `{amount}` or `{month}`, or
format currency by assembling translated pieces. Keep user-entered names and
comments unchanged and translate structured API error codes in the UI rather than
showing raw backend exception messages. License and upstream notice originals are
not translation catalogs.

## Validate and Review

```sh
dotnet run --file scripts/CheckCatalogs.cs
dotnet build PocketMonkey.slnx
```

Run the checker from the repository root with the .NET SDK. The existing
`npm run check:catalogs` command runs the same check.
It verifies structure, key completeness, non-empty messages,
XML syntax and placeholder compatibility. It does not verify wording or layout.

Run the affected workflow in German and English. Check mobile and desktop,
light and dark themes, long names and amounts, plural forms, and
empty/error/loading states. Confirm that text remains readable and does not hide
actions, and that accessible labels describe the translated interface. Use
synthetic data and avoid exposing credentials or financial information in
screenshots.

If the change affects loading, formatting, selection or persistence, also check
SSR/hydration and request isolation with the real-image workflow in
[Development and Testing](Development-and-Testing.md#test-the-actual-image).
Initial load and language switching must show matching content.

## Add Another Language

Discuss the language ID, formatting locale, translation ownership and
verification scope before advertising support. Adding a registry entry alone is
not complete support.

Copy the complete English catalog structure, extend the culture mapping in DisplayText, and provide a native display name and text direction. Coordinate any
required backend/configuration contract changes through the backend review
process: saved preferences and instance defaults currently accept only `de`/`en`
and `de-DE`/`en-US`.

Verify anonymous negotiation, switching, saved preferences, reload/hydration,
fallback and request isolation. Review RTL layout and controls for an RTL
language; setting `dir` is not sufficient. All catalogs and component resources
must work without outbound network access.

## Keep Presentation Separate

Language selection does not change currency, exact stored amounts, UTC timestamps
or business periods. English uses `en-US`, German uses `de-DE`; German remains the
instance default, independently of the English missing-key fallback.

See [Configuration](../operators/Configuration.md) and the
[language and timezone decision](../../ADR/ADR-0004-language-and-timezone.md).
Describe the wording or support change, checks run, layout review and remaining
limitations in the pull request.
