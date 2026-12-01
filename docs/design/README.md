# POCKET MONkEY design references

Offline staged click prototypes, element-linked design notes and the design
system for POCKET MONkEY.

- [ADR-0013](../ADR/ADR-0013-wireframes-and-click-prototypes.md) owns the staged
  design workflow and completion policy.
- The directly installed [UI design skill](../../.github/skills/ui-design/SKILL.md)
  and project-owned [POCKET MONkEY profile](ui-design-profile.md) own procedures,
  annotation syntax and local bindings. There is no shared mount or pointer skill.
- [Prototype notes](prototypes/README.md) describe the current design, review
  panel, integrated entry, open questions and verification.
- The [design system](design-system/README.md) holds tokens, guides and
  browser-viewable [specimens](design-system/specimens/index.html); shared fonts
  and images live in [assets](assets/).

## Prototype stage

One prototype per view progresses in place through **rough** (structure and
notes), **interactive** (main flows and dialogs) and **complete** (detailed
states, languages, themes and supported viewports, verified standalone and
integrated). Its `design-review-stage` meta element is its only review state,
displayed by the shared review panel; do not duplicate stage values here.

Complete counts as approved for implementation and may be set by the user or
agent after verification. Ask before starting application implementation from
a missing/incomplete prototype; every prototype in scope must be complete and
synchronized by the pull request to main. Views built without a prototype: none.

Design notes live in each prototype's English `design-notes.js`, linked to
element IDs and reviewed in the Notes tab with highlighting and optional numbered
markers. Separate draw.io wireframes, PNG previews and the approval register have
been retired after migrating their relevant annotations. Git preserves their
sources and approval history; do not recreate parallel references.

## Views

| View | Prototype | Design notes |
| --- | --- | --- |
| Application shell | [shell](prototypes/application-shell/index.html) | [notes](prototypes/application-shell/design-notes.js) |
| Accounts overview | [overview](prototypes/accounts-overview/index.html) | [notes](prototypes/accounts-overview/design-notes.js) |
| Accounts | [accounts](prototypes/accounts/index.html) | [notes](prototypes/accounts/design-notes.js) |
| Account details | [details](prototypes/account-details/index.html) | [notes](prototypes/account-details/design-notes.js) |
| Administration | [administration](prototypes/administration/index.html) | [notes](prototypes/administration/design-notes.js) |
| Login | [login](prototypes/login/index.html) | [notes](prototypes/login/design-notes.js) |
| About | [about](prototypes/about/index.html) | [notes](prototypes/about/design-notes.js) |
| Integrated entry | [index](prototypes/index.html) | Composes the views; not an additional product view |

## Scope

| View | Scope |
| --- | --- |
| Application shell | Shared navigation, identity controls, content boundaries and responsive structure, without specific view content |
| Accounts overview | Application home with assigned active accounts, balances and allowance information; no marketing page |
| Accounts | Manager account creation/management, Member filter and retired accounts |
| Account details | Identity/image, balance/opening, Member assignments, transactions/history, deposit/withdrawal dialog, allowance configuration/execution |
| Administration | Personal preferences/password change; Manager user management and last-manager protection |
| Login | First-Manager setup, sign-in, forced password change and session-expiry states |
| About | Product information, project license, third-party notices and legal information in one shared dialog |

Forms, dialogs, confirmations, uploads and validation/retry states belong to
their owning view. Instance settings remain deployment configuration. Dedicated
reversals remain deferred; monthly reports are outside the product scope.

References guide implementation but do not override ADRs, backend authorization,
exact money or real-stack verification, and do not establish business rules.
Use fictional data only; never include private financial data or credentials.
