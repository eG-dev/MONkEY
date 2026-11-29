# Click Prototypes

Offline click prototypes for the POCKET MONkEY views. Open any `index.html`
directly in a browser; no server or internet access is required. Keep the
surrounding design folder with the pages, because they use the shared design
stylesheet, Roboto fonts and logo. The [approval register](../approvals.md)
records each view's review state; Git history keeps earlier versions.

Prototypes illustrate behavior and layout intent. They are not the Angular
implementation, enforce no security and define no business rules or API
contracts. Amounts are integer cents and the business date is fixed to
10 Oct 2026 for repeatable reviews.

## Interaction Engine

The shared runtime uses Alpine.js 3.17.5 from the locally stored classic-script
build in `shared/vendor/alpinejs/`. It runs without a build step or network
access, including when a prototype is opened from `file://`. Its MIT license
and exact source/version/hash are recorded beside the asset. Alpine is
prototype-only; it is not shipped with the application.

Alpine provides behavior only. Keep the prototypes' markup and styles neutral
to the production framework, use this project's own design tokens, and use
plain JavaScript where it is clearer. The skill's reusable copy is at
`.github/skills/ui-ux-design/assets/interaction-engine/alpinejs/`.

## Views

| Prototype | Wireframes |
| --- | --- |
| [Integrated application](index.html) | — |
| [Application shell](application-shell/index.html) | [Shell](../wireframes/application-shell/application-shell-wireframe.png) |
| [Overview](accounts-overview/index.html) | [Accounts overview](../wireframes/accounts-overview/accounts-overview-wireframe.png) |
| [Accounts](accounts/index.html) | [Accounts](../wireframes/accounts/accounts-wireframe.png) |
| [Account details](account-details/index.html%3Faccount%3Dnoah) | [Account details](../wireframes/account-details/account-details-wireframe.png) |
| [Administration](administration/index.html) | [Profile](../wireframes/administration/administration-profile-wireframe.png), [Users](../wireframes/administration/administration-users-wireframe.png) |
| [Login](login/index.html) | [Login](../wireframes/login/login-wireframe.png), [First-Manager setup](../wireframes/login/login-setup-wireframe.png) |
| [About dialog](about/index.html) | [Overview](../wireframes/about/about-wireframe.png), [Project license](../wireframes/about/about-license-wireframe.png), [Third-party notices](../wireframes/about/about-notices-wireframe.png), [Legal information](../wireframes/about/about-legal-wireframe.png) |

## Current Design

### Application shell

Header with navigation toggle, logo and user menu (Profile, Dark mode, Sign out).
The drawer lists Overview, Manager-only Accounts and Administration (Profile is
available to everyone; Users is Manager-only), with About anchored at the bottom
above the version. Member assignments are managed from Account details. Wide layouts pin the navigation;
compact layouts open a temporary drawer with backdrop and Escape dismissal.
Surfaces use neutral tonal fills rather than decorative outlines.

### Overview

Account cards show the name and a right-aligned balance and allowance summary;
assigned Members are listed only in Accounts and Account details. Status badges sit in the card's upper-right corner. An
uninitialized account card shows only its identity and a "Not initialized"
badge; a failed allowance credit has an error badge. An enabled next-month configuration reads "{amount} monthly from {month}".
Members see only their assigned active accounts and an informative empty state
without a create action; Managers get a create-first state that opens the
account creation dialog directly and then the new account's details. Retired
accounts are excluded. Review states: loading, empty and error with retry.

### Accounts

Manager account management. The Member filter sits beside Create account and
narrows the active accounts. Rows use the shared multi-line table cell: avatar,
account name with status badges, and a dimmed line such as "+38.26 EUR · Receives +5 EUR
monthly"; assigned Members have their own column on the right. Uninitialized
accounts omit the balance and show a "Not initialized" badge; failed allowance credits have an error badge. Account
creation validates input and keeps it after a failed save. A scheduled-deletion
list uses the same name cell and columns for retired accounts.

### Account details

Manager rename beside the heading, borderless image-edit badge, balance,
opening state, deposit/withdrawal forms and transaction history with
"Recorded by" display names. The monthly allowance panel leads a scheduled
change with a calendar-labelled message, states this month's allowance as a
muted sentence, and shows a single message when disabled. A separate Credit
runs panel on the right above Transactions shows up to three runs, newest
business month first, with amount-first messages; Managers also see attempt
details and safe failure reasons. Failed runs use the shared error alert with
an error icon and red amount; pending runs use the shared info alert.
The prototype derives illustrative credited entries from
fictional transaction history; durable production execution records are
independent of transaction retention. Retired accounts are read-only,
show an info box below Monthly allowance, and offer deletion or reactivation
with a credit/drop choice for outstanding months. Members can open only their
assigned active accounts; other direct links show the same not-found message.
Managers can view and update assigned Members in a dedicated Members panel
whose small, dimmed title matches the other panel titles; the panel is hidden
from Members. Pane-level actions, including Assign member and Set allowance,
sit at the upper-right of their pane headers; Remove stays beside its Member row.
Inactive Members remain selectable, and an empty selection removes every
assignment. Removal requires confirmation. A failed save keeps the selection.
Retirement and deletion clear assignments. Review states cover loading, error,
empty Members, assignment loading/failure, and the credit execution variants.

### Administration

- **Profile** (everyone): identity with the role badge beside the display name, language and appearance settings,
  and Change password (current, new and confirmation; all sessions end).
  Overlong passwords show an error without truncating the entered value.
- **Users** (Managers): shared multi-line cell with the display name and
  Inactive or must-change-password badges, then role · username. A per-user actions disclosure
  offers Edit and Reset password. Create user and reset show a grouped,
  twelve-character temporary password once. The last active Manager cannot be
  disabled or demoted. Account assignments are managed from Account details.

Members see only Profile; `#users` falls back to it.

### Login

Language buttons, sign-in, forced password change, signed-out and expired-session
messages, a lockout after five failed attempts, and a `Version | About` footer.
The review panel offers first-Manager setup, loading, status error and
already-completed scenarios. Setup is simulated: it creates no user and does
not retain the entered password; use sample credentials after setup.
Overlong passwords show an error without truncation. Sample credentials are in
the review panel. Forced password changes require confirmation; mismatch or a
failed save keeps the entered values for retry. Changing language during this
form keeps its values and translates any visible field errors.

### About

One shared dialog opened from the shell, login and the direct review page, with
four tabs: Overview (product, version, source), Project license (the complete
original text, shown immediately), Third-party notices (package/license groups,
search, independently expandable documents and Open original links) and Legal
information (accepted wording, including the assignment privacy explanation).
Notice texts are illustrative placeholders; the application renders the
complete originals.

## Structure

- [shared/prototype.js](shared/prototype.js) builds the application shell and
  provides formatting, dialogs, toasts, preferences and the review-panel
  registration. Each view only renders the main content.
- [shared/prototype.css](shared/prototype.css) contains the shell and common
  component styles on top of the design-system tokens.
- [shared/data.js](shared/data.js) holds the fictional seed data. Changes made
  while clicking through are kept in the browser's local storage.
- [shared/account-create.js](shared/account-create.js) provides the account
  creation dialog shared by Overview and Accounts.
- [shared/about.js](shared/about.js) provides the lazy-loaded About dialog.
- [shared/project-license.js](shared/project-license.js) is generated mechanically
  from the root [LICENSE](../../../LICENSE). Its decoded text must remain identical
  to that canonical file; regenerate the asset whenever the license changes.
- [shared/prototype-review.js](shared/prototype-review.js) and
  [shared/prototype-review.css](shared/prototype-review.css) are unchanged copies
  of the UI/UX skill's [review-panel starter](../../../.github/skills/ui-ux-design/assets/prototype-review/).

## Review Panel

Prototype-only controls live in one non-modal review panel, not in the reviewed
layout. The round button in a page corner opens it; drag the button or use its
arrow keys to move it to another corner. Drag the panel header independently,
or focus the **Prototype review** title and use arrow keys (Shift+arrow moves farther).
The title has no separate move icon.
Its position is retained when closed and reopened, clamped after movement or
resizing, and reset on reload. Long content scrolls inside the panel.
Alt+Shift+R hides or shows the button for clean screenshots; Escape or the close
button closes the panel and returns focus to the launcher.
The launcher stays reachable above an overlapping panel on short screens.

The runtime registers three accessible tabs:

- **Settings:** language, theme and, on shell pages, the signed-in sample user
  (Manager Mara or Member Emma) and navigation mode (auto, compact, wide).
- **States:** **Preview scenario** where the view has sample states, **Next save fails** to
  exercise error and retry handling once, and **Reset prototype data**.
- **About this view:** its purpose, simulation boundaries and links to its
  wireframes, this README and the approval register.

Scenario names identify the affected area. A short description below the
selector explains what changes and any required tab, dialog or submission.
For example, Administration's **Assigned account unavailable on save** explains
that the response appears after editing a Member under Account assignments and
saving; it does not change the Users list. Internal scenario IDs remain stable.

Only the selected category is visible. Left/Right moves between tabs in visual
order; Home/End selects the first/last tab. Switching tabs preserves settings,
sample states and the current prototype view.

Each page owns its shell and therefore hosts its own panel. The integrated
entry is a chrome-less frame without a panel, so exactly one panel is visible
and no cross-frame messaging is needed.

## Integrated Application Entry

[index.html](index.html) frames the maintained pages, starting at Overview.
Actual navigation opens Accounts, account details and Administration; About
opens from its real entry points, and sign out leads to Login and back through
sign in. Preferences, role and fictional data persist through local storage.
The root copies no markup, keeps no second state store and does not access the
framed page's DOM. It is offline review composition, not production routing.

## Verification

Verify changed views standalone first, then through the integrated entry and
actual navigation, using the skill's verification matrix. Record standalone and
integrated evidence separately; passing checks are not approval.

Review-panel update, offline VS Code Electron/Chromium browser, 2026-11-28:

| Scope | Role | Language | Theme | Viewport | States/flows | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Standalone, all seven views | Manager, Member on shell pages | en, de | light, dark | 360 x 740, 1440 x 900 | Settings, sample states, failure flag and context tabs retain values; panel containment and page overflow (112 combinations) | pass |
| Integrated | Manager, Member | en, de | light, dark | 360 x 740, 1440 x 900 | Overview to account details to Administration; one panel, retained preferences and states, containment and overflow (16 combinations) | pass |
| Integrated | Manager, Member | en, de | light, dark | 360 x 740, 1440 x 900 | About, sign out, setup error/retry, About and sign in; retained review settings (16 combinations) | pass |
| Standalone and integrated, Overview | Manager → Member | en → de | light → dark | 1440 x 900 | Change settings, retain sample state across tabs and navigate to account details | pass |
| Standalone and integrated, Overview | Manager | en | light | 1440 x 900 | Switch tabs, simulate a failed account save, retain the name and retry to the new account | pass |
| Starter, standalone and embedded | — | en | light | 320 x 480, 360 x 320, 1000 x 800 | Twenty controls scroll; launcher remains draggable when overlapped; host and active-view controls, messaging and retained values | pass |

Pointer and keyboard movement, resize clamping, tab/tabpanel relationships,
Left/Right and Home/End navigation (including RTL), focus restoration and the
shortcut passed. The German dark phone and integrated English desktop
screenshots were inspected. No page errors occurred in the matrices; an
eight-entry smoke check found no console errors or external requests. The local
Edge Playwright launch was blocked by an administrator policy; it is not
claimed as an Edge run. These checks are not design approval.

Credit-runs left-column placement, headless Microsoft Edge, 2026-11-28:

| Scope | Role | Language | Theme | Viewport | States/flows | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Standalone, Account details | Manager, Member | en, de | light, dark | 360, 1440 | Pane placement and order, normal, empty, pending, failed and catch-up states, Manager-only details, keyboard allowance dialog and focus return, no horizontal overflow (16 combinations) | pass |
| Integrated | Manager, Member | en, de | light, dark | 360, 1440 | Navigate Overview to Account details and exercise the same checks (16 combinations) | pass |

No page errors occurred. The standalone phone and integrated desktop
screenshots were inspected.

Uninitialized account-details draft, VS Code Electron/Chromium, 2026-11-28:

| Scope | Role | Language | Theme | Viewport | States/flows | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Standalone, Account details | Manager, Member | en, de | light, dark | 360, 1440 | Uninitialized account: opening form on the left for Manager, explanatory note for Member; Monthly allowance, Credit runs and Transactions hidden. Initialized account retains all panes (16 combinations) | pass |
| Integrated | Manager, Member | en, de | light, dark | 360, 1440 | Navigate Overview to the uninitialized account and verify the same role-specific content; initialized account remains unchanged (16 combinations) | pass |

No page errors or horizontal overflow occurred. The Manager and Member German
phone screens were inspected. These are simulated prototype interactions, not
application or backend verification.

Credit-runs panel draft, headless Microsoft Edge, 2026-11-28:

| Scope | Role | Language | Theme | Viewport | States/flows | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Standalone, Account details | Manager, Member | en, de | light, dark | 360, 1440 | Three amount-first entries and order, failed/pending visibility, Manager-only details, catch-up, empty state, keyboard dialog and no horizontal overflow (16 combinations) | pass |
| Integrated | Manager, Member | en, de | light, dark | 360, 1440 | Navigate Overview to Account details and exercise the same states and checks (16 combinations) | pass |
| Standalone, Account details | Manager, Member | en | light | 360 | Failed sample, zero/one/two runs, loading/error retry, retired paused state and Manager-only details | pass |
| Standalone and integrated | Manager, Member | en, de | light, dark | 360, 1440 | Prior failed-run styling, superseded by the 2026-11-29 alert checks: error icon, red amount and text without alert background; role restrictions, pending state and no horizontal overflow (32 combinations) | pass |

No page errors occurred. The German dark phone, integrated English desktop, and
revised failed-credit desktop screenshots were inspected. These are simulated
prototype interactions, not application or backend verification.

Create-first draft, headless Microsoft Edge, 2026-11-28:

| Scope | Role | Language | Theme | Viewport | States/flows | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Standalone, Overview | Manager, Member | en, de | light, dark | 360, 1440 | Empty state; Manager keyboard open, required validation, cancel/focus return, failed save with retained name, retry and new account details; Member has no create action (16 combinations) | pass |
| Integrated | Manager, Member | en, de | light, dark | 360, 1440 | Same empty-state flows and new account details inside the integrated frame (16 combinations) | pass |
| Integrated | Manager | en | light | 360 | Navigate Accounts to Overview, forced-empty state, duplicate name, keyboard submit and dialog overflow | pass |
| Standalone, Accounts | Manager | en | light | default | Shared dialog: duplicate validation and creation still update the list | pass |

No page errors occurred. These are simulated prototype interactions, not
application or backend verification.

First-Manager setup draft, ordinary Chromium, 2026-11-28:

| Scope | Role | Language | Theme | Viewport | States/flows | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Standalone, Login | Anonymous | en, de | light, dark | 360, 1440 | Required and overlength validation, translated errors, retained input and horizontal overflow (8 combinations) | pass |
| Standalone, Login | Anonymous | en | dark | 1440 | Loading, status retry, simulated conflict, failed save and retry, success, busy controls and password-hint accessibility | pass |
| Integrated | Manager, Member before sign-out; anonymous setup | en, de | light, dark | 360, 1440 | Sign out, select setup, mismatch validation, language switch, retained input and horizontal overflow (16 combinations) | pass |
| Integrated | Manager before sign-out; anonymous setup | en | dark | 1440 | Keyboard submit, failed save, retained input and focused retry, success, sample sign-in and return to Overview | pass |
| Standalone, Login | Member | en, de | light | 360 | Session-expiry message and forced-change confirmation with language switch | pass |

No page errors occurred during the standalone and integrated matrix checks. A
German phone setup screenshot was inspected. These are simulated prototype
interactions, not application or backend verification.

Forced-change language-switch draft, ordinary Chromium, 2026-11-28:

| Scope | Role | Language | Theme | Viewport | States/flows | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Standalone, Login | Manager, Member | en, de | light, dark | 360, 1440 | Switch language in both directions with 33-character input and mismatch; retain all values, translate errors, no overflow (16 combinations) | pass |
| Integrated | Manager, Member | en, de | light, dark | 360, 1440 | Sign out to Login; same switching, retention, validation and overflow checks (16 combinations) | pass |
| Standalone and integrated | Member | en, de | light | 360 | Failed save, switching language with retained input and successful retry | pass |

No page errors occurred in the standalone or integrated matrix checks. These are
simulated prototype interactions, not application or backend verification.

Forced-change confirmation draft, ordinary Chromium, 2026-11-28:

| Scope | Role | Language | Theme | Viewport | States/flows | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Standalone, Login | Manager, Member | en, de | light, dark | 360, 1440 | Required and mismatch errors, keyboard submission, focus, retained values and no horizontal overflow (16 combinations) | pass |
| Standalone, Login | Member | en | light | 1440 | 33-character input retained; failed save retains all three fields; 32-character retry succeeds | pass |
| Integrated | Manager, Member | en, de | light, dark | 360, 1440 | Sign out to Login; required and mismatch errors, keyboard submission, focus, retained values and no horizontal overflow (16 combinations) | pass |
| Integrated | Manager | en | light | 1440 | Sign out to Login; 33-character input retained; failed save retains all three fields; 32-character retry succeeds | pass |

No page errors occurred in the standalone or integrated matrix checks. These are
simulated prototype interactions, not application or backend verification.

Password-length draft, ordinary Chromium, 2026-11-28:

| Scope | Role | Language | Theme | Viewport | States/flows | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Standalone, Login and Administration | Manager, Member | en, de | light, dark | 360, 1440 | 33-character sign-in and password-change errors preserve input; profile page has no horizontal overflow (16 combinations) | pass |
| Standalone, Login and Administration | Manager | en | light | 1440 | 32-character changes, keyboard error focus, failed save retains input and retry | pass |
| Integrated | Manager, Member | en, de | light, dark | 360, 1440 | Navigate to Administration and sign out to Login; 33-character errors preserve input (16 combinations) | pass |
| Integrated | Manager | en | light | 1440 | Forced-change failed save preserves input; retry succeeds | pass |

No page errors occurred in the standalone and integrated matrix checks. These
are simulated prototype interactions, not application or backend verification.

Review panel, ordinary headless Chromium, 2026-10-31:

| Scope | Role | Language | Theme | Viewport | States/flows | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Standalone, all seven views | Manager; Member switch on shell pages | en, de | light, dark | 360, 1440 | One panel, no Prototype settings menu item or in-layout review controls, settings applied, shell-only controls, failure switch consumed by a save, reset, Escape and Alt+Shift+R, link targets, panel within the viewport, no overflow (56 cases) | pass |
| Standalone, Administration | Manager | de | dark | 360 | Account assignments loading state selected from the panel | pass |
| Integrated | Manager | en, de | light | 1440 | No panel on the entry, one inside the frame, language kept through navigation to Administration | pass |

No page errors occurred. Panel screenshots of Overview (English, light, 1440px),
Administration (German, dark, 360px) and the integrated entry were inspected.

Account details Alpine-native rewrite, VS Code Electron/Chromium, 2026-11-28:

| Scope | Role | Language | Theme | Viewport | States/flows | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Standalone, Account details | Manager, Member | en, de | light, dark | 360 x 740 | 88 role/language/theme/state combinations across normal, loading, error, empty, allowance and credit-run states; no horizontal overflow or console errors | pass |
| Standalone, Account details | Manager | en | light | 360 x 740, 1440 x 900 | Opening, transaction, rename and allowance failure/retry; transaction modes, image preview, delete failure, missed-allowance reactivation, history paging and desktop columns | pass |
| Integrated | Manager | en | light | 360 x 740 | Navigate Overview to account details; preserve shell and account content | pass |
| Integrated | Member | de | dark | 360 x 740 | Navigate Overview to uninitialized account; retain language/theme, show Member notice, hide Manager actions and show one review panel | pass |

The German dark phone screenshot for the uninitialized Member view matched its
pre-rewrite rendering on inspection. No browser errors or warnings occurred in
the recorded checks. These are simulated prototype interactions, not application
or backend verification.

Remaining page-body Alpine rewrite, VS Code Electron/Chromium, 2026-11-28:

The Application shell, Overview, Accounts, Administration and Login bodies use
static Alpine templates with component factories. The shared About dialog uses
an Alpine template and scope. Existing designs and simulated behavior are
preserved; page rendering no longer depends on page-body render functions.

| Scope | Role | Language | Theme | Viewport | States/flows | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Standalone, Application shell | Manager | en | browser default | 1316 x 803 | Neutral placeholder body renders with shared shell | pass |
| Standalone, Overview | Manager, Member | en | light | 1316 x 803 | Loading, error/retry, role-specific empty state; failed create retains name, retry opens new account details | pass |
| Standalone, Accounts | Manager, Member | en | browser default | 1316 x 803 | Failed create retains name, retry creates account; Member is shown the Manager-only notice | pass |
| Standalone, Administration | Manager | en, de | light | 1316 x 803 | Language switch; failed password and user saves retain input; user retry shows temporary password; assignments load and save | pass |
| Standalone, Login | Anonymous | en, de | light | 1316 x 803 | Setup mismatch validation, language switch retains input, failed save/retry, return to sign-in; sample sign-in opens Overview | pass |
| Standalone, About | Guest | en | browser default | 1316 x 803 | Four tabs, complete license, notice search and expansion, legal text, Escape closes dialog | pass |
| Standalone, all six converted views | Manager; anonymous Login; guest About | en, de | light, dark | 360 x 740 | Language and theme changes; no horizontal overflow (12 combinations) | pass |
| Integrated | Manager, Member | de | light and dark | 360 x 740, 1316 x 803 | Member sees Profile but not Users/Assignments; Manager navigates Accounts → Overview → Account details; one review panel and no horizontal overflow | pass |

No page errors occurred in these checks. These are simulated prototype
interactions, not application or backend verification and do not constitute
prototype approval.

Credit-run alerts and review scenarios, VS Code Electron/Chromium, 2026-11-29:

| Scope | Role | Language | Theme | Viewport | States/flows | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Standalone, Account details | Manager, Member | en, de | light, dark | 360, 1440 | Failed/error and pending/info alerts, ARIA roles, alert backgrounds, red failed amount, Manager-only details and no horizontal overflow (32 combinations) | pass |
| Standalone, Overview, Account details, Administration and Login | Manager; anonymous Login | en | light | 1440 | All 29 scenario IDs, descriptive labels and explanations; selection retains focus | pass |
| Standalone, Administration | Manager | en | dark | 1440 x 900, 360 x 480 | Icon-free title; pointer and keyboard movement, independent launcher position, tab/value retention, close/reopen position and resize containment | pass |
| Integrated | Manager, Member | en, de | light, dark | 360, 1440 | Navigate Overview to Account details; failed/error and pending/info alerts, Manager-only details and no horizontal overflow (32 combinations) | pass |
| Integrated, Administration | Manager | en | light | 1440 x 900, 360 x 740 | Select unavailable-on-save while viewing Users; follow description to Account assignments, edit Emma and save; failure keeps selection; phone panel has no horizontal overflow | pass |
| Reusable starter, standalone and embedded | — | en | default | 1316 x 803 | Optional descriptions, immediate changes without re-registration, plain-text rendering, 600-character bound and embedded callback | pass |

No page errors occurred. Desktop and phone credit-run alert screenshots and the
icon-free review panel with its scenario description were inspected. These are
prototype checks, not application/backend verification or design approval.

## Current Prototype Draft Verification

These checks cover the current drafts and do not constitute prototype approval.

| Scope | Role | Language | Theme | Viewport | States/flows | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Standalone, Overview | Manager | en | dark | 360 x 740 | Uninitialized-balance and failed-credit badges; no horizontal overflow | pass |
| Standalone, Accounts | Manager | en | dark | 360 x 740 | Member filter selects Ben and Emma for Emma; no horizontal overflow | pass |
| Standalone, Accounts | Manager | de | light | 360 x 740 | Filter and table labels translated; no horizontal overflow | pass |
| Standalone, Account details | Manager, Member | en, de | light, dark | 1440 x 900; 360 x 900 | Members panel is Manager-only; pane actions remain upper-right, Remove stays beside its row; no horizontal overflow (16 combinations) | pass |
| Standalone, Account details | Manager | en, de | dark, light | browser default; 360 x 740 | Assignment failure retains selection; disabled Member selectable; removal confirmation; retirement clears assignments; German dialog; no page errors or phone overflow | pass |
| Standalone, Administration | Manager | en, de | dark | 360 x 740 | Profile language switch, user status badges and action disclosure; no assignments tab; no page errors or horizontal overflow | pass |
| Standalone, Overview | Manager | en | dark | 1280 x 800; 360 x 740 | Uninitialized card shows only identity and "Not initialized"; status badges top-aligned at the upper right; no page errors or horizontal overflow | pass |
| Standalone, Account details | Manager | en | dark | 1280 x 800; 360 x 740 | Credit runs on the right above Transactions; Members title matches the caption style of the other panel titles; no page errors or horizontal overflow | pass |
| Standalone, Administration | Manager | en | dark | 1280 x 800; 360 x 740 | Profile role badge on the display-name row; Users badge reads Inactive; no page errors or horizontal overflow | pass |
| Integrated | Manager | en | dark | browser default | Overview uninitialized card → Account details Credit runs order → Users Inactive badge; no page errors | pass |
| Integrated | Manager, Member | en, de | dark, light | 360 x 740 | Manager navigates Overview → Accounts → Account details → Administration; Member sees assigned accounts and Profile but not Users; language/theme retained; no page errors or horizontal overflow | pass |
| Integrated, Account details | Manager, Member | de | dark | 1440 x 900; 360 x 800 | Navigate Overview → Emma account; Members pane role visibility, pane-action placement and row-level Remove; no horizontal overflow | pass |

`node --check` passed for the modified prototype JavaScript files, and
`git diff --check` passed. These checks cover illustrative prototype behavior
only, not application or backend implementation.
| Standalone, Accounts | Manager | en, de | dark, light | 1440 x 900; 360 x 740 | Filter beside Create account; avatars, title/badge and Members lines aligned; no row underlines; scheduled-deletion table uses the same name cell and two-column phone layout; no page errors or horizontal overflow | pass |
| Standalone, Administration and Overview | Manager | en, de | dark, light | 1440 x 800; 360 x 800 | Users cells use the shared pattern with a middot-separated role · username line; Overview cards use the shared badges; no page errors or horizontal overflow | pass |
| Integrated | Manager | en | dark | 1440 x 800 | Navigate to Accounts: six row avatars, scheduled-deletion avatar, no horizontal overflow | pass |
| Standalone, Accounts | Manager | en, de | dark, light | 1440 x 800; 360 x 800 | Balance · allowance line below the name without stray spacing; Members column on the right; uninitialized row omits the balance; no page errors or horizontal overflow | pass |
| Standalone, Accounts | Manager | en, de | light | 1440 x 800; 360 x 800 | Allowance reads "Receives/Erhält +X EUR monthly/monatlich" after the balance middot; no page errors or horizontal overflow | pass |
| Standalone, Administration | Manager | de | light, dark | 1280 x 800 | Must-change-password badge uses the warning colours; Inactive stays neutral | pass |
