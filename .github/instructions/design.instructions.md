---
description: "Use when creating or changing staged click prototypes, design notes, design-system tokens, specimens, or design references under docs/design."
applyTo: "docs/design/**"
---

# Design References

- Read and follow [ADR-0013](../../docs/ADR/ADR-0013-wireframes-and-click-prototypes.md): one prototype per view progresses through rough, interactive and complete. Do not create separate wireframes or approval registers.
- Load the directly installed [ui-design skill](../skills/ui-design/SKILL.md) together with the [POCKET MONkEY profile](../../docs/design/ui-design-profile.md). The skill owns the workflow, note syntax and verification checklist; the profile owns local bindings.
- Preserve user-edited prototypes; make targeted changes instead of regenerating views.
- Track the stage only in each prototype's `design-review-stage` meta element, updated with the change. Complete counts as approved and may be set by the user or agent after verification. Ask before implementing a missing or incomplete prototype; complete and synchronize every prototype in scope before the pull request to main.
- Keep design notes in each view's English `design-notes.js`, anchored to element IDs. Keep the [design index](../../docs/design/README.md) to artifact links and scope, and artifact READMEs to current design, open questions and verification evidence, not revision histories.
- Load the review panel and local Lucide assets directly from the skill. Put notes, scenarios and prototype-only settings in that shared panel, never in the reviewed layout. Preserve the existing page-owned shell composition described by the profile.
- Design references do not override authoritative business, security or accessibility requirements. Report unresolved policy questions and blocked checks rather than inventing rules or claiming completion.
