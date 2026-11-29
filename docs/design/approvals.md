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
Alpine-native page bodies and the neutral `Proto` runtime. The uninitialized
account visibility and failed credit-run alert are implemented in Angular and
await real-image verification.

| View | Wireframes | Prototype | State | Since | Last approved | Note |
| --- | --- | --- | --- | --- | --- | --- |
| Application shell | [shell](wireframes/application-shell/application-shell-wireframe.drawio) | [shell](prototypes/application-shell/index.html) | prototype approved | 2026-11-29 | 2026-11-29 | Alpine-native page body; the shell design is unchanged and its Angular implementation was not re-verified in this approval. |
| Accounts overview | [overview](wireframes/accounts-overview/accounts-overview-wireframe.drawio) | [overview](prototypes/accounts-overview/index.html) | wireframe draft | 2026-11-29 | 2026-11-29 | Wireframe changed to list assigned Members and show a Not initialized badge on cards; awaiting review. The prototype and Angular do not yet show them. Earlier note: the wireframe does not describe the create-first empty-state interaction. |
| Accounts | [accounts](wireframes/accounts/accounts-wireframe.drawio) | [accounts](prototypes/accounts/index.html) | wireframe draft | 2026-11-29 | 2026-11-29 | Wireframe changed to a two-line row (name with special-state badges; assigned Members) and a Member filter; awaiting review. The prototype and Angular keep separate columns. |
| Account details | [details](wireframes/account-details/account-details-wireframe.drawio) | [details](prototypes/account-details/index.html) | wireframe draft | 2026-11-29 | 2026-11-29 | Wireframe adds a Members panel with Manager assign/remove; awaiting review. The Angular uninitialized-state and error-alert changes await real-image E2E verification. |
| Administration | [profile](wireframes/administration/administration-profile-wireframe.drawio), [users](wireframes/administration/administration-users-wireframe.drawio) | [administration](prototypes/administration/index.html) | wireframe draft | 2026-11-29 | 2026-11-29 | Account assignments tab and wireframe removed; assignment moves to Account details. Users wireframe changed to a two-line row (name with special-state badges; role and username) and an actions menu; Profile wireframe redesigned as a header with settings rows. Awaiting wireframe review; the prototype and Angular still show the old layout. Prototype note: password validation remains implemented; the profile wireframe omits detailed length validation. |
| Login | [login](wireframes/login/login-wireframe.drawio), [first-Manager setup](wireframes/login/login-setup-wireframe.drawio) | [login](prototypes/login/index.html) | implemented | 2026-11-29 | 2026-11-29 | Prototype revision changed review tooling only; first-Manager setup remains implemented and verified against the production image. Detailed password-length validation remains in the prototype. |
| About | [overview](wireframes/about/about-wireframe.drawio), [project license](wireframes/about/about-license-wireframe.drawio), [notices](wireframes/about/about-notices-wireframe.drawio), [legal](wireframes/about/about-legal-wireframe.drawio) | [about](prototypes/about/index.html) | prototype approved | 2026-11-29 | 2026-11-29 | Alpine-native About dialog; legal wording and notice coverage are reviewed separately. Confirm the 2026-10-30 assignment privacy presentation. Angular implementation not re-verified in this approval. |
| Integrated entry | — | [index](prototypes/index.html) | prototype approved | 2026-11-29 | 2026-11-29 | Each framed page shows its own tabbed, movable review panel; the chrome-less entry shows none. |
| Design system | — | [guide](design-system/README.md), [specimens](design-system/specimens/index.html) | implemented | 2026-10-24 | 2026-10-24 | Tokens, guides and specimens; mapped into Angular SCSS. Accessibility is a target, not certified; see the guide's open checks. |

Update a row in the same commit as the artifact change or approval it records.
Add a row when a new view gets its first wireframe or prototype.
