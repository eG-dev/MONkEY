# ADR-0008 Local Authentication

_Creation date_: 2026-10-07
_Updated_: 2026-12-25

## Context

POCKET MONkEY needs self-contained username/password authentication for a small
shared instance, without email or an external identity provider. Browser and SSR
requests must receive the same backend-enforced permissions and session revocation.
The chosen password limit favors a practical length; the owner is concerned that
very long passwords can encourage unsafe recording. This is a product judgment,
not evidence that limiting password length improves security.
Browser-based first-Manager setup simplifies onboarding, but any visitor who
reaches an uninitialized instance can claim it. Operators must restrict access
until setup is complete.

## Decision

- Use ASP.NET Core Identity with EF Core SQLite, immutable user IDs, unique normalized usernames that cannot be changed after creation, and Manager/Member roles. Do not expose public registration.
- Use backend-issued HttpOnly authentication cookies, Secure in production, with SameSite=Lax and eight-hour absolute expiry. Do not use persistent remember-me sessions or browser-stored bearer tokens.
- Handle cookies directly in the same-origin ASP.NET Core host. Validate the authenticated identity for each circuit operation and close expired connections. Keep credentials out of hydration data and private responses out of shared caches.
- Validate antiforgery tokens on unsafe requests, including login and logout. SameSite alone is not CSRF protection.
- Revalidate account status and security stamps on every authenticated request. Password resets, disablement, and role changes revoke existing sessions on the next request. Persist Data Protection keys so valid sessions survive container restart.
- Permit first-Manager creation through the web or a host-operated command only while no users exist, with an atomic backend check and creation. Protect web setup with antiforgery validation and rate limiting. Do not seed default passwords or offer general public registration.
- Recover existing Managers only through host-operated commands; expose no network recovery bypass. Use operational failure logging for bootstrap and recovery without credentials or private payloads.
- Require temporary passwords to be changed before ordinary application access. Protect the last active manager with transactional checks.
- Limit passwords to 12–32 UTF-16 code units, with uppercase and lowercase letters and a digit; verify the entire password without silent truncation. This product limit is a usability choice, not a stronger-authentication mechanism.
- Apply login throttling, temporary lockout, and generic authentication errors. Start with passwords only; defer MFA, passkeys and OIDC for separate evaluation.

This specializes [shared-instance access](ADR-0003-shared-instance-access.md) and
preserves the [application boundaries](ADR-0002-application-boundaries.md).

## Change History

- 2026-12-25: Consolidate rendering and HTTP handling in the ASP.NET Core host to simplify deployment and dependency maintenance.

- 2026-12-20: Clarified that usernames remain immutable, matching the existing user-management behavior.
- 2026-12-09: Removed persisted audit-event requirements for bootstrap and recovery; operational failure logging remains and must exclude credentials and private payloads.
- 2026-11-28: Permit one-time first-visitor web bootstrap to simplify onboarding; operators must restrict access to uninitialized instances.
- 2026-11-28: Set a 32-unit password maximum as a practical product choice; stronger authentication options remain separate.