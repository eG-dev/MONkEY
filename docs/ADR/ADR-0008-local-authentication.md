# ADR-0008 Local Authentication

_Creation date_: 2026-10-07
_Updated_: 2026-11-28

## Context

POCKET MONkEY needs self-contained username/password authentication for a small
shared instance, without email or an external identity provider. Browser and SSR
requests must receive the same backend-enforced permissions and session revocation.
The chosen password limit favors a practical length; the owner is concerned that
very long passwords can encourage unsafe recording. This is a product judgment,
not evidence that limiting password length improves security.

## Decision

- Use ASP.NET Core Identity with EF Core SQLite, immutable user IDs, unique normalized usernames, and Manager/Member roles. Do not expose public registration.
- Use backend-issued HttpOnly authentication cookies, Secure in production, with SameSite=Lax and eight-hour absolute expiry. Do not use persistent remember-me sessions or browser-stored bearer tokens.
- Forward cookies through the same-origin Web-BFF, including SSR requests and authentication responses. Keep credentials out of hydration data and private responses out of shared caches.
- Validate antiforgery tokens on unsafe requests, including login and logout. SameSite alone is not CSRF protection.
- Revalidate account status and security stamps on every authenticated request. Password resets, disablement, and role changes revoke existing sessions on the next request. Persist Data Protection keys so valid sessions survive container restart.
- Bootstrap and recover managers only through host-operated commands; never seed default passwords or expose network setup/recovery bypasses. Audit these operations without credentials.
- Require temporary passwords to be changed before ordinary application access. Protect the last active manager with transactional checks.
- Limit passwords to 12–32 UTF-16 code units, with uppercase and lowercase letters and a digit; verify the entire password without silent truncation. This product limit is a usability choice, not a stronger-authentication mechanism.
- Apply login throttling, temporary lockout, and generic authentication errors. Start with passwords only; defer MFA, passkeys and OIDC for separate evaluation.

This specializes [shared-instance access](ADR-0003-shared-instance-access.md) and
preserves the [application boundaries](ADR-0002-application-boundaries.md).

## Change History

- 2026-11-28: Set a 32-unit password maximum as a practical product choice; stronger authentication options remain separate.