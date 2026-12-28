---
name: ui-design
description: "Reusable UI design workflow for staged click prototypes (rough, interactive, complete), design notes in the prototype review panel, design tokens, local icon assets and design review before implementation. Use for new views, complex dialogs, major layout or flow changes, prototype work, design notes, design-system work, implementation handoff or workflow setup. Skip routine application fixes, copy, translations, layout tweaks and established component reuse."
---

# UI Design Workflow

A reusable workflow for reviewing structure and behavior before application
implementation, independent of product domain and frontend framework. Each view
is designed in one offline click prototype that is built in stages, starting
rough and improving. Each project supplies a profile with its paths, roles,
languages, viewports, tools and runtime helpers.

Use prototypes to review design decisions, not to mirror the application.
For routine implementation with an established pattern, verify the change
directly in the application. Skip the workflow unless the user requests
prototype work or the change introduces a substantial design decision.

## Before You Start

1. Load the project profile: the file linked from the project's agent
   instructions or from the project's pointer skill. Profiles live in the
   project, never in this shared package; `references/` holds only shared
   contracts. If several candidates exist, ask which applies rather than guessing.
   If none exists, follow [Set up a project](#set-up-a-project); never treat a
   shared contract as a configured project profile.
2. Read the project's decision records and design index named in the profile.
   Project decisions override the profile; the profile overrides the defaults
   in this skill ([precedence](references/project-profile.md#precedence)).
3. For prototype work,
   read the profile's design guide and applicable component/pattern notes, plus
   the relevant parts of its brand standard when one is configured, then
   inspect the affected view's existing prototype, its design notes and nearby
   application implementation (or the closest analogous view for new work).
   Read relevant shared helpers and a usage example from the profile's inventory
   before extending or replacing them. Keep reading scoped to the change; when a
   baseline is absent, record the gap rather than assuming a new convention.
4. Consult relevant optional business-context sources linked by the profile,
   such as domain stories, journey maps or workshop notes. Use actors,
   activities, work objects, handoffs and outcomes to inform design; cite the
   source and relevant activities in the prototype's design notes or README.
   Preserve source ownership and review status. These inputs do not replace
   requirements or decisions; surface conflicts rather than inventing policy.
   Their absence does not block design: do not require their creation, a
   workshop or a separate approval gate.
5. Preserve existing conventions and user edits; do not import another
   project's choices.

## Suggest the right starting point

- For a new view, offer a prototype first. For a complex dialog or a major
  change to an existing view, compare the affected layout, actions and states
  with the application and design notes. Suggest extending the existing
  prototype, or creating one if missing.
- If drift would mislead the review, name the concrete differences and offer
  to refresh just those parts first. A request to design a new feature is not
  permission to copy unrelated implementation changes into the prototype.
  Only synchronize on explicit request. Preserve intentional differences,
  scenarios and notes.
- Respect an existing choice without asking again. If the user chooses
  direct implementation, skip the prototype steps and verify in the app.
  For routine work, do not run a comparison; mention significant drift
  noticed incidentally without interrupting the task.

## Choose the Path

| Request | Go to |
| --- | --- |
| New view, or new structure in an existing view | [Understand](#1-understand-the-change), then [Stage 1: rough](#2-staged-prototype) |
| Substantial flow change or complex dialog in an existing view | [Understand](#1-understand-the-change), then [Stage 2: interactive](#2-staged-prototype) |
| Small edit to the prototype itself (layout, interaction, state or text) | [Understand](#1-understand-the-change), then [Stage 3: complete](#2-staged-prototype) and [Verify](#5-verify) |
| Write or revise design notes | [Design notes](#3-design-notes), [annotation scopes](#annotation-scopes) |
| Prototype declared complete | [Finish](#6-finish); hand off for implementation |
| Color, typography, spacing or component pattern | [Understand](#1-understand-the-change), [Design system](#4-design-system), [Verify](#5-verify) |
| View still has a wireframe or annotated drawing | [Migrating wireframes](#migrating-wireframes) |
| No design setup or profile yet | [Set up a project](#set-up-a-project) |

## Workflow Overview

```mermaid
flowchart LR
  S[Understand the change] --> E{Entry stage}
  E -- new view or structure --> R[1 Rough<br>layout and design notes]
  R --> I[2 Interactive<br>main flows and dialogs]
  E -- new flow --> I
  I --> C[3 Complete<br>states, languages, themes]
  E -- small change --> C
  C --> V[Verify standalone<br>then integrated]
  V --> A{Complete?}
  A -- changes --> E
  A -- yes --> M[Implementation<br>verified end to end]
  E -. user confirms<br>early start .-> M
```

The only review state is the prototype's stage: *rough* → *interactive* →
*complete*, recorded in the prototype itself
([stage](references/project-profile.md#prototype-stage)). There is no separate
approval or register: a complete prototype counts as approved for
implementation. Git history keeps earlier versions, so do not number revisions.

## Completion Gate

Default rules; a project's decision records may strengthen or override them.

- Rough and interactive stages are working steps: present them for feedback
  when useful, then continue.
- Whoever works on the prototype, the user or the agent, sets it to *complete*
  once it meets the complete stage and is verified; completion needs no role and
  no further approval.
- Complete the relevant design before implementation unless the user requests
  an earlier start. Revisit the prototype if the design decision changes.
- A small change to a complete prototype keeps it complete. New structure or a
  new flow sets the stage back to *rough* or *interactive* until it is
  completed again.

## Set up a project

### Repository integration

- Install the complete package directly in the agent's supported skill
  directory (for example `.agents/skills/ui-design/`), or mount it as a shared
  folder; see the package [README](README.md). Keep project-specific values in
  the profile. General improvements belong in the package with a
  [CHANGELOG](CHANGELOG.md) entry.
- A directly installed skill needs no pointer. For a shared-folder installation,
  expose it with a pointer skill that repeats this file's front matter, points
  here and links the project profile.
- Keep exactly one project profile in the project's documentation (for example
  `docs/design/ui-design-profile.md`), created from the shared
  [contract](references/project-profile.md), which is not a configured profile.
- In the repository's `AGENTS.md` or equivalent agent instructions, link both the
  skill and the profile explicitly and require reading them together. Keep
  repository-specific links out of the shared package.
- Ask the agent to "set up the design workflow" using the steps below. Reuse an
  existing profile, design index, design system and prototype runtime; starter
  assets are only for missing foundations, never replacements for existing work.
- Verify that the agent-instruction links resolve and the profile identifies the
  actual project resources. Keep existing artifacts and approvals intact.

### Setup steps

1. Detect existing design artifacts, decision records, tokens, prototype runtime
   and implementation conventions.
2. Update the existing profile, or create one from the [profile template](references/project-profile.md#profile-template).
   Ask for business-relevant values such as roles, languages and approval rules;
   never invent them.
3. Reuse the existing design index, or create one.
4. Create a minimal offline prototype runtime when the requested work needs it.
   Load the shared review panel ([prototyping assets](assets/prototyping/))
   directly from this package by relative path instead of copying it, so a
   package update reaches every prototype;
   each prototype page declares its [stage](references/project-profile.md#prototype-stage).
   If the project has no design system, start one from the
   [design-system starter](assets/design-system/) following the
   [design-system contract](references/design-system.md).
   When the project selects Alpine.js, copy the complete
   [interaction-engine asset folder](assets/interaction-engine/) into
   its shared runtime and preserve the license and provenance files.
   Use the shared [Lucide icons](assets/icons/) as the default icon set for click
   prototypes, even when the production application uses another library. Load
   the local script from this package or copy its complete folder, including the
   license and provenance README. Record the prototype icon choice and local
   paths in the project profile; do not change production icons just for prototypes.
5. Link the profile from the project's agent instructions.

## 1. Understand the change

1. Read the design index and the view's existing prototype, its stage, README and design notes.
2. Read the applicable decisions and requirements (business rules, permissions, localization, accessibility). Do not invent business rules; ask when a policy is unclear.
3. For prototype work, decide the entry stage and what changes:

| Change | Entry stage | Design notes | Design system |
| --- | --- | --- | --- |
| New view | Rough: new prototype page | Required for key behavior and constraints | Only if new patterns are needed |
| New sections, navigation or controls in an existing view | Rough, for the affected area | Add or update affected notes | — |
| Substantial flow change or complex dialog | Interactive | Add or update affected notes | — |
| Minor prototype edits to layout, validation, states, copy or interactions | Complete | Update notes whose content is affected | — |
| Colors, typography, spacing, component pattern | Complete, affected pages | Only if a note describes the aspect | Update tokens and guides |
| Shell (toolbar, navigation, user menu) | As above, in the shared shell prototype | As above | If tokens change |

State the entry stage, the affected notes and why. A prototype that has
reached a later stage keeps it; rework the affected area at the entry stage's
level of detail, then bring it back to complete.

## 2. Staged prototype

Build one prototype per view and improve it in place. Stages describe how
far the prototype has progressed; they are not separate files.

1. **Rough.** Layout, sections, navigation, main controls and placeholder
   sample data, plus [design notes](#3-design-notes) for key behavior and
   constraints. Review it in the *Rough* presentation: a review-panel setting
   that shows the same markup in neutral greys without brand colors or
   decoration, so reviewers focus on structure. Wire only what explains the
   layout.
2. **Interactive.** Wire the main flows: dialogs, navigation, validation and
   the sample states needed to judge them. Remove placeholders the flows depend on.
3. **Complete.** Apply the detailed presentation with design tokens and remove
   the *Rough* presentation; it is not kept once the prototype is complete. Demonstrate
   loading, empty, error/retry, validation, submitting, success and failure with
   retained input where applicable, plus the profile's permissions, languages,
   themes and breakpoints. Verify standalone and integrated, then set the stage
   to *complete* and present it with the evidence.

- While both exist, rough and detailed presentations share one markup and
  sample state; switching presentation must keep filters, open dialogs and
  scenario state.
- Present the rough or interactive stage for feedback when the structure or
  flow is uncertain; otherwise continue to the next stage.
- Record the current stage in the prototype.

## 3. Design notes

Design notes replace separate annotated drawings. They live in a sidecar
`design-notes.js` next to the prototype, point to the element they describe by
its `id`, and are listed in the review panel's *Notes* tab, which
can highlight the element and draw numbered markers on the page. Markers are on
automatically while the prototype is not complete; hovering one shows its note and
clicking it highlights the element.

- Write the notes as Markdown inside one tagged template, loaded with a plain
  script tag after the review runtime, so the prototype still opens from
  `file://` (browsers block loading a separate `.md` file there):

  ```js
  PrototypeReview.designNotes`
  ## #create · Create item
  Opens the Create dialog ...

  **[state: read only]**
  Create is disabled.
  `;
  ```

  Each note starts with `## #<element-id> · <Label>`; the file order sets the
  numbering. Body lines keep their line breaks; `**bold**` is shown bold. Avoid
  backticks and `${` in the text. Anyone may edit the texts there without touching
  the markup; adding a note may need an `id` on the element.
- Notes on elements hidden in the current state remain listed and are marked
  *Not shown*; a note whose `id` is not in the page is marked *Not in page*, so a
  renamed or removed element shows up.
- Write all notes in English, independent of the prototype's product language.
- For each note, ask whether the detail affects what users see or can do, or is
  needed to decide the layout. Keep only that key behavior or critical
  constraint, briefly. Omit notes that merely restate what the prototype shows.
  Enduring business and security rules belong in authoritative decisions and
  requirements; do not discard requirements when shortening notes.
- Consolidate notes about one generic area into one note. Give each distinct
  state, variant or exception of a component its own note pointing to that element.
- Note a dialog's behavior on the control that opens it: an open modal dialog
  makes the rest of the page, including the review panel, inert.
- Record open business questions and conflicts with requirements in the note
  for the affected element (`Open question: ...`) until they are resolved, and
  list them in the README.

### Annotation scopes

- Put conditional details under short bracketed scope headers on their own lines, with the detail below. The panel shows the scope as a bold label above its details.
- Adjacent brackets mean every condition must apply: `[role: manager][state: retired]` applies only to managers viewing a retired item. Add more conditions the same way, such as `[role: manager][state: retired][device: phone]`.
- Write attributes in the profile's order (default: role, state, device or viewport). Do not split one combined condition across headers or put several attributes in one bracket.
- Use separate sections for differing behavior. `[roles: manager, member]` marks a detail shared by either listed role, not both at once.
- Use the profile's scope vocabulary; names and values here are examples, not a closed list.
- Introduce a new attribute when a detail genuinely varies along another dimension, such as `direction: rtl`, `language: ar` or `theme: dark`. Choose a short lowercase name, add it with its values and position in the order to the profile's vocabulary, and reuse it consistently. Take business values such as roles or domain states from requirements; never invent them to justify an attribute.
- Put an empty line before a header that follows other text, not before the first line. General details need no header.
- Order each note: general details first, then the scoped groups. Each distinct scope combination appears at most once per note; collect all its details under that single header instead of repeating it.
- Decide per scope whether to simulate it or keep it static. Add a scenario when the condition changes what the user sees or can do and is cheap to fake: role or permission differences, read only, empty, loading, error, conflict. Keep data-driven combinations, rare races, device or viewport details and anything needing disproportionate fake data as static notes. The profile lists which attributes the project simulates.
- Link simulated scopes to their scenario: a select option or checkbox declares the conditions it shows, for example `conditions: ['role: manager']`. A control named like the attribute can also match option values, with spaces written as hyphens (`state: read only` matches `read-only`). When enabled controls cover every condition of a scope, the label gets a *Show in prototype* checkbox: it is ticked while the scope applies, ticking switches to that scenario and unticking returns those controls to their default (the first option, or off). Make the first option of a scenario select the unconditioned default. Scopes no scenario covers stay plain text and are checked manually.

Example note text:

```text
Show the reactivation action.

[role: manager][state: retired][device: phone]
Open confirmation full-screen.
```

### Migrating wireframes

Projects that previously used wireframes or other annotated drawings do not
create new ones. When migrating a view, carry its still-relevant annotations,
including unreviewed changes already reflected in the prototype, into design
notes, then retire the drawings as the profile decides (keep as read-only
history or delete; Git keeps the sources). Record the migration in the README.

## Click prototype rules

- Build from requirements, existing design references and the view's design notes. Use the profile's shared shell, components, formatting helpers, tokens and fictional data. Keep assets local; reuse existing helpers rather than creating parallel ones.
- Keep prototype technology neutral to the target stack: use plain HTML, CSS and JavaScript that open from the file system without a build step, with the project's design tokens for visual styling. Do not adopt CSS or component frameworks that impose their own look or utility vocabulary, such as Bootstrap, Foundation or Tailwind.
- When declarative interactions are useful, prefer the optional [Alpine.js starter](assets/interaction-engine/). It is behavior-only and has no build step. Copy the local classic script, license and provenance README into the project's prototype runtime; never use a CDN. A project may instead keep plain JavaScript or choose no interaction library. Record the choice and local path in its profile. For desktop targets, map window sizes and native chrome to the profile's prototype viewports.
- Prefer the shared local [Lucide icons](assets/icons/) for prototype views and review tooling, even if production has a different icon library. Use another prototype icon set only when the project profile requires it; do not mix sets within a prototype. Follow Lucide's offline initialization, dynamic-rendering and accessibility guidance, and preserve its license and provenance. This prototype default does not prescribe a production icon dependency.
- Maintain an integrated application entry that composes the existing views, not a specimen gallery. Keep standalone views usable, the directly opened shell neutral and chrome unduplicated. Preserve role, language, theme and fictional data through actual navigation. Keep implementation notes outside the review surface.
- Prototypes illustrate behavior and layout intent; they do not enforce security or define business rules. Their markup and incidental visual details are not production specifications.

### Review panel

Put prototype-only controls, notes and context in one shared review panel per
prototype runtime, not in per-view settings dialogs or inside the reviewed layout.
Reuse the existing helper; when none exists, use the
[prototyping starter](assets/prototyping/) (`prototype-review.js`,
`prototype-review.css` and a sample `design-notes.js`, wired up in `example.html`; load the
first two from this package rather than copying them), whose styles use the
design-system tokens with fallbacks.

- A small circular launcher in a movable corner opens a large non-modal dialog
  (960 x 720 px in the starter) centered in the window initially. It overlays the view so the
  prototype keeps its viewport. The reviewer can move it by its title or move
  button and resize it by its corner grip, by pointer and keyboard, within the
  window, or maximize it to fill the browser viewport. Restore returns to its
  floating geometry; maximized dialogs stay expanded. The chosen layout and geometry persist per browser. Long
  content scrolls inside it. Escape closes it and restores focus. A keyboard
  shortcut hides or shows the launcher for clean screenshots.
- The panel stays out of the way: when the pointer leaves it, it collapses to
  its header, and hovering the header expands it again; keyboard focus inside
  it keeps it expanded. Choosing a note or page marker hides the panel and keeps
  the element highlighted. Meanwhile a transparent shield below the markers takes
  the next click, so that click only brings the panel back (without moving focus)
  and never activates the element underneath; markers stay clickable and the
  wheel still scrolls. Escape or the launcher brings it back and refocuses the note.
- The header names the active view and shows its stage, which the runtime
  reads from the page's meta element. While a shown view is not complete, a
  badge with a warning icon and its stage (*Rough stage*, *Interactive stage*)
  sits beside the launcher, so the stage stays visible with the panel closed; it
  disappears at the complete stage.
- Organize four accessible tabs with selected state, tab/tabpanel relationships
  and keyboard navigation. Show only the selected tab; switching tabs preserves
  control values and view state.
  - *Notes*: the view's design notes, with highlighting, page markers (on by default before
    the complete stage, shown with the note on hover), and a *Show in prototype* checkbox
    on each scope a scenario covers.
  - *Scenarios*: sample states as a list grouped by area, showing only the
    selected option's explanation, then failure switches, then reset. Give
    scenarios descriptive labels and explain required navigation, dialog
    opening or submission when an effect is not immediate; preserve existing
    internal scenario IDs.
  - *View*: language, theme, direction (standalone) and, before the complete
    stage, presentation (*Rough* / *Detailed*), as compact segmented controls.
  - *About*: stage, purpose, simulation boundaries, open questions and
    links to the README and design index.
- Label the panel as review tooling in the project's review language. In an
  integrated entry, only the shell shows the panel; embedded views register
  through the validated message channel, including their notes, and receive
  highlight and marker requests. Keep shell and active-view content identifiable
  within each tab.

## 4. Design system

The project's design system lives where the profile's *Design tokens* setting
points. Follow the [design-system contract](references/design-system.md) for its
required parts, token layers and rules.

- Change shared semantic tokens rather than adding color or size literals. Provide values for every supported theme and document contrast for new color pairs.
- Pair status with icon and text cues; keep visible focus and accessible names.
- If the profile names a brand standard, take brand values from it and record any necessary deviation instead of diverging silently ([external brand standard](references/design-system.md#external-brand-standard-optional)).
- Update the affected guides and specimens, then work through the contract's [change checklist](references/design-system.md#change-checklist).

## 5. Verify

Check the focused standalone prototype first, then the integrated entry through
actual navigation. Exercise changed flows, owning-view dialogs, shell context and
the profile's matrix of roles, languages, themes, states and breakpoints, in both
presentations while the rough one exists. Check keyboard and focus behavior, overflow and console errors.
For design-note changes, check that each note highlights its element. For
review-panel changes, also verify the stage and badge, moving and resizing the dialog,
maximizing and restoring, saved-layout migration, viewport containment, collapsing away from the floating dialog,
hiding and returning around highlights with the click shield (also across embedded views), tab keyboard navigation, retained values when switching tabs, and
note highlighting and markers in embedded views.

Rough and interactive stages need only the checks that support their feedback.
The complete stage needs the full matrix. Record evidence separately for
standalone and integrated checks. Standalone success alone is insufficient;
report blocked checks rather than claiming full verification. Passing checks
do not make a prototype complete.

```markdown
| Scope | Role | Language | Theme | Viewport | States/flows | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Standalone | <role> | <lang> | <theme> | <width> | <checked> | pass / fail / blocked: <reason> |
| Integrated | <role> | <lang> | <theme> | <width> | <checked> | pass / fail / blocked: <reason> |
```

## 6. Finish

- Update the prototype's stage in the same commit as the change; keep the design index's artifact links current. The commit that sets *complete* identifies the version handed off.
- Artifact READMEs describe the current design, open questions and verification, not its stage history.
- Summarize changes and actual verification; list open business questions rather than deciding them in the design.
- If the prototype is not complete, state its stage and what is still missing.
- Once the prototype is complete (or the user agreed to start earlier), hand off implementation with its design notes, open questions and the states and flows that need application tests. Follow the profile's implementation and verification conventions.

## Implementation Handoff

Use the complete prototype to preserve workflows, dynamic states, edge cases,
accessibility and responsive layout intent, not as a pixel-perfect specification.
Derive the layout (structure, column count, grouping, ordering and alignment) from
the complete prototype; do not substitute a different arrangement. Treat its
design notes as part of the design. Derive styling
and fine details from the existing application implementation, design system,
approved component patterns and chosen UI library or framework, if any. When no
related component exists in the application yet, clarify the styling with the
user before implementing. Do not reproduce incidental prototype spacing, borders
or other visual details merely to match the prototype.
Preserve explicitly approved design-system rules and product-specific visual
requirements, and verify the resulting workflows in the application.

## Project Profiles

- Contract, template and shared/project file split: [project-profile.md](references/project-profile.md).
- The project's own profile is located as described in [Before You Start](#before-you-start).
