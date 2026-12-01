PrototypeReview.designNotes`
## #navigation-toggle Navigation mode
[viewport: below 1440px]
Use a temporary drawer, initially closed; selection, backdrop and Escape dismiss it.

[device: phone]
Keep the same navigation order.

## #workspace Main content
Center the content within its 1440px cap. Each view owns its interior layout.

## #main-navigation Navigation
Overview, Accounts and Administration lead to their real views. About is anchored at the bottom and opens the shared modal; source and legal information live there.

## #accounts-navigation Manager navigation
[role: manager]
Show Accounts.

[role: member]
Hide Accounts; only assigned active accounts are readable through Overview.

## #user-toggle User menu
Show name and role, Profile in Administration, a light/dark switch and Sign out. Menu keyboard navigation and Escape return focus appropriately.
`;
