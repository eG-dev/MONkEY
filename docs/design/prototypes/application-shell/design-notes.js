PrototypeReview.designNotes`
## #navigation-toggle Navigation mode
[viewport: below 1440px]
Use a temporary drawer, initially closed; selection, backdrop and Escape dismiss it.

[device: phone]
Keep the same navigation order.

## #workspace Main content
Center the content within its 1440px cap. Each view owns its interior layout.

## #main-navigation Navigation
Overview and Accounts lead to their real views. Administration and About form a bottom group, separated from the main links and application identity by subtle dividers. About opens the shared modal; the application name links to the repository. Notices and legal information open in separate tabs from About.

## #accounts-navigation Manager navigation
[role: manager]
Show Accounts.

[role: member]
Hide Accounts; only assigned active accounts are readable through Overview.

## #user-toggle User menu
Show name and role, Profile in Administration, a light/dark switch and Sign out. Menu keyboard navigation and Escape return focus appropriately.
`;
