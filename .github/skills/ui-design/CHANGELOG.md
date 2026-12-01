# Changelog

Semantic versioning. Breaking changes to the runtime API, page conventions or the profile contract
bump the major version and carry migration notes.

## Unreleased

- Refresh review markers when target visibility changes through attributes,
  styles or classes, and clear highlights when their target is hidden.

## 3.0.0 - 2026-12-01

- Replaced separate wireframes and approval registers with staged click prototypes
  (`rough`, `interactive`, `complete`). A complete prototype is approved for implementation.
- Ask before starting implementation from an incomplete prototype; prototypes in scope
  must be complete and synchronized with implementation by the pull request to main.
- Redesigned the docked review panel with a stage badge and element-linked design notes
  in a `design-notes.js` sidecar, including numbered markers and highlights.
  Note targets refresh when opening the panel or returning to Notes.
- Made the prototype review runtime shared and loaded directly by prototype pages.
- Added bundled Lucide icons for prototype views and the review panel, with offline
  usage guidance and license notices. The project profile can specify an icon library.
- Supported direct installation in an agent's skill directory as well as shared
  installations. Project profiles live in project documentation.

## 2.0.0

- Replace wireframes and approval-register entries with staged prototypes and
  their `design-review-stage` meta elements. Convert `data-design-note` attributes
  to element-linked notes in a `design-notes.js` sidecar.
- Move the project profile into project documentation and link it from agent
  instructions. Load the shared review runtime instead of a copied runtime.
- Update asset references from `assets/prototype-review/` to `assets/prototyping/`
  and from `assets/interaction-engine/alpinejs/` to `assets/interaction-engine/`.
- Load `assets/icons/lucide.min.js` before `assets/prototyping/prototype-review.js`
  on every prototype page, including standalone views and the shared shell.
  Production icon pipelines do not need to change.

## 1.0.0

Originally developed as `ui-ux-design` in the
[POCKET MONkEY repository](https://github.com/eG-dev/MONkEY).
