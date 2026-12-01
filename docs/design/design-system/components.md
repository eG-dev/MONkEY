# Component Design Notes

These framework-neutral notes record POCKET MONkEY-specific choices on top of
Taiga UI. They are design inputs, not a component API or proof that a component
exists in Angular. Use the [design guide](README.md) and [reference styles](styles)
for shared values and the [accessibility baseline](accessibility.md) for
interaction requirements. Each prototype records its own stage under the
[staged design workflow](../README.md#prototype-stage).

## Standard Controls

| Pattern | POCKET MONkEY choice |
| --- | --- |
| Actions | Primary for the main action, secondary for alternatives, ghost for low emphasis, danger for destructive consequences. While submitting, prevent duplicate submission without implying success. |
| Switch or checkbox | A switch applies a setting immediately; a checkbox is committed with a form. |
| Panels | Borderless titled groups on `--surface-panel`, separated by spacing; optional header actions and footer. Place pane-level actions at the upper-right of the pane header; keep actions for individual rows/items beside their target. Do not nest decorative panel frames. |
| Account cards | Borderless `--surface-card` fill, `--surface-card-hover` on hover and at most `--shadow-1` hover elevation. Keep amount signs, colour and keyboard focus visible. |
| Feedback | Show errors near their source and success only after confirmation. Inline messages use `--status-*-bg`, primary text and a `--status-*-fg` icon without a surrounding outline. A toast is supplementary. |
| Count badges | `--count-bg`/`--count-fg` pill, or `--count-danger-bg` with white text when action is needed. |
| Theme-aware neutrals | Navigation text uses `--text-nav`, icons `--icon-default`, checkbox and radio outlines `--control-border`. Do not use grey literals. |
| Inputs | `--surface-input`, `--text-primary` values, `--text-placeholder` placeholders; never a white literal. |

## Surface Hierarchy

- Separate the page, navigation and grouped content with neutral surface tones
  and whitespace, not an outline around every region. Keep sections unframed;
  a tonal panel is for a meaningful group, not a wrapper around more panels.
- Use raised surfaces and existing shadows for menus, dialogs and toasts.
  Regular panels stay flat; account cards gain only subtle hover elevation.
- Use alternating soft table-row tones and spacing instead of row rules.
  Secondary buttons use a neutral fill rather than an outlined style.
- Keep borders where they convey interaction or state: input boundaries,
  checkbox/radio outlines, selected navigation/tab indicators and error inputs.
  Always retain visible keyboard focus. Do not remove boundaries in forced
  colours or other accessibility adaptations merely to match the flat style.
- Retain the established layout, brand colours, amount semantics and radii.
  The [surface specimen](specimens/colors-surfaces.html) shows both themes.

## Notice Document Hierarchy

Within an expanded third-party component, separate package/license applicability
groups with a heading, shared version/license metadata and one package/source
list. Keep differing member metadata beside the member rather than implying
that every package shares one version or license.

Use `--surface-panel` with a restrained `--border-default` group boundary.
This is a scoped semantic boundary: it identifies which packages the enclosed
legal documents apply to, not a return to decorative nested panel frames.
Separate document rows with `--border-subtle`; use the existing sunken surface
and a start border for an expanded original-text body. No new tokens or color
pairs are introduced.

Give each document a readable translated title, an independent button with
`aria-expanded`/`aria-controls`, and a separately named Open original link.
Initially close all documents; do not repeat the package list for each document.
Expanded production bodies contain the complete unchanged legal text, not
translated or paraphrased terms. Prototype placeholders are explicitly labelled
and link to existing originals.

At phone widths, stack group metadata and original-file actions and wrap long
package names/titles/links. Keep one dialog content scroller, not nested legal-text
scroll boxes. Preserve expansion during search and tab changes, resetting only
on dialog close. The [prototype notes](../prototypes/README.md#about)
describe the current dialog. Angular maps this pattern into its About SCSS and
renders complete original legal bodies.

## View Headers

- Keep the view title and identity on the left. Place view-level actions, such as
  refresh or create, at the right edge of the main content header, not immediately
  beside the title. Group multiple view actions there with consistent spacing.
- Keep contextual actions beside their target: for example, the account-name
  pencil stays beside the name, and row actions stay in their row.
- On narrow screens, allow long titles to wrap without shrinking icon controls
  or overlapping content. Keep view actions aligned right; if the header needs
  another line, the action group remains right-aligned on that line.
- Account details groups icon-only refresh followed by a labelled, plus-icon
  "Record transaction" button. Managers see that action only after an opening
  balance exists. At every width it opens the same deposit/withdrawal dialog;
  no transaction form is embedded in the regular view. Phones use the existing
  full-screen dialog. Errors preserve input; success closes the dialog and
  refreshes balance/history. Closing without posting preserves the draft.

## Amounts

- Show amounts with an explicit currency and tabular figures, formatted for the
  selected language. Language never changes the stored value or currency.
- Omit the fractional part for zero cents; retain exactly two digits for
  nonzero cents. See the
  [formatting examples](typography.md#currency-formatting).
  The shared click-prototype and Angular formatters apply the same rule.
- Right-align comparable amounts. Render positive amounts with `--amount-positive`
  (green), negative with `--amount-negative` (red), and zero with
  `--amount-zero` (standard text). Always show the sign as well; see
  [amount colors](color-scheme.md#amounts).
- Never truncate an amount; long values wrap or the layout adapts.
- The record-transaction form shows its mode by color and sign: deposit green
  with `+`, withdrawal red with `−`, on the selected toggle, before the amount,
  and on the submit button ("Record deposit" / "Record withdrawal").

## Navigation

- Back/forward text navigation uses the matching Lucide `arrow-left` and `arrow-right` icons, never a text arrow. Icons are decorative beside the link label and share consistent spacing.
- Regular links remain underlined. Text navigation links, including back/overview and account-management navigation, use `--type-body-lg` without underlines. Account-name links to account details use the same larger type; whole-cell row links omit underlines as described in Multi-line Table Cells below. Sidebar, tab, and menu controls keep their established styling.
- Selected navigation uses `--surface-selected`, a 4px `--indicator-selected`
  start border, and `--text-selected` in Medium weight.
- Administration is pinned to the bottom of the side navigation.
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
  that wrap below the title when space is short. Short special or error states,
  such as "Not initialized", "Credit run failed" or "Inactive", are badges with
  an icon and text: neutral, warning or danger, using the status tokens.
- **Meta line (optional):** caption size in `--text-secondary`; separate
  secondary facts with middots inserted by the pattern, not typed in the text.
  When a line holds more than one amount, keep the first as a bare amount and
  introduce each further amount with a short leading word ("Receives +5 EUR
  monthly"), so two amounts never stand side by side.
- **Detail line (optional):** caption size for longer errors, warnings or
  context, colored with the matching status text token.
- An end-aligned variant right-aligns title and meta, for example a balance
  with its allowance below.
- When the whole cell is a link, it has no underline; row hover and visible
  keyboard focus identify interaction. Phone tap targets stay at least 44px.
- The Angular application uses the matching shared `.row-cell*` and `.badge*`
  styles from [`_components.scss`](../../../app/web/src/styles/_components.scss);
  prototypes remain framework-neutral.

## Account Management Rows

- The Accounts header places the Member filter (240px desktop) directly left of
  Create account, not full width.
- Each row uses a multi-line cell: avatar, name with status badges, and a meta
  line with the balance, then the allowance as a sentence: "+38.26 EUR · Receives
  +5 EUR monthly" ("Erhält +5 EUR monatlich"). Uninitialized accounts omit the
  balance (the badge explains it); the allowance reads "No monthly allowance"
  when none is configured. A Members column on the right lists the assigned Members or
  "No Members assigned" in secondary text. A bounded trailing column holds the
  chevron.
- Scheduled-for-deletion rows use the same name cell (avatar and name) and the
  same column widths, with the deletion date in the Members column position.
- Below 600px, both tables become two-column rows: identity left, Members (caption
  size) or deletion date right; the chevron is hidden. Long names wrap, amounts are never
  truncated and the page has no horizontal overflow.
- The Angular table uses per-view column widths for this layout.

## Overview Allowance Execution

Monthly allowance amount/frequency is on the
first row, with execution information on a separate second row on desktop and
phone. Successful and scheduled execution text uses `--text-dimmed`; failures
use `--status-error-fg` and an explicit failure label visible to both Members
and Managers. Only attempt details and failure reasons in details are
Manager-only. A disabled allowance shows "No monthly allowance"
without an execution row. Monetary amounts retain sign-based colors. See
[Text dimmed](color-scheme.md#text-dimmed).
The distinct Error foreground and contrast are documented in
[Error text](color-scheme.md#error-text).

## Reference Lifecycle

The [click prototypes](../prototypes/README.md) show these patterns per view;
they are review references, not a component catalogue. Build further examples
from these notes, the tokens and the view's prototype/design notes.
