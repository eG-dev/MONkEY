# Design Approvals

The single place to look up the review state of every view. Each row covers a
view's wireframes and its click prototype. Git history keeps every earlier version:
the commit that changes a row to an approved state identifies what was approved.

## States

States are ordered; a view moves forward through them and back when it changes.

1. `wireframe draft`: a wireframe is being created or changed.
2. `wireframe approved`: the user explicitly approved the current wireframes.
3. `prototype draft`: the prototype is being created or changed, based on a
   current, approved wireframe. Views without one start at `wireframe draft`;
   the integrated entry and design system are shared artifacts, not new views.
4. `prototype approved`: the user explicitly approved the current prototype; the
   view may be handed off for implementation.
5. `implemented`: the approved design is built in the application and verified.

Changing a wireframe returns the view to `wireframe draft`; changing only the
prototype returns it to `prototype draft` only if its approved wireframe remains
accurate. Update every affected aspect described by the drawing or notes, even for
small changes. After a wireframe approval that needs no
prototype change, the view returns directly to `prototype approved`. Feedback,
corrections, "proceed" or passing checks are not approval (see
[ADR-0013](../ADR/ADR-0013-wireframes-and-click-prototypes.md#changes-and-approval)).
Approval does not settle business policy, legal wording or unperformed checks.

*Since* is the date the view entered its current state. *Last approved* is the most
recent explicit approval of any of its artifacts and stays visible while the view
is back in draft. Use *Note* for pending review, a known wireframe/prototype
mismatch or open items.
Existing rows and exceptions remain historical facts, not permission to omit
wireframes. Create missing wireframes and reconcile affected mismatches when the
view is next worked on, before prototype work. This policy change does not by
itself alter artifact states, dates or approvals.

## Views

The shared review panel was revised on 2026-11-29 with an icon-free movable title
and descriptive scenarios explaining their affected areas and required actions.
It is prototype-only tooling, not part of the product views represented by their
wireframes. The user approved all current prototypes on 2026-11-29, including the
Alpine-native page bodies and the neutral `Proto` runtime. The user approved the revised Overview, Accounts, Account details and
Administration wireframes and prototypes on 2026-11-29. The Overview, Accounts,
Account details and Administration designs are implemented in Angular and verified
against the production image.

| View | Wireframes | Prototype | State | Since | Last approved | Note |
| --- | --- | --- | --- | --- | --- | --- |
| Application shell | [shell](wireframes/application-shell/application-shell-wireframe.drawio) | [shell](prototypes/application-shell/index.html) | implemented | 2026-11-30 | 2026-11-29 | Alpine-native page body; verified against the production image by the full E2E suite. |
| Accounts overview | [overview](wireframes/accounts-overview/accounts-overview-wireframe.drawio) | [overview](prototypes/accounts-overview/index.html) | implemented | 2026-11-30 | 2026-11-30 | Wireframe and prototype approved; verified against the production image by the full E2E suite. Cards show only the identity, balance and credit information, without assigned Members; uninitialized cards show only the Not initialized badge; special-state badges sit in the upper-right corner. Verified against the production image by the full E2E suite. |
| Accounts | [accounts](wireframes/accounts/accounts-wireframe.drawio) | [accounts](prototypes/accounts/index.html) | implemented | 2026-11-30 | 2026-11-30 | Wireframe and prototype approved; uninitialized rows show the initialize-first hint, and the Members column and filter are hidden while no Members exist. Rows use the shared multi-line table cells: avatar, name with special-state badges, and a dimmed line with balance and "Receives +X EUR monthly"; Members in their own column; filter beside Create account. Verified against the production image by the full E2E suite. |
| Account details | [details](wireframes/account-details/account-details-wireframe.drawio) | [details](prototypes/account-details/index.html) | implemented | 2026-11-30 | 2026-11-30 | Wireframe and prototype approved; the Members panel is hidden while no Members exist (an error still shows it). Members panel is Manager-only; pane actions align upper-right and row actions stay beside their targets. Verified against the production image by the full E2E suite. |
| Administration | [profile](wireframes/administration/administration-profile-wireframe.drawio), [users](wireframes/administration/administration-users-wireframe.drawio) | [administration](prototypes/administration/index.html) | implemented | 2026-11-30 | 2026-11-29 | Profile role badge beside the display name; Users rows use the multi-line cells with neutral Inactive/Inaktiv and warning Must change password badges, without changing the technical status. Verified against the production image by the full E2E suite. |
| Login | [login](wireframes/login/login-wireframe.drawio), [first-Manager setup](wireframes/login/login-setup-wireframe.drawio) | [login](prototypes/login/index.html) | implemented | 2026-11-29 | 2026-11-29 | Prototype revision changed review tooling only; first-Manager setup remains implemented and verified against the production image. Detailed password-length validation remains in the prototype. |
| About | [overview](wireframes/about/about-wireframe.drawio), [project license](wireframes/about/about-license-wireframe.drawio), [notices](wireframes/about/about-notices-wireframe.drawio), [legal](wireframes/about/about-legal-wireframe.drawio) | [about](prototypes/about/index.html) | implemented | 2026-11-30 | 2026-11-29 | Alpine-native About dialog; legal wording and notice coverage are reviewed separately. Confirm the 2026-10-30 assignment privacy presentation. |
| Integrated entry | — | [index](prototypes/index.html) | implemented | 2026-11-30 | 2026-11-29 | Each framed page shows its own tabbed, movable review panel; the chrome-less entry shows none. |
| Design system | — | [guide](design-system/README.md), [specimens](design-system/specimens/index.html) | implemented | 2026-10-24 | 2026-10-24 | Tokens, guides and specimens; mapped into Angular SCSS. Accessibility is a target, not certified; see the guide's open checks. |

Update a row in the same commit as the artifact change or approval it records.
Add a row when a new view gets its first wireframe or prototype.
