# Step 2A: Authentication and Authorization

Status: implemented and locally verified, including operator bootstrap/recovery,
sessions, password flows and Manager user administration. Follow
[ADR-0008](../../docs/ADR/ADR-0008-local-authentication.md); release/host acceptance
remains in the [finish-line plan](README.md).

## Implemented Scope

- ASP.NET Core Identity, immutable user IDs, normalized unique usernames, display names, active/disabled state and explicit Manager/Member roles.
- One-time host-controlled Manager bootstrap without default passwords or an unauthenticated network setup screen.
- Login/logout/current-user/password-change flows, temporary credentials with forced change, and Manager-controlled user creation/reset/disablement/role changes.
- Host-only audited recovery, including lockout reset and forced password change; no remote authentication bypass.
- Last-active-Manager protection, including concurrent demotions/disablement. No user deletion.
- Members read shared accounts and change personal preferences/passwords; Managers perform business/user-management writes.
- Accessible bilingual login/profile/admin UI with real browser/API regression coverage.

## Password Length — Backend/Data Proposal R1

**Approved 2026-11-28:** R1 backend/data scope, including the 32-character
maximum and no compatibility requirement for existing longer passwords. UI
interaction changes remain subject to the design workflow. Passkeys are a
separate future option, not part of this proposal.

- **Policy:** Accept new passwords of 12–32 UTF-16 code units; keep the existing
  uppercase, lowercase and digit requirements. Reject longer input explicitly;
  never silently truncate a password. Apply the same 32-unit ceiling to sign-in
  and current-password verification. This intentionally departs from
  [NIST's recommendation](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/#passwordver)
  to permit at least 64 characters; it is a product choice, not a claim that a
  shorter maximum improves security. UTF-16 counting preserves current .NET and
  browser length semantics, so some Unicode characters use two units.
- **Existing backend responsibilities:**
  [`PocketMonkey.Host.Services.UserAdministration`](../../backend/PocketMonkey.Host/Services/UserAdministration.cs)
  validates new bootstrap, recovery and temporary passwords;
  [`PocketMonkey.Host.Endpoints.AuthenticationEndpoints`](../../backend/PocketMonkey.Host/Endpoints/AuthenticationEndpoints.cs)
  validates login, current and new passwords;
  [`PocketMonkey.Host.Operations.OperatorCommands`](../../backend/PocketMonkey.Host/Operations/OperatorCommands.cs)
  prompts without echoing, rejects overlong input and explains failures.
  Keep the existing service and Identity responsibilities; no new service or
  password implementation is proposed.
- **API:** Keep `POST /api/auth/login` and `POST /api/auth/password` and their
  [`LoginRequest`](../../backend/PocketMonkey.Host/Contracts/Authentication/LoginRequest.cs)
  and [`ChangePasswordRequest`](../../backend/PocketMonkey.Host/Contracts/Authentication/ChangePasswordRequest.cs)
  shapes. Login retains generic unauthorized responses; invalid password changes
  retain the existing `invalid_password` response. Manager and Member access,
  session revocation and host-only recovery remain unchanged.
- **Data and upgrades:** Identity stores password hashes, not plaintext lengths;
  no entity, schema, index, migration, job or financial-data change is needed.
  Previously established passwords over 32 units will no longer authenticate;
  no compatibility path or automatic credential rewrite is proposed. An
  operator can recover a Manager using a compliant password if needed.
- **Callers and documentation:** Align operator guidance and the login and
  profile password flows with the policy, including German and English feedback.
  Preserve full input until validation so overlong passwords are not silently
  changed. Follow the UI design workflow for any affected interaction before
  implementing it. The existing
  [`TemporaryPassword`](../../backend/PocketMonkey.Host/Services/TemporaryPassword.cs)
  generator produces 19-character passwords; update overlong test/scenario
  credentials in [`fixtures.ts`](../../tests/e2e/fixtures.ts) and
  [`scenarios.mjs`](../../tests/e2e/scenarios.mjs).
- **Architecture:** [ADR-0002](../../docs/ADR/ADR-0002-application-boundaries.md),
  [ADR-0003](../../docs/ADR/ADR-0003-shared-instance-access.md),
  [ADR-0005](../../docs/ADR/ADR-0005-e2e-first-verification.md) and
  [ADR-0008](../../docs/ADR/ADR-0008-local-authentication.md) apply; none
  currently specifies a conflicting maximum. The enduring password-length
  decision and rationale are recorded in ADR-0008.
- **Verification:** Exercise 11, 12, 32 and 33-unit boundaries for bootstrap,
  recovery and password changes; verify successful sign-in with 32 and rejection
  at 33, with unchanged error codes and no password disclosure. Cover Manager
  and Member password changes, temporary-password creation/reset, no truncation,
  and a representative supplementary Unicode character. Run focused real-image
  browser/API checks, backend build, web type/catalog checks and documentation
  checks; report any unavailable Docker or interactive-terminal checks.

Local verification on 2026-11-28: backend and Angular builds, bilingual catalog
and E2E type checks, and documentation checks passed. Isolated real-CLI checks
covered ASCII 11/12/32/33 boundaries; real SSR/backend browser checks covered
32-unit sign-in, overlength feedback, Manager and Member password flows, and
32-unit Unicode API change/sign-in. Interactive-terminal checks remain open. On
Windows, redirected UTF-8 input containing a supplementary character was
interpreted using the console encoding and rejected at the boundary; redirected
Unicode handling requires separate investigation.

Forced-change confirmation and language switching were approved in the Login
prototype and implemented on 2026-11-28. Angular build, catalog validation and
E2E type checks passed. Thirteen focused real-image executions passed: desktop
and mobile confirmation, error recovery, About form retention and sign-in;
Manager and Member profile changes; bootstrap/recovery and password-boundary
API checks; Manager language switching; and anonymous German/English SSR.
The forced-change flow switches language in place, retains all password fields
and translates visible errors. It does not change the saved user preference;
after a full reload the saved preference again takes precedence.

## Session and Recovery Policy

- Eight-hour absolute non-persistent cookie sessions; no sliding expiry or remember-me.
- Per-request account/security-stamp checks revoke sessions after password reset, role change or disablement.
- Valid sessions survive container restart through persistent private Data Protection keys.
- Five failed passwords cause fifteen-minute lockout; login also has an instance-wide twenty-attempt-per-minute limit. Untrusted client IP headers are not throttle identity.
- No email, SMTP or external identity dependency. MFA/OIDC are deferred, not unfinished first-release tasks.

Commands are in the [operator guide](../../docs/development.md#first-manager-and-recovery).

## BFF and SSR Security Contract

- Backend authorization is authoritative; reject anonymous/Member writes independently of UI controls.
- Forward session/antiforgery cookies and tokens correctly, including authenticated SSR and login/logout. Never trust user/role headers supplied by a client.
- Use Secure/HttpOnly cookies and configured SameSite/path/proxy behavior; require production HTTPS, including LAN/VPN use.
- Never expose credentials/tokens in local storage or hydration data. Private SSR/API responses cannot use shared caches or leak across concurrent requests.
- Keep keys and recovery access private; host-operator authority is separate from the in-app Manager role.

## Acceptance Gate

- [x] Bootstrap is one-time; real login/logout, expiry, temporary/permanent password changes and non-email recovery work.
- [x] Manager/Member API denials, CSRF, forged identity and concurrent last-Manager protection are covered.
- [x] Revocation, lockout, restart sessions and concurrent SSR/private-cache isolation are covered.
- [x] Accessible profile/password flows and preference persistence are implemented for both roles.
- [x] No email/tenancy/federation requirement or user-deletion workflow is introduced.
- [ ] Current hosted release and real-host configuration pass the [release gate](04-operations-cutover.md#release-gate).

Local checks are summarized in [testing](testing.md). Historical browser timing
regressions and obsolete dependency advisories are not current implementation work;
triage current alerts and actual failing runs instead.