# Changelog

Semantic versioning. Breaking changes to the runtime API, page conventions or the profile contract
bump the major version and carry migration notes.

## Unreleased

- Support direct installation in an agent's skill directory without a shared
  mount or pointer skill; project profiles remain in project documentation.
- Refresh note target availability when opening the panel or returning to Notes,
  including content rendered after registration or changed through view navigation.

## 3.0.0 - 2026-12-01

- Made the bundled Lucide icons the default for prototype views and review tooling.
- Updated the shared review panel to render its controls with Lucide.
- Breaking page convention: load the local `assets/icons/lucide.min.js` before
  `assets/prototyping/prototype-review.js`.

### Migration from 2.x

- Load Lucide before the review runtime on every prototype page, including the
  shared shell and standalone views. The runtime now reports an error if Lucide
  is missing.
- Use the bundled Lucide set for prototype content; keep any separate production
  icon pipeline unchanged.

## 2.0.1 - 2026-12-01

- Moved the package from `shared/skills/feature/ui-design/` to
  `shared/skills/feature/skills/ui-design/` alongside the other feature skills. Update
  package and prototype references; the runtime and project profile contract are unchanged.

## 2.0.0 - 2026-12-01

- Added the optional local Lucide 1.85.0 classic-script bundle with the complete
  ISC and Feather-derived MIT license notices, provenance, checksum and offline,
  accessible usage guidance. Existing projects keep their established icon sets.
- Added an optional icon-library setting to the project profile contract.
- Flattened the asset folders: Alpine.js lives directly in
  `assets/interaction-engine/`, and Lucide directly in `assets/icons/`.
- Renamed `assets/prototype-review/` to `assets/prototyping/`; the runtime API and
  `prototype-review.js`/`.css` filenames are unchanged.
- Moved the package to `shared/skills/feature/ui-design/` so it travels with the
  feature suite. The suite's pointer generator now discovers it.

### Migration from 1.0.0

- Update package and prototype asset references to `shared/skills/feature/ui-design/`.
- Change package references from `assets/interaction-engine/alpinejs/` to
  `assets/interaction-engine/`. Keep the script, README and license together.
- Change package references from `assets/prototype-review/` to
  `assets/prototyping/`.
- No production icon migration was required at 2.0.0. Lucide was a prototype
  foundation and did not replace existing project icons.

## 1.0.0 — 2026-12-01

First shared release, derived from the MONkEY skill (previously named `ui-ux-design`); the shared skill is now named `ui-design`.

- Staged click prototypes per view (`rough` → `interactive` → `complete`), declared by the
  `design-review-stage` meta element; a complete prototype counts as approved.
- Removed draw.io wireframes, their conventions and template, and the approval register.
- Docked, wide review panel (Settings, States, About, Notes) with the stage badge.
- Design notes in a sidecar `design-notes.js` (Markdown body via `PrototypeReview.designNotes`),
  resolved by element id, replacing `data-design-note` attributes.
- Numbered note markers, shown automatically before `complete`, with hover popup and a click
  highlight (semi-transparent overlay).
- Single shared runtime: prototypes load it from the package instead of copying it.
- Completion: whoever works on a prototype, user or agent, sets it complete. Implementation
  from an incomplete prototype starts only after asking the user; by the pull request to the main
  branch every prototype in scope is complete and in sync with the implementation.
- Project profile moved out of the package into project documentation; pointer-skill integration.

### Migration from the MONkEY skill

- Move the profile from `references/<project>.md` to project docs and link it from `AGENTS.md`.
- Replace the copied `prototype-review` runtime with relative links to this package.
- Convert `data-design-note` attributes to a `design-notes.js` file per prototype.
- Replace approval-register rows with each prototype's stage meta element.
