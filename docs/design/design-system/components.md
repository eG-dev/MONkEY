# Component Design Notes

These framework-neutral notes record POCKET MONkEY-specific choices on top of
MudBlazor. They are design inputs, not a component API or proof that a component
exists in Blazor. Use the [design guide](README.md) and [reference styles](styles)
for shared values and the [accessibility baseline](accessibility.md) for
interaction requirements. Each prototype records its own stage under the
[staged design workflow](../README.md#prototype-stage).

## Standard Controls

| Pattern | POCKET MONkEY choice |
| --- | --- |
| Actions | Primary for the main action, secondary for alternatives, ghost for low emphasis, danger for destructive consequences. While submitting, prevent duplicate submission without implying success. |
| Switch | Use `SwitchField` for binary settings throughout the app, including forms. Standalone switches apply immediately. In a form, Save commits the change. |
| Panels | Borderless titled groups on `--surface-panel`, separated by spacing; optional header actions and footer. Place pane-level actions at the upper-right of the pane header; keep actions for individual rows/items beside their target. Do not nest decorative panel frames. |
| Account cards | Borderless `--surface-card` fill, `--surface-card-hover` on hover and at most `--shadow-1` hover elevation. Keep amount signs, colour and keyboard focus visible. |
| Feedback | Show errors near their source and success only after confirmation. Inline messages use `--status-*-bg`, primary text and a `--status-*-fg` icon without a surrounding outline. A toast is supplementary. |
| Count badges | `--count-bg`/`--count-fg` pill, or `--count-danger-bg` with white text when action is needed. |
| Theme-aware neutrals | Navigation text uses `--text-nav`, icons `--icon-default`, switch and radio outlines `--control-border`. Do not use grey literals. |
| Inputs | `--surface-input`, `--text-primary` values, `--text-placeholder` placeholders; never a white literal. |

## Surface Hierarchy

- Separate the page, navigation and grouped content with neutral surface tones
  and whitespace, not an outline around every region. Keep sections unframed;
  a tonal panel is for a meaningful group, not a wrapper around more panels.
- Use raised surfaces and existing shadows for menus, dialogs and toasts.
  Regular panels stay flat; account cards gain only subtle hover elevation.
- Use alternating soft table-row tones and spacing instead of row rules.
- Secondary buttons use a transparent background with a matching label and
  outline in the theme's action color. Hover and press add a subtle tint.
- Keep borders where they convey interaction or state: input boundaries,
  switch and radio outlines, selected navigation/tab indicators and error inputs.
  Always retain visible keyboard focus. Do not remove boundaries in forced
  colours or other accessibility adaptations merely to match the flat style.
- Retain the established layout, brand colours, amount semantics and radii.
  The [surface specimen](specimens/colors-surfaces.html) shows both themes.

## Notice Document Hierarchy

The About dialog prototype uses generic placeholder rows, not copied package
inventory or legal text. The application lists dependency-snapshot entries with
their individual version and license metadata; missing information is identified
as unknown. A separate link opens the local third-party notices bundle; the
snapshot does not assign the bundle's documents to individual packages.

The compact About dialog links to the project license, legal information and
third-party inventory in separate browser tabs. The inventory supports a
combined text search and license filter. Wrap long package names and metadata
on phones. All three documents are available before sign-in.

## View Headers

- Keep the view title and identity on the left. Place view-level actions, such as
  refresh or create, at the right edge of the main content header, not immediately
  beside the title. Group multiple view actions there with consistent spacing.
- Keep contextual actions beside their target: for example, the account-name
  pencil stays beside the name, and row actions stay in their row.
- On narrow screens, allow long titles to wrap without shrinking icon controls
  or overlapping content. Keep view actions aligned right; if the header needs
  another line, the action group remains right-aligned on that line.
- The balance panel has right-aligned buttons (Withdraw left, Deposit right) for
  Managers on active accounts with an opening balance. Each opens the same
  dialog with a fixed direction and matching title, full-screen on phones.
  Show current and projected balances above the amount input. Preserve separate
  drafts on close or failure. Success clears only the submitted draft, closes
  the dialog and refreshes balance/history.

## Amounts

- Show amounts with an explicit currency and tabular figures, formatted for the
  selected language. Language never changes the stored value or currency.
- Omit the fractional part for zero cents; retain exactly two digits for
  nonzero cents. See the
  [formatting examples](typography.md#currency-formatting).
  The shared click-prototype and Blazor formatters apply the same rule.
- Right-align comparable amounts. Render positive amounts with `--amount-positive`
  (green), negative with `--amount-negative` (red), and zero with
  `--amount-zero` (standard text). Always show the sign as well; see
  [amount colors](color-scheme.md#amounts).
- Never truncate an amount; long values wrap or the layout adapts.
- The record-transaction form shows its mode by color and sign: deposit green
  with `+`, withdrawal red with `−`, on the balance panel actions, before the amount,
  and on the submit button ("Deposit" / "Withdraw").

## Navigation

- Back/forward text navigation uses the matching Lucide `arrow-left` and `arrow-right` icons, never a text arrow. Icons are decorative beside the link label and share consistent spacing.
- Regular links remain underlined. Text navigation links, including back/overview and account-management navigation, use `--type-body-lg` without underlines. Account-name links to account details use the same larger type; whole-cell row links omit underlines as described in Multi-line Table Cells below. Sidebar, tab, and menu controls keep their established styling.
- Neutral badges and active sidebar entries use `--text-selected` on
  `--surface-selected`. Active entries use Medium weight and a 4px
  `--indicator-selected` start border.
- Use rounded squares (`--radius-lg`) for avatars, initials, edit overlays and crop previews.
- Outside overview cards, avatar initials use peach on the brown
  `--surface-avatar` in both themes.
- Administration and About form a bottom navigation group, separated from the
  main links and application identity by subtle dividers.
- Below 1440px, the navigation is a temporary drawer that closes after selection.
  Opening or closing it must not reset the current view.
- Confirm consequential departures, such as leaving an unsaved transaction form;
  cancelling preserves the entered data.

## Multi-line Table Cells

Use one shared cell pattern for table rows that identify an item
(`.row-cell` in the prototype runtime):

- An optional leading avatar (44px) or icon (24px), then a text block. Every
  text line starts at the same position, `--space-4` after the leading element.
- **Title line:** `--type-body-lg` in Medium weight, followed by optional badges
  with a horizontal gap of `--space-3` (at least 8px). Badges wrap below the title
  when space is short.
- **Badge meaning:** Use `badge-neutral` for information such as roles,
  `badge-warning` for required actions such as setting an opening balance
  or changing a password, `badge-muted` for inactive users and
  `badge-danger` for errors such as failed credits.
- **Meta line (optional):** caption size in `--text-secondary`; separate
  secondary facts with middots inserted by the pattern, not typed in the text.
  When a   line holds more than one amount, keep the first as a bare amount and
  introduce each further amount with a short leading word ("Receives +5 €
  monthly"), so two amounts never stand side by side.
- **Detail line (optional):** caption size for longer errors, warnings or
  context, colored with the matching status text token.
- An end-aligned variant right-aligns title and meta, for example a balance
  with its allowance below.
- When the whole cell is a link, it has no underline; row hover and visible
  keyboard focus identify interaction. Phone tap targets stay at least 44px.
- The Blazor application uses the matching shared `.row-cell*` and `.badge*`
  styles from [`_design.scss`](../../../app/PocketMonkey.Host/Styles/_design.scss);
  prototypes remain framework-neutral.

## Tables

Use the shared table wrapper for rounded outer corners, subtle alternating
backgrounds and consistent spacing. Use medium-weight secondary column headings.
Keep identity avatars aligned with the text block. Place row actions in the
trailing vertical ellipsis menu on both desktop and mobile.

## Account Management Rows

- The header offers Create account. Show the account avatar and name, assigned
  members (when members exist), monthly allowance and balance in separate columns.
  Align both amounts to the end and emphasize the balance. Show the latest
  scheduled allowance with its starting month when applicable.
- In the desktop table, use a dash for empty assignments and allowances.
  The opening balance missing badge replaces an unset balance. Show failed
  or pending credit badges on a second line aligned with the account name.
- The entire row opens account details. The trailing menu also opens details
  and, when members exist, the shared assignment dialog. The member column
  displays names only. Each assignment row toggles its switch on click.
- Scheduled deletions show the account and deletion date without edit controls.
- Below 600px, align name and balance. Show only configured allowances below
  the balance, with a colored amount and neutral frequency or start month.
  Hide member names but keep assignment management in the row menu.
  Give warnings and deletion dates their own line. Center the avatar and menu
  vertically and allow long names and large amounts to wrap.

## Overview Allowance Execution

Overview cards use `--surface-raised` with a subtle outline. Reserve about a
third of the card for a rounded square portrait. Without an image, show the
initial on a patterned `--surface-selected` using `--text-selected`.
Align the name, balance and status along the same edge beside the portrait.
Use `--type-h1` and `--text-card-name` for the name and let the card background show through
behind the balance and status, including on hover.
Each overview card shows the name, the balance when available and one status
line. If the opening balance is missing, show only the reminder below the name.
For active allowances, a pending or failed credit replaces the allowance
summary. Use explicit wording with the warning or error foreground. Keep the
month and retry information in account details. Otherwise show the latest
scheduled change, the current amount or the no-allowance message.

## Reference Lifecycle

The [click prototypes](../prototypes/README.md) show these patterns per view;
they are review references, not a component catalogue. Build further examples
from these notes, the tokens and the view's prototype/design notes.
