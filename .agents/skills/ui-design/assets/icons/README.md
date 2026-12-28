# Lucide icons

Unmodified copy of the shared prototype icon library. Load the script directly
from this package, or copy this folder into the project's prototype runtime (for
example `shared/vendor/icons/`). Keep this README and the license beside it.
Use Lucide by default in click prototypes, including shared review tooling. A
project's production interface may keep its established icon library; do not
change production icons just to use this prototype foundation.

| Item | Value |
| --- | --- |
| Version | 1.85.0 |
| File | `lucide.min.js`, copied from `dist/umd/lucide.min.js` of the npm package `lucide@1.85.0` |
| Source | <https://registry.npmjs.org/lucide/-/lucide-1.85.0.tgz> |
| Upstream | <https://github.com/lucide-icons/lucide/tree/1.85.0/packages/lucide> |
| SHA-256 | `A271DC76E7E045EA9746A5E5A8BE01B104B6E3EDB6225AC8774A4FCC9B5FF3FF` |
| License | ISC, with MIT notices for Feather-derived icons; [LICENSE](LICENSE) is copied unchanged from the npm package |

The tarball was checked against the npm registry's SHA-512 integrity value before
extracting the script and license. No build step, package installation or CDN is
needed. This is a classic script that exposes `lucide`, including under `file://`.

## Usage

With the script beside the page:

```html
<button type="button">
  <i data-lucide="plus" aria-hidden="true"></i>
  Create item
</button>
<button type="button" aria-label="Close">
  <i data-lucide="x" aria-hidden="true"></i>
</button>
<script src="lucide.min.js"></script>
<script>
  lucide.createIcons();
</script>
```

- Use the project's localized text and accessible names. Keep decorative icons
  hidden from assistive technology; an icon-only control needs an accessible name
  on the control, not just a tooltip.
- Icons render as inline SVG with `currentColor`. Apply the project's semantic
  color, size and stroke conventions through CSS or SVG attributes, not edits to
  the library. Do not convey status by color alone.
- Call `lucide.createIcons()` after the initial markup is ready. It replaces
  `data-lucide` placeholders with SVG; it does not observe later DOM changes.
  After inserting content, initialize the new container with
  `lucide.createIcons({ root: container })`. With Alpine.js, do this in
  `$nextTick` after the content is rendered. Keep click handlers and reactive
  directives on the containing control, not the replaceable icon.
- This full catalog is a prototype convenience, not a production dependency
  prescription. Production code follows its existing framework/icon pipeline.

## Updating

Download a pinned official npm release, verify its tarball integrity, and replace
the script and complete license together. Update the version, source URL and
script SHA-256 above, then test offline rendering and any dynamic integrations.
