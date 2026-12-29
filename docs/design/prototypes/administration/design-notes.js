PrototypeReview.designNotes`
## #administration-tabs Administration access
[role: manager]
Show Profile and Users.

[role: member]
Hide the tab bar; only Profile is available, including for a direct Users hash.

## #profile-identity Personal identity
The user-menu Profile link opens this page. Place Change password alongside identity, above the two preference panels.

[role: manager]
Change display name and role through Users, not this profile.

[device: phone]
Allow the avatar and identity to stack.

## #profile-language Language preference
Apply immediately and persist per user.

[device: phone]
Place the full-width control below its label.

## #profile-appearance Appearance preference
Offer Light, Dark and System. Follow device changes in System mode. Apply immediately and persist per user.

[device: phone]
Place the full-width control below its label.

## #change-password Change password
Open current, new and confirmation fields. Success ends all sessions; errors retain input.

[device: phone]
Full-screen dialog.

## #users-table User rows
Show status badges below the display name. Keep the username and role in separate columns. No delete action.

[device: phone]
Place a compact badge beside the display name when it fits. Otherwise move it below the username · role line. Separate rows with subtle dividers.

## #user-actions-mara User actions
Open Edit and Reset password in the row popover at all widths. Editing changes display name, role and Active status; the last active Manager cannot be disabled or demoted. Reset requires confirmation and shows a one-time temporary password.
Keep visible menu labels short. Identify the user in accessible action names and show the display name and username in both dialogs. Usernames cannot be changed after creation.

## #user-row-noah Inactive user
Use a neutral Inactive badge without changing the technical disabled status.

## #user-row-lena Password change required
On phones, label the badge “Temporary password”. Keep the required password change explicit for screen readers.

## #create-user Create user
Open username, display name and role fields, followed by a one-time temporary password.

[device: phone]
Use the full available width.
`;
