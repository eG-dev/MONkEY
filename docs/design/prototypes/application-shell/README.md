# Application Shell Prototype

Open [index.html](index.html) directly for a neutral shell: toolbar, navigation,
user menu and an empty main-content container. The shared
[runtime](../shared/prototype.js) generates the same chrome around product views;
do not copy it into their markup. See the [prototype index](../README.md) for all
views, scenarios, local assets, review tooling and current verification evidence.

[Design notes](design-notes.js) carry relevant annotations from the retired shell
drawing. Its source, preview and approvals remain in Git history only.
The page's stage meta element is the only current review state.

## Review

Open the circular launcher for Notes, Scenarios, View and About. The centered
panel moves and resizes by pointer/keyboard, maximizes to the browser viewport,
restores its floating geometry and closes with Escape. View controls select
language, theme, sample user and navigation mode; Notes highlights shell elements
and optionally shows numbered markers. No prototype-only controls belong in the
product chrome.

Verify the shell standalone and in the [integrated application](../index.html)
through actual navigation. Preferences, sample role and fictional data persist;
each loaded page owns one shell and one panel, while the wrapper owns neither.
The [project profile](../../ui-design-profile.md) records this composition.
