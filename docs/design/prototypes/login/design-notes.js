PrototypeReview.designNotes`
## #login-card Authentication
No application shell before sign-in. Support password managers through username/current-password autocomplete.

[state: password change required]
Replace sign-in with current, new and confirmation fields. Switching language retains entered values and translates errors.

[device: phone]
Full-width form.

## #login-language Language
[state: signed out]
Choose language before signing in.

[state: signed in]
Apply the saved user preference.

## #login-recovery Password recovery
No email recovery; Managers reset passwords in Administration.

## #login-notice Status messages
Show sign-in errors and session-expiry information only when applicable.

## #login-setup First-Manager setup
[state: uninitialized]
Show setup instead of sign-in; after creation show sign-in.

[state: initialized]
Setup is unavailable; show sign-in.

[state: setup status unavailable]
Explain the problem and offer retry.

[device: phone]
Full-width form.

## #login-footer Version and About
Keep the footer in every login state. About opens before sign-in.
`;
