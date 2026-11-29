# POCKET MONkEY Design Profile

Repository bindings for the reusable [UI/UX design workflow](../SKILL.md),
following the [profile contract](project-profile.md). They apply only here.

## Decisions and Index

- Decision records: [ADR-0013](../../../../docs/ADR/ADR-0013-wireframes-and-click-prototypes.md) owns design decisions and the approval policy; [ADR-0005](../../../../docs/ADR/ADR-0005-e2e-first-verification.md) owns implementation verification.
- Concise constraints: [design instructions](../../../instructions/design.instructions.md).
- Design index: [docs/design/README.md](../../../../docs/design/README.md): artifact links, scope and pointers; no status.
- Approval register: [docs/design/approvals.md](../../../../docs/design/approvals.md): one row per view with its ordered review state and dates; the only place tracking approval status.

## Wireframe Policy

[ADR-0013](../../../../docs/ADR/ADR-0013-wireframes-and-click-prototypes.md)
requires a current, approved wireframe for every view before prototype work.
Create missing wireframes when the view is next worked on; update every affected
aspect described by a drawing or its notes, however small, and reconcile existing
mismatches in the affected scope. An accurate approved wireframe needs no edit
for details it does not describe. Never bypass a pending wireframe review.

After creating or changing a source, obtain explicit approval and complete
cleanup, export and preview inspection before prototype work. Preserve earlier
approvals as history, not approval of changed artifacts. Prototype approval is
always required before implementation.

## Settings

- Design baseline: [design guide](../../../../docs/design/design-system/README.md), [components](../../../../docs/design/design-system/components.md) and [typography](../../../../docs/design/design-system/typography.md); inspect the affected or nearest analogous [prototype](../../../../docs/design/prototypes/) and [Angular component](../../../../app/web/src/app/components/).
- Business context: none. Requirements and ADRs are the authoritative inputs.
- Brand standard: none. The design system is the only visual baseline.
- Wireframe use: required per ADR-0013; update each affected aspect the drawing or notes describe.
- Wireframes: `docs/design/wireframes/<view>/<view>-wireframe.drawio`; approved preview `<view>-wireframe.png` beside it.
- draw.io executable (Windows): `C:\Program Files\draw.io\draw.io.exe`, or
  `%LOCALAPPDATA%\Programs\draw.io\draw.io.exe` for a per-user installation.
- Desktop viewport: 1440px main content; the application shell has its own wireframe. Full-window wireframes (application shell, login) use 1920px.
- Product languages: German and English for prototypes and the application.
- Permissions: Manager (business writes) and Member (read-only). Never treat UI visibility as security enforcement.
- Themes: light and dark.
- Breakpoints: 1440px desktop and 360px phone; phone styles use `@media (max-width: 599px)`.
- Tokens: `docs/design/design-system/styles/*.css` with light and dark values; contrast in `color-scheme.md`, patterns in `components.md` or `typography.md`.
- Prototypes: `docs/design/prototypes/<view>/index.html`; shared runtime `docs/design/prototypes/shared/`; integrated entry `docs/design/prototypes/index.html`; composition notes in the [prototype README](../../../../docs/design/prototypes/README.md). Each page owns its shell where applicable and hosts its own review panel; the integrated entry is a chrome-less frame without one, so no cross-frame messaging is used. This composition overrides the shared skill's embedded-view registration default.
- Implementation: Angular, following the [web instructions](../../../instructions/web.instructions.md).
- Style overrides: none.

## Scope Vocabulary

Order: `role`, `state`, `device` or `viewport`, then any added attributes in the
order listed below. Add a new attribute here with its values and position when a
detail genuinely varies along another dimension.

```text
role: manager | member
state: e.g. retired | uninitialized | password change required | signed out
device: phone
viewport: e.g. below 1440px
edge-case: e.g. duplicate names
```

Use `[roles: manager, member]` only for a detail shared by both roles.
Use `edge-case` after device/viewport scopes for exceptional data conditions,
such as `[edge-case: duplicate names]`, rather than treating them as view states.

## Prototype Runtime

Page skeleton: `<div id="view">`, then `../shared/data.js`, `../shared/prototype.js`,
and an inline script calling `Proto.init`.

```js
Proto.init({
  active: 'overview',            // navigation entry; omit for none
  title: 'pageTitleKey',
  states: [                     // optional review scenarios; IDs stay stable
    { value: 'normal', label: 'Current account cards', description: 'Show the active accounts from the fictional data.' },
    { value: 'loading', label: 'Account cards loading', description: 'Replace account cards with loading placeholders.' },
    { value: 'error', label: 'Account cards could not load', description: 'Show an account-list error and retry action.' }
  ],
  view: overviewView,            // Alpine component factory for the declarative page
  strings: { en: { /* … */ }, de: { /* … */ } }
});
```

Put page structure and repeated content in Alpine templates. The runtime
registers the component on `#view` as `x-data="view"`; reactive `Proto` preferences
and data update the templates without imperative page rendering.

Review labels and descriptions are English tooling text. Name the affected
area and explain any required tab, dialog or action; keep scenario IDs separate
from their readable labels. The panel shows the selected option's description
below the selector.

| Helper | Purpose |
| --- | --- |
| `Proto.t(key, params)` | Translated text; `{name}` placeholders |
| `Proto.money(minor)` / `Proto.amountHtml(minor)` | Signed, colored amount from integer cents |
| `Proto.parseAmount(text, { signed })` | Exact two-decimal input to cents, or `null` |
| `Proto.date(iso, withTime)` | Business-timezone date formatting for the language |
| `Proto.dialog({ title, body, footer, dismissible })` | Modal dialog with focus return |
| `Proto.fieldError(input, message)` | Accessible field error |
| `Proto.request()` | Simulated save; honors "Next save fails" |
| `Proto.toast(text, tone)` | Supplementary confirmation |
| `Proto.data`, `Proto.saveData()` | Fictional data in local storage |
| `Proto.isManager()`, `Proto.currentUser()` | Role-dependent rendering |

- Provide every string in English and German. Use `Proto.t`, `Proto.money` and `Proto.date`; never hard-code translated strings, amounts, currency or dates.
- Amounts are always signed: positive green, negative red, zero standard text.
- Use fictional data and local assets only; no CDNs, fonts or icons from the internet.
- Runtime globals use neutral names (`Proto`, `PROTO_SEED`, `PROTO_ABOUT`, `PROTO_PROJECT_LICENSE`). Local-storage keys stay project-specific through `STORAGE_NAMESPACE` in `prototype.js`, because browsers may share storage across `file://` pages from different projects.
- Behavior library: Alpine.js 3.17.5, copied locally to `docs/design/prototypes/shared/vendor/alpinejs/`; its MIT license and provenance are kept beside the script. It is prototype-only and is not shipped with the application.
- Keep the prototype markup, styling and behavior independent of the production UI framework. The Taiga UI look is approximated through project tokens and styles; do not load Taiga or another styled framework into prototypes.
- `Proto.init` loads the review panel and registers its Settings (language, theme; on shell pages also sample user and navigation), States (`states`, Next save fails, Reset prototype data) and About this view as accessible tabs. The overlay moves independently of its launcher. Per-view purpose and wireframe links live in `REVIEW_VIEWS` in `prototype.js`; add an entry for a new view. Never add review controls or sample notes to the reviewed layout.

## Shared Helpers

| Purpose | Scope | Source and usage references |
| --- | --- | --- |
| Prototype runtime (`Proto.*` above): Alpine.js component behavior, shell, localization, formatting, dialogs, field errors, simulated saves, fictional data | Prototypes | [prototype.js](../../../../docs/design/prototypes/shared/prototype.js), [prototype.css](../../../../docs/design/prototypes/shared/prototype.css), [data.js](../../../../docs/design/prototypes/shared/data.js), [Alpine.js asset and license](../../../../docs/design/prototypes/shared/vendor/alpinejs/); composition in the [prototype README](../../../../docs/design/prototypes/README.md) |
| Review panel for settings, sample states and view context | Prototypes only | [prototype-review.js](../../../../docs/design/prototypes/shared/prototype-review.js) and [prototype-review.css](../../../../docs/design/prototypes/shared/prototype-review.css), unchanged copies of the skill starter, registered by `prototype.js`; the starter includes a launcher stacking fix for short screens. See the [review panel notes](../../../../docs/design/prototypes/README.md#review-panel) |
| About dialog and license text | Prototypes | [about.js](../../../../docs/design/prototypes/shared/about.js), [project-license.js](../../../../docs/design/prototypes/shared/project-license.js); used by the [shell](../../../../docs/design/prototypes/application-shell/index.html) |
| Shared design styles | Prototypes and specimens | [styles.css](../../../../docs/design/design-system/styles.css), [style modules](../../../../docs/design/design-system/styles/), [specimens](../../../../docs/design/design-system/specimens/) |
| Modal dialog | Application | [modal-dialog.ts](../../../../app/web/src/app/components/modal-dialog/modal-dialog.ts), [modal-dialog.html](../../../../app/web/src/app/components/modal-dialog/modal-dialog.html); consumer [profile.html](../../../../app/web/src/app/components/profile/profile.html) |
| Amount formatting and tone | Application | [currency-amount.pipe.ts](../../../../app/web/src/app/pipes/currency-amount/currency-amount.pipe.ts), [amount-tone.pipe.ts](../../../../app/web/src/app/pipes/amount-tone/amount-tone.pipe.ts); consumer [accounts.html](../../../../app/web/src/app/components/accounts/accounts.html) |
| Language and theme | Application | [language](../../../../app/web/src/app/services/language/), [theme](../../../../app/web/src/app/services/theme/) services |

## Verification

- Matrix: Manager and Member, English and German, light and dark, 1440px and 360px, plus the changed review states.
- Exercise simulated save failures with "Next save fails" in the review panel.
- For panel changes, check tab keyboard navigation, retained values, independent
  launcher and overlay movement, resize containment and focus restoration.
- Record evidence in the [prototype README](../../../../docs/design/prototypes/README.md) and the view's state in the [approval register](../../../../docs/design/approvals.md), in the same commit as the change or approval.
- The integrated browser tab may be hidden: prefer `page.evaluate` with `requestSubmit()`/`click()` or `force: true` clicks, and disable the cache (`Network.setCacheDisabled`) so edited `file://` scripts reload.
