# Click Prototypes

Offline staged prototypes for POCKET MONkEY. Open any view's `index.html` directly
in a browser; no server or internet is required. Keep the repository layout,
including the [skill assets](../../../.github/skills/ui-design/assets/), with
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

Cards show account identity, right-aligned signed balance and monthly allowance,
without assigned Members. Execution information occupies a separate line;
scheduled/successful information is dimmed, failed execution is explicitly
labelled. The 128px account image sits in a rounded cutout beside the name and
balance, with allowance information below. Special-state badges sit below the
name. Uninitialized cards omit balance
and allowance and show the initialize-first hint at the bottom.
Members see assigned active accounts only. The empty state gives Managers a
create-first dialog and then opens the new uninitialized account; Members get
an assignment explanation without a create action. Loading and error/retry are
review scenarios.

### Accounts

Manager-only account management. Member filter beside Create account, hidden
with the Members column when no Member exists. Multi-line rows show identity,
special-state badges and a dimmed balance/allowance line; assigned Members have
their own column. Uninitialized rows show the initialize-first hint instead of
a balance. Scheduled-deletion rows use the same structure. Rows open details;
create validates and retains input after failure before opening the new account.

### Account details

Identity/image controls and refresh remain above the tabs, with a Manager-only Record transaction
action after opening balance exists. The deposit/withdrawal dialog has exact
signed cents, comments, retained drafts and recoverable save failures; it is
full-screen on phones. No transaction form is embedded in the regular view.
Opening amount requires confirmation; Members see explanatory read-only content.
The default Overview tab prioritizes balance and monthly allowance in stacked,
left-aligned panels up to 760px wide, matching Members and Profile settings.
The balance amount sits directly below its label, left-aligned; the pane uses
its content-driven height.
Bookings shows credit alerts and transactions. Uninitialized
accounts hide Monthly allowance and Bookings until an opening amount is posted.

Allowance shows current and scheduled settings. Bookings displays amount-first
error/info alerts for failed/pending runs above a multiline transaction table;
attempt details and safe failure reasons are Manager-only. A failed credit is
also flagged on Overview with a link to Bookings. A switch filters retained
transactions to allowance credits, not pending or failed runs. Older credits may
have expired from transaction history even though execution records persist.
History is newest first, with 10 transactions per page and recorded-by attribution. Each
single-column row leads with the signed amount and any comment, followed by
the type and other details in dimmed text.
Its section heading is visually hidden.

Members never see the assignments tab. Managers see it while Members exist
(or loading fails); an information alert explains assigned Members' read-only
access to active accounts. Switches immediately assign or remove each Member, including
inactive Members. Failed saves leave the committed assignment unchanged.
Retired accounts are
read-only, pause retries, and support reactivation with a credit/drop choice for
outstanding months. Retirement/deletion clear assignments. Direct unreadable
account links show the same not-found response.

### Administration

Profile places Language, Appearance, and Password in separate panes. Each keeps
its control beside the description on desktop and below it on phones. Change
password asks for the current, new and confirmation passwords; successful password
changes end sessions. Users is Manager-only:
create/edit and reset, last-active-Manager protection, one-time grouped temporary
passwords and no delete action. Rows show the display name followed by a role
badge and any status badges (neutral Inactive and warning Must change password).
Only the username appears on the second line.
Members see only Profile, including for a direct Users hash.

### Login

Language selection before sign-in, session/status messages, five-attempt lockout,
forced password change and a Version/About footer in every state. All fictional
users sign in with `pocket-monkey`; use `mara` (Manager), `emma` (Member) or
`lena` (must change password). Setup scenarios cover loading, retry, conflict and
first Manager; setup creates no user and retains no password. Failed saves and
validation preserve input. Language changes during forced password change retain
values and translate field errors. Overlong passwords are rejected, not truncated.

### About

Shared modal from shell/login and the standalone host, with Overview, Project
license, Third-party notices and Legal information tabs. The Project license tab
uses a brief placeholder and links to the unchanged local license. Third-party
notices use a few generic placeholder rows and link to the local bundle. Legal
sections contain brief placeholders; final legal wording stays in the terms
source and application catalogs. Phone layouts wrap metadata, keep tabs reachable
and use one dialog content scroller.

Placeholder search rows, an unknown-license placeholder, the local bundle link,
wrapping, keyboard tab navigation and the standalone note target were checked in
the standalone About host and through shell navigation in the integrated entry.

## Runtime and Assets

- [prototype.js](shared/prototype.js): shared shell, formatting, preferences,
  dialogs, toasts, Alpine directives and review-panel registration. Each view
  supplies its content and scenario configuration through `Proto.init`.
- [prototype.css](shared/prototype.css): shell and common component styles over
  the [design tokens](../design-system/styles.css).
- [data.js](shared/data.js): fictional seed data, persisted in project-namespaced
  local storage. Amounts are integer cents; business date is fixed to 10 Oct 2026.
- [account-create.js](shared/account-create.js): shared creation dialog.
- [about.js](shared/about.js): lazy-loaded shared About dialog.
- The About prototype links to the root [LICENSE](../../../LICENSE) rather than
  embedding its full text.
- [Alpine.js](shared/vendor/alpinejs/README.md): existing local 3.17.5 classic script,
  license and provenance. Behavior only, no build step, prototype-only.
- [Lucide](../../../.github/skills/ui-design/assets/icons/README.md): local 1.85.0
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

## Verification

Verify standalone first and integrated through actual navigation, using the
[profile matrix](../ui-design-profile.md#verification). Check note targets in
applicable states, highlighting/markers, maximizing/restoring, resizing,
keyboard/focus, retained values, changed flows, overflow and console errors.

Current currency and surface checks in integrated Chromium:

| Scope | Checks | Result |
| --- | --- | --- |
| Standalone Overview | Manager/Member, English/German, light/dark at 1440px/360px: currency symbol, card tone, role visibility and horizontal overflow. | Pass; 16 combinations without page errors. |
| Integrated | Same Overview matrix; navigate to account details and check opening, transaction and allowance input suffixes. | Pass; 16 combinations without page errors; all three inputs show `€`. |
| Shared formatter | EUR/USD, English/German, signed and zero amounts. | Pass; USD was checked by substituting the prototype's fixed currency in an isolated runtime. |

Current Overview avatar checks in Chromium:

| Scope | Checks | Result |
| --- | --- | --- |
| Standalone | Manager/Member, English/German, light/dark at 1440px/360px: 128px avatar and balance side by side, with a separate allowance or hint row below the image cutout. No horizontal overflow. | Pass; 16 combinations without page errors. |
| Integrated | Same layout matrix in the application entry, with keyboard card activation and return via Overview navigation. | Pass; 16 combinations without page errors. |

Current Administration Users checks in Edge (Chromium):

| Scope | Checks | Result |
| --- | --- | --- |
| Standalone | Manager and Member, English and German, light and dark, 1440px and 360px. Check row text and badge order, table overflow, and Manager-only visibility. | Pass; 16 combinations. |
| Integrated | Same matrix after navigating from Overview to Administration. | Pass; 16 combinations. |

Current Administration Profile checks in Chromium:

| Scope | Checks | Result |
| --- | --- | --- |
| Standalone | Manager/Member, English/German, light/dark at 1440px/360px: three separate panes, aligned controls on desktop and stacked controls on phones. | Pass; 16 combinations without overflow or console errors. |
| Integrated | Navigate from Overview to Administration with the same matrix. Both scopes also checked keyboard preference changes, password failure with retained input, focus restoration and setting-note highlights. | Pass; 16 combinations without overflow or console errors. |

Review-panel centering/maximize updates were checked on 2026-12-02 (#31354):

| Scope | Checks | Result |
| --- | --- | --- |
| Standalone Accounts | Initial centering at 1024 x 768 and 1920 x 1080; maximize/restore fills and returns; floating collapse/hover | Pass; no script errors. |
| Review-panel runtime | Saved docked-layout migration, persisted floating position, viewport resize/clamping; maximize across 1920 x 1080 → 1024 x 768 → 1600 x 900 → 1920 x 1080; retained controls, Escape focus restoration | Pass. |

These are focused tooling checks, not a new verification of account workflows.

Current account-details checks in integrated Chromium:

| Scope | Checks | Result |
| --- | --- | --- |
| Standalone and integrated | Manager/Member, English/German, light/dark at 1440px/360px: Balance amount below label, left-aligned, without horizontal overflow. Integrated checks navigated Overview → Emma. | Pass; 16 combinations per scope. |
| Standalone | Manager, English/light at 1440px: image selection, keyboard positioning/zoom, discard, apply/save and failed-save retry. German/dark presentation at 1440px; English/light at 360px. | Pass; no browser errors. |
| Integrated | Navigate Overview → Emma: Manager crop keyboard positioning and apply/save at 1440px; Member read-only image state at 1440px/360px. | Pass; no browser errors. |
| Standalone and integrated | Members access explanation in English/German and light/dark at 1440px/360px; placement, wrapping and complete-stage badge. Standalone also checked loading/error, Member visibility, switch saving and note highlighting. | Pass. |
| Standalone | Manager/Member, English/German, light/dark at 1440px/360px: Overview pane widths and Balance note; left-aligned filter and single-column amount-first Booking rows without overflow. Keyboard filtering, pagination reset and empty allowance state. English/German, light/dark, desktop/phone: comment above dimmed metadata, including rows without comments. | Pass. |
| Standalone | Manager assignment/removal, inactive and duplicate names, loading, errors, retry, retired read-only, keyboard focus and Members note highlighting; German/dark phone list. | Pass; failed saves left the switch unchanged. |
| Standalone | All 11 note targets highlighted in applicable tabs and states; account loading/error/retry, opening balance validation and failed-save retry, retired read-only and reactivation validation and retry, transaction and allowance failed-save retries. | Pass; input and choices were retained on failure and fictional data restored. |
| Integrated | Navigate from Overview to Emma for Manager/Member, English/German, light/dark at 1440px/360px; check pane widths, role visibility, Bookings, filtering and overflow. | Pass; 16 combinations without page errors. |
| Integrated | Navigate through Overview, Emma and Administration at 1440px/360px: Overview panes, Members and Profile match widths. Check Balance note highlight and Bookings filter. | Pass. |
| Integrated | Navigate from Overview to Emma at 1440px/360px: single-column Booking rows, left-aligned filter, filtering and Transactions note highlight. Check comment above dimmed metadata. | Pass. |
| Pagination | Standalone: 24 transactions across pages of 10, 10 and 4, with no gaps; allowance filtering resets the page and supports an empty result. Integrated at 1440px/360px: next, previous and filtering. | Pass. |
| Integrated | Navigate from Overview to Emma, assign an inactive Member and highlight the Members note. | Pass. |
| Review markers | Standalone and integrated account tabs at 1440px/360px; class, style, hidden and root-attribute visibility changes in the standalone view and skill example; marker toggle and hidden-target highlight cleanup. | Pass; markers settle without repeated idle updates. |

The following baseline verification used VS Code's integrated Chromium browser
with local files before the account-details redesign:

| Scope | Checks | Result |
| --- | --- | --- |
| Standalone | Seven views x Manager/Member x English/German x light/dark x 1440x900/360x740: 112 combinations. One panel, complete stage, icons, notes, containment and retained failure setting. | Pass; no page/console errors or horizontal overflow. |
| Integrated | Same role/language/theme/viewport matrix: 16 combinations, 88 navigation checkpoints through Overview, details, Accounts, Administration, About, sign-out and sign-in as permitted. | Pass; one shell/panel, retained preferences and refreshed note availability. |
| Notes | All 42 notes in applicable account, Administration and Login states; highlight bounds and numbered markers. | Pass. |
| Scenarios | Overview, Accounts, details, Administration and Login: every option in standalone and integrated entry at both widths, 124 selections. Group headings, selected explanation and selection retained across tabs. | Pass; no page errors or horizontal overflow. |
| Review tooling | Keyboard tabs/Home/End, pointer/keyboard resizing, side switching, launcher movement, Escape focus restoration, hide/show, rough/interactive/complete badges and 360x320 containment. | Pass. |
| Integrated save/retry | English/light/desktop and German/dark/phone: fail next transaction, retain amount/comment, retry with an exact 123-cent change and restore focus. | Pass; fictional data restored afterward. |
| Visual review | Desktop English/light and phone German/dark Overview with Notes panel and markers. | Screenshots inspected. |

Documentation links/metadata/Mermaid, JavaScript syntax and Git whitespace checks
also passed. Standalone Playwright Chromium was unavailable, and Edge debugging
was blocked by system policy; browser checks used integrated Chromium instead.
No application build or real-stack application E2E suite was run: application
code is unchanged. This evidence does not certify unresolved accessibility,
legal or release-notice checks.
