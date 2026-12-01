PrototypeReview.designNotes`
## #administration-tabs Administration access
[role: manager]
Show Profile and Users.

[role: member]
Hide the tab bar; only Profile is available, including for a direct Users hash.

## #profile-identity Personal identity
The user-menu Profile link opens this page.

[role: manager]
Change display name and role through Users, not this profile.

[device: phone]
Allow the avatar and identity to stack.

## #profile-language Language preference
Apply immediately and persist per user.

[device: phone]
Place the full-width control below its label.

## #profile-appearance Appearance preference
Apply immediately and persist per user.

[device: phone]
Place the full-width control below its label.

## #change-password Change password
Open current, new and confirmation fields. Success ends all sessions; errors retain input.

[device: phone]
Full-screen dialog.

## #users-table User rows
Display name first; role and username second. Only special states have badges: Inactive and Must change password; active users have none. No delete action.

[device: phone]
Badges wrap below the display name.

## #user-actions-mara User actions
Edit and Reset password. Editing changes display name, role and Active status; the last active Manager cannot be disabled or demoted. Reset requires confirmation and shows a one-time temporary password.
Open question: the former Profile drawing described username changes through Users, but the existing prototype treats usernames as immutable. Preserve that behavior pending clarification.

## #user-row-noah Inactive user
Use a neutral Inactive badge without changing the technical disabled status.

## #user-row-lena Password change required
Use a warning Must change password badge, not an Active badge.

## #create-user Create user
Open username, display name and role fields, followed by a one-time temporary password.
`;
