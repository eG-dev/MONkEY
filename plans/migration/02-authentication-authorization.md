# Step 2A: Authentication and Authorization

Status: implemented and locally verified, including web and operator bootstrap/recovery,
sessions, password flows and Manager user administration. Follow
[ADR-0008](../../docs/ADR/ADR-0008-local-authentication.md); release/host acceptance
remains in the [finish-line plan](README.md).

## Implemented Scope

- ASP.NET Core Identity, immutable user IDs, normalized unique usernames, display names, active/disabled state and explicit Manager/Member roles.
- One-time first-Manager setup through the web or host command, without default passwords or general registration.
- Login/logout/current-user/password-change flows, temporary credentials with forced change, and Manager-controlled user creation/reset/disablement/role changes.
- Host-only audited recovery, including lockout reset and forced password change; no remote authentication bypass.
- Last-active-Manager protection, including concurrent demotions/disablement. No user deletion.
- Members read shared accounts and change personal preferences/passwords; Managers perform business/user-management writes.
- Accessible bilingual login/profile/admin UI with real browser/API regression coverage.

## First Manager via Web — Backend/Data Proposal R2

**Approved 2026-11-28:** R2 backend/data scope and the corresponding ADR-0008
change. The Login wireframes and prototype were separately approved before
implementation. The owner prefers first-visitor setup over a setup code for simpler
onboarding. Any visitor who can reach an uninitialized instance
could create its first Manager. The operator must restrict network access until
setup is complete; HTTPS protects transport but does not choose the first
visitor. This is not general registration and does not change host-only
Manager recovery.

### Proposed flow

1. With no users present, the Login view offers first-Manager setup at the
   configured HTTPS address, without an operator command or setup code.
2. The visitor enters username, display name, password and password
   confirmation. Confirmation is client-side; the backend receives only the
   chosen password.
3. If input is valid and no user exists, the backend atomically creates a ready
   Manager. The browser then presents sign-in; setup does not issue a session.
   Existing `bootstrap-manager` remains an alternative host-only path.
4. Once any user exists, setup is unavailable, including after restarts.
   Restoring an older empty database restores the uninitialized state, so
   operators must restrict access again when doing so.

### Types and responsibilities

- Existing [`PocketMonkey.Host.Services.UserAdministration`](../../app/backend/PocketMonkey.Host/Services/UserAdministration.cs)
  owns the transactional no-users check, Identity user/role creation and audit.
  Reuse its bootstrap path for web and host callers; adapt only what is needed
  for distinct audit attribution and validation feedback.
- Proposed `PocketMonkey.Host.Endpoints.FirstManagerSetupEndpoints` and
  `PocketMonkey.Host.Contracts.Authentication.FirstManagerSetupRequest` /
  `FirstManagerSetupStatus` in corresponding `Endpoints` and
  `Contracts/Authentication` files expose the narrow setup contract. Existing
  [`app/web/src/server.ts`](../../app/web/src/server.ts) forwards only those explicit
  routes; Angular owns rendering, not authorization. Existing
  [`PocketMonkey.Host.Operations.OperatorCommands`](../../app/backend/PocketMonkey.Host/Operations/OperatorCommands.cs)
  retains host bootstrap and recovery.
- Actual Login setup layout follows the separate wireframe/prototype review
  gate; this proposal does not approve UI artifacts.

### Data and persistence

- Reuse [`PocketMonkey.Storage.Entities.ApplicationUser`](../../app/backend/PocketMonkey.Storage/Entities/ApplicationUser.cs),
  Identity role membership and audit records through
  [`PocketMonkey.Storage.PocketMonkeyDbContext`](../../app/backend/PocketMonkey.Storage/PocketMonkeyDbContext.cs).
  No new entity, field, relationship, index, migration or storage is proposed.
  Existing populated databases and credentials are unchanged.
- Web setup and host bootstrap must serialize their no-users check and user,
  role and audit writes within one SQLite write transaction. On invalid input
  or any failed write, roll back everything. Concurrent web submissions or a
  web/host race must create at most one Manager and one bootstrap audit event;
  contention and storage failures are explicit and retryable. The status
  response is informative only; the transaction rechecks before writing.
- No jobs, financial history or money arithmetic change. Restore and rollback
  limitations remain those of the existing database and backup procedure.

### Proposed API and authorization

- `GET /api/setup`: anonymous, no-store response
  `{ "setupAvailable": true | false }`, true only when no users exist. It
  returns no user details. The backend evaluates this per request.
- `POST /api/setup/manager`: anonymous request
  `{ "username": string, "displayName": string, "password": string }`;
  requires the existing antiforgery token and a rate limit. Success is `201`
  with no credentials or session in the body. Once initialized, return `409`
  with `setup_unavailable`; invalid input returns stable validation codes;
  throttling returns `429`. Contention/storage failures are explicit, not
  success-shaped responses.
- The approved rate-limit settings and validation codes are detailed below.
  Normal Manager/Member APIs and permissions remain unchanged; the backend
  enforces the setup restriction independently of UI state.

### Architecture, alternatives and verification

[ADR-0008](../../docs/ADR/ADR-0008-local-authentication.md) records the
approved change permitting one-time first-visitor web setup while retaining
host-only recovery.
[ADR-0002](../../docs/ADR/ADR-0002-application-boundaries.md),
[ADR-0003](../../docs/ADR/ADR-0003-shared-instance-access.md),
[ADR-0005](../../docs/ADR/ADR-0005-e2e-first-verification.md),
[ADR-0007](../../docs/ADR/ADR-0007-application-foundation.md),
[ADR-0013](../../docs/ADR/ADR-0013-wireframes-and-click-prototypes.md) and
[ADR-0017](../../docs/ADR/ADR-0017-backend-project-boundaries.md) also apply.

Alternatives considered: current terminal-only bootstrap; an operator-issued
short-lived setup code; and an automatically generated code retrieved from
container logs. These avoid an unguarded first claim but require additional
operator steps or access to sensitive logs. R1 proposed the operator-issued
code; R2 follows the owner's stated preference for first-visitor setup.

Real-image E2E and real-SQLite checks must cover fresh and populated instances,
both bootstrap paths, CSRF, invalid input and rollback, repeated requests,
parallel web submissions, and a web/host race. Verify at most one Manager and
one audit event, explicit retryable contention, and no partial state. Verify
setup remains unavailable after restart and upgrade of a populated database.
Include German/English, desktop/mobile, SSR/hydration, keyboard flow and
password non-disclosure. Operator documentation must warn about the first-claim
risk and restricting access before exposing a fresh or restored empty instance.

### R2 implementation details

**Approved 2026-11-28:** the rate limit, validation codes and contention
response below, within the approved R2 scope.

- Give setup its own instance-wide fixed-window limiter: 20 POST attempts per
  minute, no queue, with `429` on rejection. This matches the existing login
  limit without sharing its request budget. It does not prevent a first claim.
- Return `400` with `{ "code": "invalid_username" }`,
  `{ "code": "invalid_display_name" }` or `{ "code": "invalid_password" }`
  for invalid input, using the existing username, name and Identity password
  rules. If several fields are invalid, report one in that order. The browser
  also validates confirmation locally. Do not expose Identity descriptions or
  turn storage failures into validation errors.
- Return `503` with `{ "code": "setup_retry" }` for database contention that
  prevents confirming the outcome; other unexpected failures remain explicit
  server errors. A retry rechecks initialization.

### Implementation verification

The production image passed focused setup, security and shell checks, including
browser creation and sign-in on desktop and phone, input retention, setup
conflict, CSRF, validation, throttling, restart and real SQLite contention.
The real-SQLite runtime probe verified rollback of user, role and audit writes;
both the probe and production-image test exercised a web/host bootstrap race.
The populated schema-upgrade probe verified that existing users keep setup
closed. German dark-mode SSR/hydration, keyboard focus and layout passed on
desktop and phone, and screenshots were inspected.

The full production-image suite passed 117 of 118 cases: the offline runtime
case still expected sign-in on an empty instance. Its assertion was updated for
first-Manager setup and the corrected case passed in a focused rerun; the full
suite was not rerun after that correction. Solution and Angular builds, E2E
type checking, catalogs and setup OpenAPI checks also passed.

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
  [`PocketMonkey.Host.Services.UserAdministration`](../../app/backend/PocketMonkey.Host/Services/UserAdministration.cs)
  validates new bootstrap, recovery and temporary passwords;
  [`PocketMonkey.Host.Endpoints.AuthenticationEndpoints`](../../app/backend/PocketMonkey.Host/Endpoints/AuthenticationEndpoints.cs)
  validates login, current and new passwords;
  [`PocketMonkey.Host.Operations.OperatorCommands`](../../app/backend/PocketMonkey.Host/Operations/OperatorCommands.cs)
  prompts without echoing, rejects overlong input and explains failures.
  Keep the existing service and Identity responsibilities; no new service or
  password implementation is proposed.
- **API:** Keep `POST /api/auth/login` and `POST /api/auth/password` and their
  [`LoginRequest`](../../app/backend/PocketMonkey.Host/Contracts/Authentication/LoginRequest.cs)
  and [`ChangePasswordRequest`](../../app/backend/PocketMonkey.Host/Contracts/Authentication/ChangePasswordRequest.cs)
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
  [`TemporaryPassword`](../../app/backend/PocketMonkey.Host/Services/TemporaryPassword.cs)
  generator produces 19-character passwords; update overlong test/scenario
  credentials in [`fixtures.ts`](../../tests/e2e/fixtures.ts) and
  [`financial-scenarios.mjs`](../../scripts/financial-scenarios.mjs).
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