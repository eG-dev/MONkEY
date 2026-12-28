# ADR-0013 Wireframes and Click Prototypes

_Creation date_: 2026-10-10
_Updated_: 2026-12-28

## Context

New views and substantial interaction changes benefit from early design review.
Mirroring every application fix in a prototype doubles maintenance without
helping reviewers decide how the interface should work.
Contributors and coding agents need a shared way to
agree on structure and behavior that is quick to change, reviewable without the
running application, and does not tie every view to the current application shell.

Separate drawings, annotated previews and click prototypes duplicate structure
and drift apart. Static images also hide validation, dialogs, roles, languages
and phone layouts. One executable design can start rough and gain detail without
maintaining parallel artifacts. The workflow must respect business rules, permissions,
accessibility and localization requirements without depending on a particular
product domain or frontend framework.

## Decision

### When to prototype

- Offer a prototype before implementing a new view. For complex dialogs or
  substantial changes to structure or flows, compare the affected area with
  the current application. Suggest extending the existing prototype or
  creating one if missing. If differences would distort the design review,
  identify them and recommend a targeted refresh first.
- The user can choose direct implementation. The suggestion is not an
  approval gate or a merge or release requirement. Mention significant
  differences noticed during routine work without interrupting it.
- Implement minor layout adjustments, bug fixes, copy and translation changes
  and reuse of existing components directly when the intended behavior is
  already clear. Verify in the application. No prototype, stage change,
  approval or later synchronization is required for these edits.

### One staged prototype

- For each view being prototyped, use one offline HTML/CSS/JavaScript click prototype, using local
  assets, shared design tokens, helpers and fictional data. It opens from the
  file system without a build or running application.
- Progress in place through **rough** (structure and key constraints, neutral
  presentation), **interactive** (main flows, dialogs and validation) and
  **complete** (relevant states, permissions, German/English, light/dark and
  responsive layouts, verified standalone and integrated). Remove the rough
  presentation at completion. Stages are working steps, not approval gates.
- Keep concise English design notes in each view's sidecar, linked to element
  IDs. The shared review panel lists notes, highlights targets and can show
  numbered markers. Do not create separate annotated drawings or PNG previews.
- The prototype's `design-review-stage` meta element is its only review state.
  Update it with the design; do not keep an approval register or revision log.
  Git preserves former drawings, approvals and earlier prototype versions.

### Completion and implementation

- A complete prototype counts as approved for implementation. Whoever works on
  it, user or agent, sets it complete after verification; no additional approval
  or role is required. Present uncertain structure or flows for feedback.
- New structure or flows require reworking the affected area at the rough or
  interactive stage. Small changes to a complete prototype keep it complete
  after verification.
- When prototyping, complete the design before handoff unless the user explicitly
  requests an earlier start. Revisit the prototype when the design decision
  changes, not to reproduce the application for every pull request.
- Bring changes from the running application back into a prototype only when
  the user explicitly requests it. Never synchronize automatically. Use the
  implementation as a reference and preserve intentional design differences,
  prototype-specific scenarios and design notes.
- Prototypes and notes guide layout and behavior, not incidental pixel details.
  They enforce no security and establish no business rules or production APIs.
  ADRs and authoritative domain constraints retain precedence. Application
  implementation follows [ADR-0005](ADR-0005-e2e-first-verification.md).

### Shared review tooling and integration

- Keep notes, sample scenarios and prototype-only preferences outside the product
  layout in one shared docked review panel. Load its runtime and local Lucide
  assets directly from the repository skill, rather than duplicating the panel.
- Maintain a full-application review entry composed from the standalone views
  and shared shell, not a specimen gallery or copied markup. Actual navigation
  preserves preferences, role and fictional data without duplicate chrome.
- Verify standalone first, then integrated through actual navigation. Record
  evidence separately and disclose blocked checks; tests alone do not set a
  stage. Composition details belong in the prototype documentation.

The directly installed [UI design skill](../../.agents/skills/ui-design/SKILL.md)
owns procedures and shared contracts. The project-owned
[POCKET MONkEY profile](../design/ui-design-profile.md) owns repository bindings;
the [design instructions](../../.agents/instructions/design.instructions.md)
route contributors to both. The [design index](../design/README.md) owns artifact
links; artifact READMEs describe current design, open questions and verification.

## Change History

- 2026-12-28: Recommend focused comparisons when substantial design decisions
  arise. Keep refreshes opt-in to catch drift without maintaining a second UI
  or overwriting intentional design differences.

- 2026-12-01: Replaced separate wireframes and explicit artifact approvals with one
  staged prototype and element-linked design notes. Completion is the handoff,
  reducing duplicated references and review administration while retaining
  standalone/integrated verification and authoritative product rules.
- 2026-11-28: Required current approved wireframes for every view and updates to every affected aspect they describe, including small changes, to keep structural references aligned with prototypes. Existing gaps are addressed when the affected view is next worked on; previous approvals remain historical.
- 2026-10-31: Moved review state into a single approval register with ordered per-view states, relying on Git history instead of numbered revisions and approval logs, and moved prototype-only controls into a shared review panel. Status was scattered across long revision logs and settings dialogs overlapped the reviewed layout; approval gates are unchanged.
- 2026-10-31: Made wireframes depend on review value, with cumulative mismatch tracking, so small changes can go directly to the prototype without letting drawings drift silently. Prototype approval before implementation is unchanged.
- 2026-10-30: Split the skill into a reusable core with default approval rules, a project-profile contract, draw.io conventions with a starter template, and a separate POCKET MONkEY profile, so the workflow can be adopted elsewhere while this record continues to define the local policy.
- 2026-10-30: Consolidated annotation handling, verification/evidence steps, approval administration, the workflow diagram and local bindings in the skill, leaving this ADR responsible for decisions/rationale and instructions for concise constraints/routing. This reduces drift without changing design or approval requirements.
- 2026-10-30: Defined adjacent scope attributes as a combined condition and separated reusable design/review principles from repository-specific bindings, so the workflow can be adopted in other domains and frameworks.
- 2026-10-30: Clarified singular role headers and separate sections for differing role behavior, so each detail's audience is clear.
- 2026-10-30: Made scope headers bold and separated them from preceding note text with a blank line, improving annotation scanability.
- 2026-10-30: Moved PNG export until after source approval and review-marker cleanup, avoiding repeated exports while the editable wireframe is still changing.
- 2026-10-30: Clarified that wireframe notes capture only behavior needed to review the view, use a bracketed first-line scope header when details are conditional, and leave detailed interactions and enduring rules to their authoritative records, to keep wireframes readable.
- 2026-10-30: Excluded notes that merely repeat visible wireframe content, including revision changes, while retaining necessary details not conveyed by the drawing.
- 2026-10-23: Added a global application composition and standalone-then-integrated
    verification, following the requested prototype review pattern. This exposes
    navigation, dialog and shell-context problems that isolated views cannot show;
    standalone references and explicit design approval gates remain unchanged.
- 2026-10-21: Adopted temporary visual review markers and automatic post-approval cleanup/export instead of revision labels in annotation prose; user layout and approval gates remain unchanged.
- 2026-10-10: Adopted external component-directed notes and user-arranged annotation layout instead of in-viewport callouts and automatic layout optimization.
