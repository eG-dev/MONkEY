# Changelog

Semantic versioning. Breaking changes to the runtime API, page conventions or the profile contract
bump the major version and carry migration notes.

## 4.1.0 - 2026-12-02

- Show each design-note scope as a bold label. When scenario options or
  checkboxes cover the scope (declared `conditions`, or a control named like the
  attribute), add a *Show in prototype* checkbox that is ticked while it applies,
  switches to its scenario and returns to the default scenario when unticked;
  other scopes stay plain text. Add guidance on when to simulate a scope and when
  to keep it static. Existing note texts need no changes.
- Remove the visible resize icon from the dialog corner, where the scrollbar
  covered it; the corner remains a drag and keyboard resize handle.
- Center the review dialog initially and replace side docking with maximize and
  restore. Maximized review fills and tracks the browser viewport and stays
  expanded; restoring keeps the floating size and position. Saved docked layouts
  open as floating dialogs, retaining any saved floating geometry.
- Link the offline example's About tab to the bundled package README.

## 4.0.0 - 2026-12-02

- Refresh review markers when target visibility changes through attributes,
  styles or classes, and clear highlights when their target is hidden.
- The review panel opens as a large movable and resizable dialog by default; the
  side-docked panel remains available. Layout and geometry persist per browser.
- The panel collapses to its header when the pointer leaves it (after 400 ms) and
  expands when the header is hovered. It hides while a note or marker highlight is shown;
  a transparent click shield then makes the next click only bring the panel back,
  while markers stay clickable. Embedded views forward clicks and Escape to the
  hosting shell and show their own shield.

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
