# Project Profile Contract

A project profile binds the reusable workflow to one repository. Keep it short,
factual and maintained with the project. Store it in the project's own
documentation (for example `docs/design/ui-design-profile.md`), never inside this
shared package, and link it from the project's agent instructions and pointer
skill so it is found reliably.

Use exactly one canonical profile per project. Keep design artifacts and the design index in their
project locations and link to them from the profile. The explicit link from
`AGENTS.md` (or equivalent agent instructions) takes priority over directory
discovery. This file defines the contract; it is not the project's filled-in
profile. See the skill's [repository integration guide](../SKILL.md#repository-integration).

## Shared and Project Files

| File | Ownership |
| --- | --- |
| The whole package (`SKILL.md`, `README.md`, `CHANGELOG.md`, `references/`, `assets/`) | Reusable: installed directly or mounted as a shared folder; never add project details |
| The project profile, optional pointer skill, prototypes and design index | Project-owned, in the project's repository; never part of the package |

When adopting the skill elsewhere, install the package, add a pointer skill only
for a shared-folder installation, and create the profile in project documentation.

## Precedence

1. Authoritative project decisions (ADRs, policies, security and business rules).
2. The project profile.
3. Defaults in the skill and its references.

## Required Settings

| Setting | Purpose | When missing |
| --- | --- | --- |
| Design index | Where artifact links, design overview and evidence pointers are kept | Propose a location; create it during setup |
| Prototype stage | How each prototype declares its [stage](#prototype-stage) and who sets it complete | Use the starter's meta element; default: whoever works on the prototype, user or agent |
| Decision records | Authoritative design, completion and domain rules | Use the skill's default completion gate |
| Design baseline | Links to the design guide, component/pattern notes, and prototype/application entry points for finding nearby implementations | Detect existing equivalents; explicitly record absent resources |
| Legacy wireframes (optional) | Location of wireframes or annotated drawings still to be migrated, and whether they are kept as history or deleted after migration | Record "none" |
| Desktop viewport | Width of the main-content area prototypes are designed for | Ask; propose 1440px |
| Product languages | Languages prototypes and the application must provide | Detect from the application; ask |
| Permissions | Roles or permission levels whose behavior differs | Detect from decisions; ask; never invent |
| States and themes | Review states and supported themes | Detect; propose loading, empty, error and success |
| Breakpoints | Phone/desktop verification widths | Ask; propose 360px and the desktop width |
| Design tokens | Location of the design system (tokens, guides, specimens) per the [design-system contract](design-system.md) | Detect; otherwise start from the shared design-system starter when the design system is in scope |
| Prototype runtime | Prototype location, shared runtime with the review panel, integrated entry and helpers; how a prototype supplies its design notes and, before the complete stage, its rough presentation; behavior library and local license/provenance path (none is valid), and, for desktop targets, how window sizes and native chrome map to viewports | Detect; create a minimal offline plain HTML/CSS/JavaScript runtime with the prototyping starter during setup; offer the skill's Alpine.js asset when declarative interactions would help |
| Prototype icon library (optional) | Icon set and version for prototype views and review tooling, local script path, and license/provenance | Default to the shared local Lucide assets; use another set only when the project profile requires it. This does not prescribe the production icon library. |
| Shared helpers | Inventory of reusable UI behavior, styles and utilities, with scope and concrete source/usage links | Inspect the relevant runtime and nearby consumers; record none found rather than inventing helpers |
| Implementation | Application stack, conventions and verification requirements | Detect; ask before implementation |

Detect settings from the repository first. Ask for business-relevant values such
as roles, languages and approval rules; never invent them. Record agreed values
in the profile so later requests do not repeat the questions.

## Optional Business Context

Link existing domain stories, journey maps, process narratives or workshop
notes that can inform prototypes. Record their location and
ownership/review conventions; cite the relevant source and activities when used,
without assuming one story maps to one screen. These are contextual inputs,
not replacements for authoritative requirements and decisions. Missing sources
are not a setup failure: record "none" and proceed without creating them or
introducing a workshop or approval prerequisite.

## Optional Brand Standard

Link an organization-wide style guide the product must follow, if any: the local
snapshot, its provenance (upstream location, revision, snapshot date) and the
deviation log. Handle it per the design-system contract's
[external brand standard](design-system.md#external-brand-standard-optional)
rules. Most projects have none: record "none" and rely on the design system alone.

## Shared Helper Inventory

Identify existing reuse points by purpose, not by prescribed framework or file
name. For each, record whether it belongs to prototypes, the application or
both; link its implementation, associated styles where separate, and usage
documentation or a representative consumer. Examples include dialogs, shell
integration, localization, formatting and form controls, only where they exist.
Do not treat prototype helpers as production components by default.

Keep the inventory focused on shared entry points, not every component. During
setup and affected design work, verify the relevant links and update missing or
stale entries before introducing a parallel helper.

## Scope Vocabulary

List the design-note scope attributes the project uses, their allowed values and their
order in compound headers. Default order: `role`, `state`, `device` or `viewport`.
The vocabulary is extensible: when a note needs another dimension, such as
direction, language or theme, add the attribute, its values and its position in
the order here, then reuse it consistently. Business values (roles, domain states)
come from requirements, never from the annotation vocabulary.

```text
role: <role values>
state: <state values>
device: phone | tablet | desktop
```

## Prototype Stage

The prototype's stage is its only review state, so it is visible where the
design is reviewed; there is no separate approval or register. A complete
prototype counts as approved for implementation. Shared parts such as the shell
or dialog masters are prototypes with their own stage. The page declares it in a
meta element that the review runtime reads:

```html
<meta name="design-review-stage" content="rough">     <!-- rough | interactive | complete -->
```

- The review panel shows the stage in its header and *About* tab; while a shown
  prototype is not complete, a badge with its stage sits beside the launcher.
- Do not number revisions or keep a log: update the meta element in the same
  commit as the change, so Git history shows when a prototype became complete.
  Do not repeat the stage in the design index or READMEs.
- Views built without a prototype are listed in the design index.

## Profile Template

```markdown
# <Project> Design Profile

- Design index: <path>
- Prototype stage: <meta element in each prototype; who sets it complete>
- Decision records: <paths or "none">
- Design baseline: <guide>; component/pattern notes: <paths>; nearby implementations: <prototype/application roots or examples; note absences>
- Business context (optional): <domain stories, journeys or workshop notes; ownership/review conventions; or "none">
- Brand standard (optional): <snapshot path; provenance; deviation log; or "none">
- Legacy wireframes (optional): <path pattern and retirement rule, or "none">
- Desktop viewport: <width>
- Product languages: <languages>
- Permissions: <roles and differences>
- States/themes: <list>
- Breakpoints: <widths>
- Tokens: <path>; contrast/pattern docs: <paths>
- Prototypes: <view path>; shared runtime and review panel: <path>; integrated entry: <path>; design status and notes: <how a prototype supplies them>; behavior library: <none, or name/version and local script, license and provenance paths>; desktop viewport mapping: <window sizes and native chrome, desktop targets only>
- Icon library (optional): <existing set or none; version, local assets, license and provenance paths>
- Shared helpers: <purpose; prototype/application/both; source and style links; usage docs or consumer, repeated per helper; or "none found">
- Implementation: <stack>; verification: <requirements>
- Scope vocabulary: <attributes, values and order>
```
