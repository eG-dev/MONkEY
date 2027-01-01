# Click Prototypes

Offline staged prototypes for POCKET MONkEY. Open any view's `index.html` directly
in a browser; no server or internet is required. Keep the repository layout,
including the [skill assets](../../../.agents/skills/ui-design/assets/), with
the design folder: pages load shared review tooling, local icons, Roboto fonts
and images by relative path.

Each prototype declares its stage in a `design-review-stage` meta element.
The [design index](../README.md#prototype-stage) and
[project profile](../ui-design-profile.md) describe the completion policy;
[ADR-0013](../../ADR/ADR-0013-wireframes-and-click-prototypes.md) is authoritative.
Prototypes illustrate layout and behavior, enforce no security and establish
no business rules or production APIs.

## Views and Design Notes

| Prototype | Notes |
| --- | --- |
| [Integrated application](index.html) | Composes the maintained pages |
| [Application shell](application-shell/index.html) | [design-notes.js](application-shell/design-notes.js) |
| [Overview](accounts-overview/index.html) | [design-notes.js](accounts-overview/design-notes.js) |
| [Accounts](accounts/index.html) | [design-notes.js](accounts/design-notes.js) |
| [Account details](account-details/index.html) | [design-notes.js](account-details/design-notes.js); choose an account with `?account=emma`, `ben` (uninitialized) or `alex` (retired) |
| [Administration](administration/index.html) | [design-notes.js](administration/design-notes.js); Profile and Manager-only Users |
| [Login](login/index.html) | [design-notes.js](login/design-notes.js) |
| [About dialog](about/index.html) | [design-notes.js](about/design-notes.js) |

Relevant annotations from the retired draw.io sources were migrated into these
English sidecars. Drawings, PNG previews and the approval register are retained
in Git history only. Notes omit redundant drawing descriptions and defer
enduring rules to ADRs; existing prototype behavior is preserved. Earlier
approvals are historical, not a second current review state.

## Current Design

### Application shell

Dark toolbar with navigation toggle, logo and user menu (Profile, Dark mode,
Sign out). Navigation lists Overview and Manager-only Accounts, with
Administration and About grouped at the bottom between subtle dividers, above
the application name and version. Wide layouts pin navigation; compact layouts
use a temporary drawer with backdrop/Escape dismissal. The standalone
[shell](application-shell/README.md) keeps the content neutral.

### Overview

Cards reserve a third of their width for a rounded square portrait or patterned
initial. The name sits above the signed balance and a compact allowance
summary. Scheduled changes show the effective month. A pending or failed
credit or a missing opening balance replaces the summary. Cards are
arranged in one, two or three columns depending on available width.
Members see assigned active accounts only. The empty state gives Managers a
create-first dialog and then opens the new uninitialized account; Members get
an assignment explanation without a create action. Loading and error/retry are
review scenarios.

### Accounts

Managers see name, assigned members, monthly allowance, balance and row
actions. The row opens details. The menu also opens the assignment dialog
for active accounts when members exist. On phones, hide member names and
show the allowance with its frequency or start month below the balance. Warnings and
scheduled deletion dates have a separate line.
Creating an account opens its details.

### Account details

The header provides identity, image editing, member assignments, refresh
and a menu for deletion. Only Managers can edit active accounts. Balance
and monthly allowance sit side by side, stacked below 900px. The balance panel offers separate
Withdraw and Deposit buttons. Each opens a dialog with a fixed direction
and its own draft. The current balance and live preview appear above the
amount field. Closing or a failed save preserves input. Uninitialized accounts instead
show the opening form with confirmation or a read-only explanation.

Bookings appear directly below the summary. Pending and failed runs appear
above Bookings, with attempt information for Managers. Filter retained
transactions to allowance credits or load ten more entries at a time.
Each row shows type, time, actor and comment or allowance month, with the
signed amount aligned to the trailing edge. On phones the amount shares
the first line with the type. Time and actor use the full width below,
followed by the optional comment or allowance month.

The shared assignment dialog lists active and inactive members, explains
read-only access and saves each switch immediately. Failed saves leave the
committed assignment unchanged and offer reload.

Retired accounts are read-only, pause retries, and support reactivation with a credit/drop choice for
outstanding months. Retirement/deletion clear assignments. Direct unreadable
account links show the same not-found response.

### Administration

Profile places Change password beside the user's identity. Language and
Appearance (Light, Dark or System) use two panels that stack on phones.
Change password asks for current, new and confirmation passwords; successful
changes end sessions. Users is Manager-only:
create/edit and reset, last-active-Manager protection, one-time grouped temporary
passwords and no delete action. Desktop rows have separate username and
role columns. Phones place a full-width
Create user button above divided rows. An initial and the actions menu flank
the name and username · role block. At all widths, status badges sit beside the
display name or below the identity when space is limited.
Members see only Profile, including for a direct Users hash.

### Login

Language selection before sign-in, session/status messages, five-attempt lockout,
forced password change and a Version/About footer in every state. All fictional
users sign in with `pocket-monkey`; use `mara` (Manager), `emma` (Member) or
`charlotte` (must change password). Setup scenarios cover loading, retry, conflict and
first Manager; setup creates no user and retains no password. Failed saves and
validation preserve input. Language changes during forced password change retain
values and translate field errors. Overlong passwords are rejected, not truncated.

### About

The same dialog opens before and after sign-in. It shows the product,
version, repository, local license and expandable build details. Links open
[third-party notices](about/index.html) and legal information in separate
browser tabs. The notices page combines search and a license filter; sample
packages, revision and legal text remain illustrative.

## Runtime and Assets

- [prototype.js](shared/prototype.js): shared shell, formatting, preferences,
  dialogs, toasts, Alpine directives and review-panel registration. Each view
  supplies its content and scenario configuration through `Proto.init`.
- [prototype.css](shared/prototype.css): shell and common component styles over
  the [design tokens](../design-system/styles.css).
- [data.js](shared/data.js): fictional seed data, persisted in project-namespaced
  local storage. Amounts are integer cents; business date is fixed to 10 Oct 2026.
- [account-create.js](shared/account-create.js): shared creation dialog.
- [account-members.js](shared/account-members.js): shared assignment dialog.
- [about.js](shared/about.js): lazy-loaded shared About dialog.
- The About prototype links to the root [LICENSE](../../../LICENSE) rather than
  embedding its full text.
- [Alpine.js](shared/vendor/alpinejs/README.md): existing local 3.17.6 classic script,
  license and provenance. Behavior only, no build step, prototype-only.
- [Lucide](../../../.agents/skills/ui-design/assets/icons/README.md): local 1.85.0
  bundle and full license, loaded directly from the skill for views and tooling.
  `Proto.icon` and `x-icon` adapt the same catalog without replacing Alpine-owned
  elements. The source-repository link uses CodeXml because this Lucide catalog
  has no brand icons. Production icons are unchanged.

Load the skill's review stylesheet in each page's head. Before `Proto.init`,
load Lucide, the skill's review runtime, the view's `design-notes.js`, and the
existing data/runtime/view scripts in that order. Do not copy the review runtime
into the prototypes. Keep all assets offline; no styled framework or CDN.

## Review Panel

The circular launcher opens a large non-modal dialog (960 x 720 px) centered in
the window initially, unless a floating position was saved. It overlays the view
without changing the prototype viewport. Move it by its title or move button and
resize it by its corner grip, by pointer or arrow keys; it stays within the window.
The maximize button fills and tracks the browser viewport; restore returns to the floating
size and position. Maximized dialogs stay expanded and cannot be moved or resized.
Layout and floating geometry persist per browser. Older saved docked layouts open
as floating dialogs, centered unless a floating position was saved. Escape closes
it (focus returns to the launcher). When the pointer leaves the floating dialog,
it collapses to its header; hovering the header expands it.
Choosing a note or marker hides the panel and keeps the element highlighted; a click
elsewhere, Escape or the launcher ends the highlight and brings the panel back. A
transparent shield takes that click so it never activates the element underneath;
markers stay clickable above it.
Move the launcher between corners by dragging or arrow keys; Alt+Shift+R hides
or shows the tooling for screenshots. The header shows the view and stage;
unfinished stages also show a badge beside the closed launcher.

Four accessible tabs preserve control values:

- **Notes:** English design notes, selectable element highlighting and optional
  numbered markers. Markers default on before completion. Hover a marker to read
  its note; click it to highlight the element. Notes for conditional content can
  say Not shown/Not in page until the applicable scenario, user or tab is active.
  Scopes render as bold labels; those a scenario or the sample user covers have a
  *Show in prototype* checkbox that switches there and back to the default.
- **Scenarios:** descriptive sample states and their explanations, Next save
  fails (one simulated failure), then Reset prototype data.
- **View:** language/theme, plus sample user and navigation mode on shell pages.
  Rough presentation is available only while a prototype needs it, never kept
  after completion.
- **About:** stage, purpose, simulation boundaries, README/design-index links and
  open questions.

Write sidecars as `PrototypeReview.designNotes` tagged templates, with sections
headed `## #element-id Label`. Keep each note within the runtime's 1200-character
limit and avoid backticks/template interpolation. Preserve existing scenario IDs.
Annotate dialog behavior on its opener: a native modal makes review tooling inert.
Close About before inspecting its notes and then reopen it through the annotated
button. Do not move product review controls into dialogs.

## Integrated Application Entry

[index.html](index.html) is a chrome-less frame starting at Overview. Each
maintained page owns its generated shell (where applicable) and its single panel.
Navigation replaces the framed page, not copied content: Overview, Accounts,
details and Administration; About opens from actual entry points; sign-out
leads to Login and sign-in returns to Overview. Preferences, sample user and data
persist in local storage.

This existing page-owned composition intentionally overrides the generic skill's
shell-hosted embedded-view channel. No second shell/panel, `embedded=1`, cross-frame
DOM access or messaging is needed. The wrapper is not a separate design view and
has no independent stage.

## Open Checks

- Release/source URLs and illustrative notice bodies are placeholders; design
  completion does not certify legal wording or notice completeness.
- Existing accessibility/brand checks remain documented in the
  [design guide](../design-system/README.md#open-checks), not silently resolved by
  this tooling migration.

## Sample account images

The [512 × 512 PNG portraits](../assets/images/accounts/) are rendered from
the matching [SVG originals](../assets/images/accounts/source/). The local demo and tests can
use the same PNGs as uploads. All sample accounts and user profiles have portraits.
Remove an account image to review the initial fallback. Saved examples
pick up current bundled portraits without overwriting uploads or explicit removals.
**Reset prototype data** discards saved edits; it is not a cache refresh.

## Public demo

The [Pages build](../../../scripts/BuildDemo.cs) packages the product views with
a bilingual [demo bar](shared/demo.js) instead of review assets and notes.
It starts on Overview, detects the browser language and lets visitors switch
between active sample users. Changes stay in separate demo storage. Reset
restores the original household and preferences after confirmation.
See [publication and preview](../../wiki/maintainers/Builds-and-Releases.md#demo-publication).

## Verification

Verify standalone first and integrated through actual navigation, using the
[profile matrix](../ui-design-profile.md#verification). Check note targets in
applicable states, highlighting/markers, maximizing/restoring, resizing,
keyboard/focus, retained values, changed flows, overflow and console errors.

Chromium checks using local files:

| Scope | Checks | Result |
| --- | --- | --- |
| Standalone account avatars | Emma, both roles, languages and themes at 360px and 1440px. | All 16 combinations passed. The avatar, Manager edit overlay, crop and applied preview use 8px corners. |
| Integrated account avatars | Navigate from Overview to Emma with the same matrix. | All 16 combinations passed, including matching overview corners and no horizontal dialog overflow. |
| Standalone Account details | Charlotte and Emma, both languages and themes, Manager/Member, 360px and 1440px. | All 16 combinations passed layout, load more and allowance filtering checks. |
| Integrated Account details | Navigate from Overview to Charlotte or Emma with the same settings. | All 16 combinations passed. Long actor names, comments and large amounts stayed within the phone layout. |
| Standalone transaction dialog | Emma, both languages, themes and roles at 360px and 1440px. | All 16 combinations passed. Managers: keyboard activation, separate drafts, colors, signs, invalid amounts, overdraft preview, failed save and retry. Members: no booking action. |
| Integrated transaction dialog | Navigate from Overview to Emma with the same matrix and checks. | All 16 combinations passed; the balance after retry matched the preview. |
| Standalone Administration | Direct Users hash, role visibility, row alignment and status placement in both languages and themes at 360px and 1440px. | All 16 combinations passed. German dark phone: long names, Create, Edit and Reset dialogs checked. |
| Integrated Administration | Navigate from Overview to Administration and open Users as Manager; verify Member profile only, same languages, themes and widths. | All 16 combinations passed. German dark phone: long names and row actions checked without horizontal overflow. |
| Standalone and integrated Accounts | Member visibility, assignment dialog, allowance color and frequency in both languages and themes at 360px and 1440px. | All 16 combinations passed without horizontal table overflow. |
| Standalone and integrated | Load saved examples from before portraits and from the SVG version. | Bundled portraits loaded; renamed accounts, uploads and explicit removals survived. |
| Standalone and integrated | Check all sample portraits, including Mia, retired Alex and user profiles. | Account and user portraits load from local 512px PNGs. |
| Standalone | Seven views plus Users, notices and legal pages; Manager/Member, English/German, light/dark, 1440×900 and 360×740. | 160 combinations; no page errors or horizontal page overflow. |
| Integrated | Navigate Overview → Emma → Administration, plus Accounts and Users for Managers. Check incremental history, filtering, role visibility, dialogs, System theme and About. | Passed in all 16 combinations. |
| Targeted | Assignment failure, reload, retry and updated list; About links, license and search filters. | Passed with fictional data. |

The packaged demo was also served locally under `/MONkEY/` in Chromium.
Both languages, both themes and 360px/1440px passed Manager → Member navigation,
language switching, license links and reset cancellation/confirmation. Simulated
stale HTML refreshed to the new revision while preserving the account and fragment.

These checks cover the prototype, not application behavior or legal completeness.
