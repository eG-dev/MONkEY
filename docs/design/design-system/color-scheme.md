# Color Scheme

Brand colors are sampled from the supplied
[logo](../assets/images/monkey.png); everything else is derived. Values are
defined in [colors.css](styles/colors.css). Calculated contrast ratios are token
pairs, not rendered-state test results.

## Core Palette

| Role | Token | Hex | Intended use |
| --- | --- | --- | --- |
| Primary | `--pm-color-primary` | <code style="background-color:#650000;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#650000</code> | Logo maroon: primary actions, links, selection indicator, focus |
| Secondary | `--pm-color-secondary` | <code style="background-color:#E5BFA7;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#E5BFA7</code> | Logo peach: dark-theme actions and links, focus on the toolbar |
| Tertiary | `--pm-color-tertiary` | <code style="background-color:#F7EBE3;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#F7EBE3</code> | Light peach: selected navigation and subtle brand fills |
| Toolbar | `--pm-color-toolbar` | <code style="background-color:#2E2E2E;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#2E2E2E</code> | Dark-grey application toolbar |
| Toolbar dark | `--pm-color-toolbar-dark` | <code style="background-color:#1F1F1F;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#1F1F1F</code> | Toolbar in the dark theme |
| Background | `--pm-color-background` | <code style="background-color:#FFFFFF;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#FFFFFF</code> | Light app background |
| Surface | `--pm-color-surface` | <code style="background-color:#EFEFEF;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#EFEFEF</code> | Panels and content surfaces |
| Background dark | `--pm-color-background-dark` | <code style="background-color:#121212;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#121212</code> | Dark app background |
| Surface dark | `--pm-color-surface-dark` | <code style="background-color:#252525;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#252525</code> | Dark panels |
| Surface raised dark | `--pm-color-surface-raised-dark` | <code style="background-color:#262626;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#262626</code> | Dark menus and dialogs |
| Text | `--pm-color-text` | <code style="background-color:#242424;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#242424</code> | Primary text on light surfaces |
| Text dark | `--pm-color-text-dark` | <code style="background-color:#E0E0E0;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#E0E0E0</code> | Primary text on dark surfaces |
| Text dimmed | `--pm-color-text-dimmed` | <code style="background-color:#666666;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#666666</code> | Supporting execution text on light surfaces |
| Text dimmed dark | `--pm-color-text-dimmed-dark` | <code style="background-color:#A6A6A6;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#A6A6A6</code> | Supporting execution text on dark surfaces |
| Success | `--pm-color-success` | <code style="background-color:#00C853;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#00C853</code> | Confirmed outcomes |
| Warning | `--pm-color-warning` | <code style="background-color:#FF9800;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#FF9800</code> | Attention required |
| Error | `--pm-color-error` | <code style="background-color:#F44336;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#F44336</code> | Errors and validation |
| Info | `--pm-color-info` | <code style="background-color:#2196F3;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#2196F3</code> | Information |
| Danger | `--pm-color-danger` | <code style="background-color:#C62828;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#C62828</code> | Destructive actions |

Keep the color badges in sync with the values in [colors.css](styles/colors.css).
Markdown renderers that strip inline styles show the hex codes without colors.

Neutrals are pure greys (`--grey-0` to `--grey-900`) so they do not compete
with the warm brand colors. Components use the semantic aliases such as
`--text-primary`, `--surface-panel`, and `--action-primary`, never raw hex values.

## Application

### Text Dimmed

The overview execution-information
row is below the monthly allowance. Successful and scheduled execution text uses
the theme-aware semantic token `--text-dimmed`, backed by these core tokens:

| Role | Token | Hex | Intended use |
| --- | --- | --- | --- |
| Text dimmed | `--pm-color-text-dimmed` | <code style="background-color:#666666;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#666666</code> | Supporting execution text on light surfaces |
| Text dimmed dark | `--pm-color-text-dimmed-dark` | <code style="background-color:#A6A6A6;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#A6A6A6</code> | Supporting execution text on dark surfaces |

Calculated contrast for the light token: 5.74:1 on white, 4.99:1 on
card <code style="background-color:#EFEFEF;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#EFEFEF</code>, and 4.82:1 on hovered card <code style="background-color:#EBEBEB;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#EBEBEB</code>. The dark token:
7.70:1 on app <code style="background-color:#121212;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#121212</code>, 6.30:1 on card <code style="background-color:#252525;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#252525</code>, and 5.74:1 on hovered card
<code style="background-color:#2C2C2C;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#2C2C2C</code>. All exceed 4.5:1 for normal text. Amount colors retain their existing
meaning. Failed executions use the [Error text](#error-text) foreground with an
explicit failure label. Definitions and semantic theme mappings are in
[colors.css](styles/colors.css); both treatments appear in the
[surface specimen](specimens/colors-surfaces.html).

### Error Text

Failed executions use Error rather than Danger, with a distinct, contrast-safe
error-text variant. The Error core swatch
remains `--pm-color-error`: <code style="background-color:#F44336;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#F44336</code>; it is not suitable for small text on light
cards (3.68:1 on white, 3.20:1 on <code style="background-color:#EFEFEF;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#EFEFEF</code>, 3.09:1 on hover <code style="background-color:#EBEBEB;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#EBEBEB</code>).

| Role | Derived token | Semantic alias | Light | Dark |
| --- | --- | --- | --- | --- |
| Error text | `--error-text-fg` | `--status-error-fg` | <code style="background-color:#C4352B;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#C4352B</code> | <code style="background-color:#FF6B60;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#FF6B60</code> |

The light variant keeps the Error swatch's warm-red direction while darkening
it for text. Contrast is 5.40:1 on white, 4.69:1 on the card and 4.53:1 on hover.
The dark variant has 6.71:1 on <code style="background-color:#121212;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#121212</code>, 5.49:1 on <code style="background-color:#252525;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#252525</code> and 5.00:1 on
hover <code style="background-color:#2C2C2C;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#2C2C2C</code>. All exceed 4.5:1 for normal text.

The Overview failed-execution row and the surface specimen use this alias.
Successful/scheduled rows remain dimmed. Destructive-action Danger colors,
existing status aliases and sign-based monetary colors are unchanged; this is
not a global recoloring of validation or feedback components. Angular uses the
same foreground values and semantic alias.

### Usage

- Use neutral surfaces for content and maroon for hierarchy, actions, and
  selection. Do not use peach as text on white (1.7:1).
- Reserve feedback colors for their meaning and pair them with text or an icon.
- The dark toolbar uses white text and icons; its focus outline switches to peach,
  because maroon is invisible on dark grey.
- Maroon primary and red danger are both reddish. Distinguish destructive actions
  by label, icon, and confirmation, never by color alone.

## Amounts

Everywhere in the application, including balances, transactions, and totals:

| Value | Token | Light | Dark |
| --- | --- | --- | --- |
| Positive | `--amount-positive` | <code style="background-color:#00732F;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#00732F</code> | <code style="background-color:#5FD38D;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#5FD38D</code> |
| Negative | `--amount-negative` | <code style="background-color:#C62828;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#C62828</code> | <code style="background-color:#FF8A80;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#FF8A80</code> |
| Zero | `--amount-zero` | Primary text | Primary text |

Always keep the sign (`+`/`−`) as well, so the meaning does not depend on color.
The color reflects only the sign of the value, not whether it is a problem: a
negative balance is shown in red whether or not it is allowed.

Calculated contrast: green 6.01:1 on white and 5.23:1 on panels; red 5.62:1 and
4.89:1; dark green 8.17:1 and dark red 6.71:1 on dark panels.

The record-transaction form uses the same meaning for its mode: deposit uses
`--action-deposit` (green) and withdrawal `--action-withdrawal` (red) on the
selected toggle, the amount sign, and the submit button, always together with a
`+`/`−` icon and the label. Labels have 6.0:1 (deposit) and 5.6:1 (withdrawal)
in light mode and 8.3:1 and 6.8:1 in dark mode.

## Calculated Contrast

### Tonal Surfaces

Cards use `--surface-card` (<code style="background-color:#EFEFEF;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#EFEFEF</code> light / <code style="background-color:#252525;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#252525</code> dark), with
`--surface-card-hover` (<code style="background-color:#EBEBEB;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#EBEBEB</code> / <code style="background-color:#2C2C2C;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#2C2C2C</code>). Panels retain `--surface-panel`;
menus/dialogs retain `--surface-raised`. Light navigation uses <code style="background-color:#FAFAFA;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#FAFAFA</code> to
separate it from the white page without a divider. These are decorative surface
differences, not substitutes for control boundaries or keyboard focus.

| Pair | Light | Dark |
| --- | --- | --- |
| Primary / secondary text on card | 13.50 / 6.59:1 | 11.61 / 7.31:1 |
| Primary / secondary text on hovered card | 13.02 / 6.35:1 | 10.58 / 6.66:1 |
| Muted text on card / hovered card | 4.70 / 4.54:1 | 5.65 / 5.15:1 |
| Focus color on card / hovered card | 11.76 / 11.34:1 | 9.01 / 8.21:1 |
| Secondary-button label, default / hover / active | 13.02 / 10.68 / 8.26:1 | 9.57 / 8.23 / 5.74:1 |

Secondary-button fills are <code style="background-color:#EBEBEB;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#EBEBEB</code> / <code style="background-color:#D6D6D6;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#D6D6D6</code> / <code style="background-color:#BDBDBD;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#BDBDBD</code> in light mode and
<code style="background-color:#333333;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#333333</code> / <code style="background-color:#3D3D3D;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#3D3D3D</code> / <code style="background-color:#545454;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#545454</code> in dark mode. Their labels remain primary text.
The [surface specimen](specimens/colors-surfaces.html) and shared prototypes
demonstrate the treatment, mapped into Angular application SCSS.

### Established Pairs

| Pair | Ratio |
| --- | --- |
| White on primary <code style="background-color:#650000;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#650000</code> / hover <code style="background-color:#841A1A;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#841A1A</code> / active <code style="background-color:#4A0000;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#4A0000</code> | 13.5 / 9.8 / 16.3:1 |
| Primary on white / on selected fill <code style="background-color:#F7EBE3;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#F7EBE3</code> | 13.5 / 11.6:1 |
| White on toolbar <code style="background-color:#2E2E2E;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#2E2E2E</code> | 13.6:1 |
| Peach focus on toolbar | 8.0:1 |
| White on danger <code style="background-color:#C62828;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#C62828</code> / hover <code style="background-color:#A61F1F;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#A61F1F</code> | 5.6 / 7.4:1 |
| Text <code style="background-color:#242424;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#242424</code> / secondary <code style="background-color:#545454;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#545454</code> / muted <code style="background-color:#6A6A6A;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#6A6A6A</code> on white | 15.5 / 7.6 / 5.4:1 |
| Muted text on panel <code style="background-color:#EFEFEF;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#EFEFEF</code> | 4.70:1 |
| Control border <code style="background-color:#6E6E6E;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#6E6E6E</code> / strong border <code style="background-color:#8A8A8A;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#8A8A8A</code> on white | 5.1 / 3.5:1 |

## Dark Theme

The dark theme uses neutral charcoal surfaces and peach for actions, links,
selection, and focus. Primary buttons use peach with <code style="background-color:#242424;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#242424</code> labels.

| Pair | Ratio |
| --- | --- |
| Label on peach default / hover <code style="background-color:#EDCFBC;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#EDCFBC</code> / pressed <code style="background-color:#D4A88C;color:#000000;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#D4A88C</code> | 9.1 / 10.5 / 7.2:1 |
| Peach on raised <code style="background-color:#262626;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#262626</code> / selected <code style="background-color:#3B2A22;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#3B2A22</code> / app <code style="background-color:#121212;color:#ffffff;padding:0 0.8em;border:1px solid #888;border-radius:3px;white-space:nowrap">#121212</code> | 8.9 / 8.0 / 11.0:1 |
| Primary / secondary / muted text on raised | 11.5 / 7.2 / 5.6:1 |

Dark feedback tints and foregrounds are re-derived in [colors.css](styles/colors.css).

## Theme Preference

By default, the application follows the device theme. Signed-in users can choose
light or dark mode and their preference is saved.
