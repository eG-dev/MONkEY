# POCKET MONkEY Repository Instructions

## Product Name

- The application is named **POCKET MONkEY**, with a lowercase `k`, a pun on managing pocket money. Use that spelling in product-facing text and documentation; do not rename existing technical identifiers or paths merely to match the display name.

## Product Context

- POCKET MONkEY is a pocket-money application for small households or groups. Avoid raising speculative privacy concerns or adding privacy requirements without a concrete connection to the task. Continue to follow agreed access controls, security requirements and applicable ADRs.

## Architecture Decisions

- Read and follow applicable ADRs in `docs/ADR/` before changing code, plans, or instructions. ADRs are the authoritative record of agreed architectural decisions; do not silently depart from them.
- Follow [ADR-0001](../docs/ADR/ADR-0001-architecture-decision-records.md) when creating or updating decision records: concise Markdown, required Context and Decision, no Reviewers or Status, optional Alternatives only when evaluated, and Mermaid diagrams where useful.
- Maintain one authoritative ADR per coherent topic. Update it in place after approval, keeping its number/filename and concise dated change rationale; add a new record for a distinct topic rather than a revised decision. Use commit-specific references for historical wording.
- Write ADRs from a product perspective. Document enduring architecture and rationale, not delivery history.
- If a request or existing implementation conflicts with an ADR, identify the conflict and obtain agreement on the decision change before implementing it. Record the approved change and preserve history as specified in ADR-0001.
- Record accepted decisions when needed, not speculative ADRs for unresolved proposals. Link affected plans and instructions to the applicable records.
- Use the [ADR index](../docs/ADR/README.md) to identify applicable records: application boundaries, shared access, language/timezone, E2E-first verification, GitHub delivery, and the staged-prototype design process are already documented.

## UI Design

- For design work and implementation handoff, load the [ui-design skill](skills/ui-design/SKILL.md) together with the [POCKET MONkEY profile](../docs/design/ui-design-profile.md). The complete skill lives directly in `.github/skills/ui-design`, not in a shared mount or pointer.
- Follow [ADR-0013](../docs/ADR/ADR-0013-wireframes-and-click-prototypes.md): one staged prototype per view, element-linked design notes, and completion instead of a separate approval register. Ask before starting implementation from a missing or incomplete prototype; every prototype in scope must be complete and synchronized by the pull request to main.

## Backend Design Review

- Before designing or changing backend models, database schemas, entities, endpoint contracts, or service responsibilities, load the combined [backend/data design skill](skills/backend-data-design/SKILL.md) and follow the [backend review gate](instructions/backend.instructions.md), including when work starts in a plan rather than a backend file.
- Present a revisioned design proposal with class, namespace, and file references, then wait for explicit approval before implementing the reviewed design. Identify applicable ADRs and proposed architectural decisions; record accepted enduring decisions according to ADR-0001, not every implementation detail.

## Repository Layout

- Application paths are `app/web`, `app/backend`, `tests/e2e`, `tests/integration`, and `deploy`; the solution and shared build configuration live at the root. Use [Development and Testing](../docs/wiki/contributors/Development-and-Testing.md) for commands.
- Maintain concise current guides in `docs/wiki`; do not add timestamped implementation or verification logs to documentation. Use Git history for delivery history and ADRs for enduring decisions.
- Repository cleanup does not authorize deleting deployed Azure resources, rewriting Git history, changing visibility, or publishing releases.

## Product Invariants

- The backend owns authorization, business rules, persistence, and jobs; Angular/Web-BFF owns rendering and transport. UI guards are not security enforcement.
- Use a shared instance with Manager and Member roles, not tenancy. Members read only assigned active accounts; Managers read all accounts and perform business writes. Personal preferences do not grant business-write access. Do not add email or Azure data import.
- Financial writes must be atomic, use exact monetary arithmetic, and be safe under retries/concurrency. Jobs must be idempotent. Do not silently rewrite financial history.
- Keep SSR identity and language request-scoped. Never expose server secrets or privately cache one user's response for another user.
- Deliver German and English with every UI feature and bundle runtime assets locally. Keep language, currency, UTC timestamps, and the business timezone configured by `TZ` separate.

## Verification

- Follow [E2E-first verification](../docs/ADR/ADR-0005-e2e-first-verification.md) and [Development and Testing](../docs/wiki/contributors/Development-and-Testing.md). Do not require routine unit tests or a unit-coverage quota.
- Run the narrow checks relevant to the touched area and report what actually ran. Record reproducible application commands after scaffolding; do not invent tooling commands or claim unavailable checks passed.
- Keep proposed library choices, deployment details, and unresolved business policies in task-specific plans until evaluated and agreed. Add ADRs when decisions are accepted.