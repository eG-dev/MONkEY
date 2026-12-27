# POCKET MONkEY Design System

Each [prototype](../prototypes/README.md) declares its own stage; this guide
describes the current design. Its structure was adapted from an earlier
product's design system, while colors,
typography and the application shell are specific to POCKET MONkEY. Design
approval does not certify outstanding accessibility or technical checks.

Neutral tonal panels/cards and restrained elevation replace decorative
outlines; functional control boundaries, selected-state indicators and focus
rings remain. Blazor maps these values into application CSS without importing
the specimen stylesheet. Review the [surface specimen](specimens/colors-surfaces.html)
and [overview prototype](../prototypes/accounts-overview/index.html).

POCKET MONkEY manages household pocket-money accounts on a shared instance.
Managers maintain accounts and record transactions; Members view assigned active accounts.
Prioritize clear balances, unambiguous amounts, and simple everyday tasks over
decoration.

## Contents

- [Color scheme](color-scheme.md): logo-derived brand colors, neutrals, semantic roles, and contrast.
- [Typography](typography.md): Roboto, font assets, and type roles.
- [Logo](logo.md): supplied assets and usage rules.
- [Accessibility](accessibility.md): WCAG 2.2 AA target and outstanding verification.
- [Component design notes](components.md): product-specific patterns on top of MudBlazor.
- [Design-system specimens](specimens/index.html): browser-viewable colors, typography, spacing, and shell examples.
- [Click prototypes](../prototypes/README.md): the application shell and every view, offline.
- [Reference stylesheet](styles.css): imports the design tokens and base styles.

The specimen gallery uses a single column and content-sized embeds rather than
fixed-height cards or nested scrolling. Each specimen reports its natural height
through the shared local script; the gallery validates the sending frame, origin
and height. This also works with opaque `file:` origins in ordinary offline
browsers without cross-frame document access. The page itself owns scrolling.

Verified on 2026-10-23 in ordinary offline Chromium: all 18 specimens fit without
internal horizontal/vertical scrollbars at 1440px, 360px and 320px, including
resizing back to desktop. The status-colour gallery screenshot was inspected.
Fixed specimen-stage heights were removed and narrow sample rows now wrap;
fixed dimensions that illustrate control sizes or tokens remain intentional.

## Authority and Layout

[ADRs](../../ADR/README.md) take precedence over illustrative prototype behavior.
A specimen or prototype does
not create a requirement, permission, API, or business rule.

| Material | Location |
| --- | --- |
| Guide, tokens, and specimens | This directory |
| Shared fonts and images | [docs/design/assets](../assets) |
| Shell design | [Prototype](../prototypes/application-shell/index.html) and [element-linked notes](../prototypes/application-shell/design-notes.js) |
| Click prototypes | [prototypes](../prototypes/README.md), outside the application build |
| Blazor application | [host](../../../app/PocketMonkey.Host/Components/) with MudBlazor and locally bundled Lucide assets |

Do not import the specimen stylesheet into Blazor. When the design primitives are
approved, map the tokens onto MudBlazor's CSS variables in the web application in a
separate, verified change.

## Content and Behavior

- Use friendly, plain, sentence-case copy. Buttons name their consequence:
  "Record deposit", "Delete account", not "OK".
- Do not show success until the backend confirms. Preserve input on failure and
  explain recovery near its source.
- Deliver every user-facing string in German and English. Allow roughly 30-40%
  text expansion for German; do not concatenate translated sentences.
- Format numbers, dates, and money for the selected language without changing the
  stored currency or values. Show an explicit currency and tabular figures for
  amounts. Positive amounts are green, negative amounts red, and zero uses the
  standard text color, always together with the sign.
- Pair status with an icon and text. Give icon-only controls accessible names and
  tooltips; never put essential information only in a tooltip.
- Hide or disable Manager-only actions for Members for clarity only; the backend
  enforces authorization.

## Visual Design

| Area | Baseline |
| --- | --- |
| Brand | Maroon <code style="background-color:#650000;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#650000</code> primary actions, links, and selection; peach <code style="background-color:#E5BFA7;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#E5BFA7</code> as the dark-theme accent and focus color on the toolbar |
| Toolbar | Dark grey <code style="background-color:#2E2E2E;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#2E2E2E</code> with white icons and text |
| Surfaces | White app background, neutral grey <code style="background-color:#EFEFEF;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#EFEFEF</code> borderless panels/cards; charcoal <code style="background-color:#252525;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#252525</code> panels/cards in dark mode |
| Selection | Maroon indicator on a light peach <code style="background-color:#F7EBE3;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#F7EBE3</code> fill |
| Feedback | Success, warning, error, and info with contrast-safe `--status-*-fg` text |
| Amounts | Positive green, negative red, zero standard text, always with a sign |
| Destructive actions | Red `--action-danger` (<code style="background-color:#C62828;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#C62828</code>), always labeled and confirmed |
| Typography | Roboto; body 14px/1.5 Regular; labels and buttons Medium; headings Bold; Light only for large figures |
| Spacing | 2, 4, 8, 12, 16, 20, 24, 32, 40, 48px |
| Radii | 4px controls, 6px panels, 8px dialogs. Use pill shapes for badges and switches |
| Controls | 36px default, 32px compact, 44px touch targets on small screens |
| Elevation | Tones and spacing first; shadows for menus, dialogs, toasts and the temporary drawer, with subtle account-card hover elevation only |
| Motion | Functional 100-240ms transitions; respect reduced-motion preferences |

No gradients, textures, or decorative imagery beyond the logo.

### Application Shell

The [shell prototype](../prototypes/application-shell/index.html)
defines the outer frame only:

- A 56px dark-grey toolbar spanning the full width: hamburger and logo at the
  start, the user button at the end. The user button opens a menu with the user's
  name and role, a link to the profile in Administration, a dark-mode switch, and
  sign out.
- A 264px side navigation below the toolbar. **Overview** is the first entry;
  further entries are defined by view prototypes. **Administration** and
  **About** form a bottom group, separated from the main links and the
  application name/version by subtle dividers. The application name and version
  sit below the navigation.
- A main content container with a maximum width of 1440px, centered in the
  remaining space. Its interior layout belongs to the individual view prototypes.
- From 1440px viewport width, the navigation is pinned and can be collapsed.
  Below 1440px, it becomes a temporary drawer over the content that closes after
  selection, with Escape, or by clicking the backdrop. Opening it must not move the
  toolbar controls.

The same shell must work down to 320px wide on phones.

### Icons and Components

Use the locally bundled Lucide assets from `lucide-static`; never load icons or
fonts from a CDN. Typical icon sizes are 16px in tables, 18px in controls, and
20-24px in navigation and the toolbar. No emoji as icons.

Use MudBlazor alongside accessible native controls and dialogs. The
[component notes](components.md) only record product-specific choices.

## Tokens and Assets

The [reference styles](styles) contain the [colors](styles/colors.css),
[typography](styles/typography.css), [spacing](styles/spacing.css),
[font declarations](styles/fonts.css), and [base rules](styles/base.css) used by
the specimens and the prototype. Keep token names and values synchronized when
they are adopted in Blazor.

Fonts and images live once in [docs/design/assets](../assets); do not duplicate
them in the design system. Specimens and the prototype load all assets locally
and work offline when opened directly from the file system.

## Open Checks

Keyboard and screen-reader behavior, zoom/reflow, German layouts, and phone
widths still need verification. The prototype is not evidence that these checks
have passed.
