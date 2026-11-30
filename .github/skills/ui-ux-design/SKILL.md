---
name: ui-ux-design
description: "Reusable UI/UX design workflow for wireframes, mockups, draw.io annotations, click prototypes, design tokens and design review/approval before implementation. Use when designing, redesigning or changing a screen, dialog, navigation, colors, states or interactions; adding a view; arranging or revising wireframe notes; approving a wireframe or prototype; implementing an approved design; exporting approved previews; or setting up a project's design workflow."
---

# UI/UX Design Workflow

A reusable workflow for reviewing structure and behavior before application
implementation, independent of product domain and frontend framework. Each
project supplies a profile with its paths, roles, languages, viewports, tools
and runtime helpers.

## Before You Start

1. Load the project profile: the file linked from the project's agent
   instructions, otherwise the project file in `references/` (exclude the shared
   `project-profile.md`, `drawio-conventions.md` and `design-system.md`).
   If several project files exist, ask which applies rather than guessing.
   If none exists, follow [Set up a project](#set-up-a-project); never treat a
   shared contract as a configured project profile.
2. Read the project's decision records, design index and approval register named in the profile.
   Project decisions override the profile; the profile overrides the defaults
   in this skill ([precedence](references/project-profile.md#precedence)).
3. Before any design work, including small changes,
   read the profile's design guide and applicable component/pattern notes, plus
   the relevant parts of its brand standard when one is configured, then
   inspect the affected view's existing prototype and nearby application
   implementation (or the closest analogous view for new work). Read relevant
   shared helpers and a usage example from the profile's inventory before
   extending or replacing them. Keep reading scoped to the change; when a
   baseline is absent, record the gap rather than assuming a new convention.
4. Consult relevant optional business-context sources linked by the profile,
   such as domain stories, journey maps or workshop notes, for both wireframe
   and prototype work. Use actors, activities, work objects, handoffs and
   outcomes to inform design; cite the source and relevant activities in the
   artifact's notes. Preserve source ownership and review status. These inputs
   do not replace requirements or decisions; surface conflicts rather than
   inventing policy. Their absence does not block design: do not require their
   creation, a workshop or a separate approval gate.
5. Preserve existing conventions and user edits; do not import another
   project's choices.

## Choose the Path

| Request | Go to |
| --- | --- |
| New view or structural change | [Understand](#1-understand-the-change); create missing wireframes and update affected ones |
| Revise wireframe notes | [Wireframe](#2-wireframe), [annotation scopes](#annotation-scopes) |
| Notes arranged by the user | Run [source checks](references/drawio-conventions.md#source-checks); present the source for review |
| Wireframe approved | [Cleanup and export](#drawing-and-review), then [record approval](#6-finish) |
| Small layout adjustment, interaction, state or text detail | [Understand](#1-understand-the-change), then [Click prototype](#3-click-prototype) and [Verify](#5-verify) |
| Prototype approved | [Record approval](#6-finish); hand off for implementation |
| Color, typography, spacing or component pattern | [Understand](#1-understand-the-change), [Design system](#4-design-system), [Verify](#5-verify) |
| No design setup or profile yet | [Set up a project](#set-up-a-project) |

## Workflow Overview

```mermaid
flowchart LR
  S[Understand the change] --> Q{Wireframe missing or<br>described aspect affected?}
  Q -- yes --> D[Wireframe draft]
  Q -- no, current wireframe approved --> P[Click prototype draft]
  D --> N[User arranges notes]
  N --> W{Wireframe approved?}
  W -- changes --> D
  W -- yes --> C[Clean markers<br>export and inspect preview]
  C --> P
  P --> V[Verify standalone<br>then integrated]
  V --> R{Prototype approved?}
  R -- changes --> Q
  R -- yes --> I[Implementation<br>verified end to end]
```

View state, ordered: `wireframe draft` → `wireframe approved` → `prototype draft` →
`prototype approved` → `implemented`. Views without a wireframe start at
`wireframe draft`. The unchanged-wireframe path requires a current, approved wireframe.
Changing a wireframe returns the view to `wireframe draft`;
changing only the prototype returns it to `prototype draft`. Track the state per
view in the [approval register](references/project-profile.md#approval-register);
Git history keeps earlier versions, so do not number revisions.

## Explicit Approval Gates

Default rules; a project's decision records may strengthen or override them.

- Only explicit user approval of a named artifact's current revision counts.
  Feedback, requested corrections, arrangement confirmation, policy acceptance,
  "proceed" and passing checks are not approval.
- Earlier approvals remain history and never carry over to a changed revision.
- Require a current, approved wireframe before prototype work. When a wireframe
  is created or changed, require its explicit approval and cleaned, inspected
  preview before the prototype. An unchanged, still accurate and approved wireframe
  needs no new approval. Always require prototype
  approval before implementation. Both named current artifacts may be approved together.
- Before each dependent step, check the approval register for the prerequisite's
  approval. Present drafts with verification evidence. After corrections,
  verify and return the draft; do not repeatedly prompt for approval or continue
  dependent work while review is pending.

## Set up a project

### Repository integration

- Install the shared skill, references and starter assets under
  `.agents/skills/ui-ux-design/` (or the agent's supported skill directory).
  Keep this reusable bundle project-neutral; do not copy another project's profile.
- Keep exactly one project profile at `references/<project>.md` inside the skill.
  The shared `references/project-profile.md` is the contract/template, not a
  configured profile. Keep design artifacts and the design index in project
  documentation, linked from this profile; do not duplicate the profile there.
- In the repository's `AGENTS.md` or equivalent agent instructions, link both the
  skill and the chosen profile explicitly and require reading them together.
  That link is the primary discovery route; the skill's `references/` lookup is
  only a fallback. Keep repository-specific links out of the shared skill.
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
3. Reuse the existing design index, or create one. Create the approval register
   with the [required fields](references/project-profile.md#approval-register) if it is missing.
4. Create missing wireframes from the [template](assets/wireframe-template.drawio)
   for views in scope; update existing ones wherever a described aspect is affected.
5. Create a minimal offline prototype runtime when the requested work needs it.
   If the project has no design system, start one from the
   [design-system starter](assets/design-system/) following the
   [design-system contract](references/design-system.md).
   When the project selects Alpine.js, copy the complete
   [interaction-engine asset folder](assets/interaction-engine/alpinejs/) into
   its shared runtime and preserve the license and provenance files.
6. Link the profile from the project's agent instructions.

## 1. Understand the change

1. Read the design index, the approval register and any existing wireframe and prototype for the view. An existing preview may show an older revision and is not the current draft.
2. Read the applicable decisions and requirements (business rules, permissions, localization, accessibility). Do not invent business rules; ask when a policy is unclear.
3. Decide which artifacts change:

| Change | Wireframe | Prototype | Design system |
| --- | --- | --- | --- |
| New view | Required: create; PNG after approval | New page | Only if new patterns are needed |
| Substantial layout, sections, navigation, new controls | Create if missing; update affected drawing and notes | Update | — |
| Small layout adjustments, validation, states, texts, dialog details, interaction | Create if missing; update every affected aspect it describes | Update | — |
| Colors, typography, spacing, component pattern | Create if missing; update if a described aspect is affected | Update affected pages | Update tokens and guides |
| Shell (toolbar, navigation, user menu) | Required: create/update the shell wireframe as affected | Shared shell prototype | If tokens change |

Wireframes are mandatory for every view in scope. Create missing wireframes
before prototype work, including when revisiting an existing view. Compare the
drawing and notes with the current design and proposed change. Update every
aspect they describe that is affected, however small the change; there is no
minor-change or accumulated-mismatch exception. Reconcile existing mismatches
in the affected scope as well. A stale-reference note does not replace an update.

An accurate wireframe needs no edit when the change affects only details it does
not describe. Keep wireframes rough rather than duplicating every prototype detail.
State what must be created or updated, or why the existing wireframe remains accurate.
Do not bypass a pending wireframe review. After creating or changing a source,
obtain explicit approval, then clean, export and inspect before prototype work.
Resolve mismatch notes only after reconciliation; preserve earlier approvals as
history, not approval of changed artifacts. Unaffected wireframes need no status change.

## 2. Wireframe

- Wireframes are always draw.io sources (`.drawio`); projects do not choose another tool. Use one source per substantially different view layout, with one desktop main-content viewport at the profile's width. Keep shared shell chrome in its own wireframe. Start from the [template](assets/wireframe-template.drawio) and follow the [draw.io conventions](references/drawio-conventions.md); a profile may override only their house-style values.
- Write all wireframe text in English, including UI labels, placeholders, notes and connector labels. Product localization applies to prototypes and the application, not wireframes.
- When a project provides dialog masters, use the complete matching template for each concrete dialog: inactive background, frame, header, body and footer. Draw the dialog-specific title, chosen icon and actual action buttons in place; omit an explicitly absent icon and restore the normal title inset. A body-only drawing with textual icon/title/action metadata is not sufficient. Link the canonical master from the owning README rather than creating a competing master.
- For each note, ask whether the detail affects what users see or can do, or is needed to decide the layout. Keep only that key behavior or critical constraint, briefly. Detailed interactions, validation, errors and edge cases belong in the prototype; enduring business and security rules belong in authoritative decisions. Do not discard requirements when shortening notes.
- Omit notes that merely describe what the drawing already shows, such as a visible tab, even after a change.

### Annotation scopes

- Put conditional details under short, bold bracketed scope headers on their own lines, with the detail below.
- Adjacent brackets mean every condition must apply: `[role: manager][state: retired]` applies only to managers viewing a retired item. Add more conditions the same way, such as `[role: manager][state: retired][device: phone]`.
- Write attributes in the profile's order (default: role, state, device or viewport). Do not split one combined condition across headers or put several attributes in one bracket.
- Use separate sections for differing behavior. `[roles: manager, member]` marks a detail shared by either listed role, not both at once.
- Use the profile's scope vocabulary; names and values here are examples, not a closed list.
- Introduce a new attribute when a detail genuinely varies along another dimension, such as `direction: rtl`, `language: ar` or `theme: dark`. Choose a short lowercase name, add it with its values and position in the order to the profile's vocabulary, and reuse it consistently. Take business values such as roles or domain states from requirements; never invent them to justify an attribute.
- Put an empty line before a header that follows other text, not before the first line. General details need no header.
- Order each note: general details first, then the scoped groups. Each distinct scope combination appears at most once per note; collect all its details under that single header instead of repeating it.
- Apply the draw.io [note formatting](references/drawio-conventions.md#notes-and-connectors) for bold headers and line breaks.

Example note:

**[role: manager][state: retired]**<br>
Show the reactivation action.

**[role: manager][state: retired][device: phone]**<br>
Open confirmation full-screen.

### Drawing and review

- Consolidate notes about one area into one note with one arrow. In user-edited sources, change only affected cells.
- Draw every user-visible message, hint or text a change introduces in the drawing itself (in the affected component's position); a note alone is not enough.
- Give a distinct state, variant or exception of an existing component (for example one row or card in a special state) its own dedicated note, linked by its own arrow to that specific element. Do not fold it into the existing note of the generic component, even when a fitting note exists; create a new note and link it to the affected element.
- Mark new or changed notes with the [review marker](references/drawio-conventions.md#review-markers) instead of revision labels in their text.
- Give notes an initial non-overlapping position outside the viewport, then ask the user to arrange them in draw.io, on any side. Do not optimize or overwrite their placement. Arrangement confirmation is not approval.
- Review the draw.io source, never a preview, while the wireframe is a draft. Do not export during creation, revision or arrangement; identify any existing preview as potentially stale. Run the [source checks](references/drawio-conventions.md#source-checks) before presenting the draft.
- After explicit approval, apply the [cleanup](references/drawio-conventions.md#cleanup-after-approval), then [export](references/drawio-conventions.md#export) and view the preview without waiting for a separate request.
- Do not record cleanup as complete or advance to the prototype if export or inspection is blocked. If inspection reveals a design flaw, correct the source and return the new revision for approval.

## 3. Click prototype

- Build an offline prototype from requirements, existing design references and the current approved wireframe. Create missing wireframes and update affected ones through their approval gate first. Use the profile's shared shell, components, formatting helpers, tokens and fictional data. Keep assets local; reuse existing helpers rather than creating parallel ones.
- Keep prototype technology neutral to the target stack (web, desktop such as WPF, or Blazor): plain HTML, CSS and JavaScript that open from the file system without a build step, styled only through the project's design tokens. Do not adopt CSS or component frameworks that impose their own look or utility vocabulary (for example Bootstrap, Foundation or Tailwind).
- When declarative interactions are useful, prefer the skill's optional Alpine.js starter in `assets/interaction-engine/alpinejs/`. It is behavior-only and has no build step. Copy the local classic script, its license and provenance README into the project's prototype runtime; never use a CDN. A project may instead keep plain JavaScript or choose no interaction library. Record the choice and local path in its profile. Use the same interaction patterns in browser prototypes regardless of whether the target application uses WPF, Angular, Blazor or another framework; for desktop targets, map window sizes and native chrome to the profile's prototype viewports.
- Maintain an integrated application entry that composes the existing views, not a specimen gallery. Keep standalone views usable, the directly opened shell neutral and chrome unduplicated. Preserve role, language, theme and fictional data through actual navigation. Keep implementation notes outside the review surface.
- Put prototype-only controls and context in one shared review panel per prototype runtime, not in per-view settings dialogs or inside the reviewed layout. A small circular button in a movable corner opens a non-modal overlay; a keyboard shortcut hides or shows the button for clean screenshots.
- The overlay itself must be movable independently of the corner button, not locked to the center. Provide a draggable header and a keyboard-accessible way to reposition it. Keep its header, tabs and controls reachable within the viewport after moving or resizing.
- Organize the categories as tabs: *Settings* (language, theme, direction when standalone), *States* (sample states, failure switches, reset) and *About this view* (purpose, simulation boundaries, links to README, wireframe and approval register). Show only the selected tab's content; use accessible tab/tabpanel relationships, selected state and keyboard navigation. Switching tabs must preserve control values and view state.
- Give scenarios descriptive labels identifying the affected area, plus a short explanation below the selector. Explain required navigation, dialog opening or submission when an effect is not immediate; preserve existing internal scenario IDs.
- In an integrated entry, only the shell shows the panel; embedded views register through the validated message channel. Keep shell and active-view controls identifiable within the category tabs. Label the panel as review tooling in the project's review language. Reuse the existing helper; when none exists, use the [prototype-review starter](assets/prototype-review/) (`prototype-review.js`, `prototype-review.css`, wired up in `example.html`), whose styles use the design-system tokens with fallbacks.
- Demonstrate loading, empty, error/retry, validation, submitting, success and failure with retained input where applicable, plus the profile's permissions, languages, themes and breakpoints.
- Prototypes illustrate behavior and layout intent; they do not enforce security or define business rules. Their markup and incidental visual details are not production specifications.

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
the profile's matrix of roles, languages, themes, states and breakpoints. Check
keyboard and focus behavior, overflow and console errors.
For review-panel changes, also verify independent overlay movement, viewport
containment, tab keyboard navigation and retained values when switching tabs.

Record evidence separately for standalone and integrated checks. Standalone
success alone is insufficient; report blocked checks rather than claiming full
verification. Passing checks are not design approval.

```markdown
| Scope | Role | Language | Theme | Viewport | States/flows | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Standalone | <role> | <lang> | <theme> | <width> | <checked> | pass / fail / blocked: <reason> |
| Integrated | <role> | <lang> | <theme> | <width> | <checked> | pass / fail / blocked: <reason> |
```

## 6. Finish

- Update the view's register row (state, *Since*, *Last approved*, *Note*) in the same commit as the change or approval; keep the design index's artifact links current. The commit that sets an approved state identifies what was approved.
- Artifact READMEs describe the current design and its verification and link to the register instead of repeating status or keeping revision histories. Complete wireframe cleanup/export without a separate request. Report pending work.
- Summarize changes and actual verification; list open business questions rather than deciding them in the design.
- If an artifact is still a draft, state what awaits review. Do not infer approval from feedback or a general instruction to continue.
- After the view reaches `prototype approved`, hand off implementation with the approved versions, open questions and the states and flows that need application tests. Reconcile any remaining affected wireframe mismatch before handoff. Follow the profile's implementation and verification conventions. Set the view to `implemented` once the application is built and verified.

## Implementation Handoff

Use the approved prototype to preserve workflows, dynamic states, edge cases,
accessibility and responsive layout intent, not as a pixel-perfect specification.
Derive the layout (structure, column count, grouping, ordering, alignment) from
the approved prototype; do not substitute a different arrangement. Derive styling
and fine details (colors, borders, spacing, badges, controls) from the existing
application implementation and its design system, approved component patterns and
chosen UI library or framework, if any. When no related component exists in the
application yet, clarify the styling with the user before implementing. Do not
reproduce incidental prototype spacing, borders or other visual details merely to
match the prototype.
Preserve explicitly approved design-system rules and product-specific visual
requirements, and verify the resulting workflows in the application.

## Project Profiles

- Contract, template and shared/project file split: [project-profile.md](references/project-profile.md).
- Wireframe conventions: [drawio-conventions.md](references/drawio-conventions.md).
- The project's own profile is located as described in [Before You Start](#before-you-start).
