# Step 3F: Allowance Execution

Status: implemented and locally verified under
[ADR-0016](../../docs/ADR/ADR-0016-monthly-allowance-execution.md).

## Implemented Scope

- Backend startup/minute scanning uses durable SQLite attempts, historical immutable configuration and unique account/month posting identities.
- Catch up every missed eligible month, skip disabled/unconfigured periods and post through the same exact atomic ledger service as manual writes.
- Retry failures automatically and resume interrupted attempts without duplicate credits. Preserve credited identities/history after `TZ` changes; use the new timezone for outstanding scheduling.
- Both roles see localized status/history; Manager-only attempt/error details are backend-redacted from Member responses.

## Delivery Evidence

Current coverage is part of the **87-case local full-suite pass** recorded in
[testing](testing.md). Reproduce the focused slice after preparing Release probes
and the current production image:

```text
npm --prefix tests/e2e test -- specs/accounts/allowance-execution.spec.ts
```

The five executions retain desktop interrupted-worker/idempotency recovery,
active/disabled periodic retries, deterministic SQLite boundary/concurrency checks
and mobile active-failure layout/role visibility. Failures are injected only by
isolated test tooling, not production HTTP endpoints.

## Acceptance Gate

- [x] Persisted credits/status appear through the real application with exact balances and immutable history.
- [x] Crash/restart, concurrent execution, audit failure and automatic retry preserve one credit per period.
- [x] SQLite probes cover month/year/DST boundaries, historical amounts, catch-up, disabled periods, overflow and timezone changes.
- [x] Real Manager/Member reads prove attempt/error redaction and responsive status rendering; German/English catalogs pass separately.

No email alerts or public clock/failure controls are in scope. Real-host job
behavior and current hosted release verification remain separate
[finish-line gates](README.md), not missing allowance implementation.

## Credit-runs history — backend/data proposal R1

**Approved 2026-11-28:** R1 covers the bounded durable history read, additive
allowance response, existing access/redaction rules and Account details
integration described below. The approved
[Account details prototype](../../docs/design/prototypes/account-details/index.html)
places a separate Credit runs pane below Monthly allowance and shows up to three
amount-first runs. This proposal covers the backend read contract needed for
that pane; prototype approval does not approve this design.

### Behavior and selection

- Read durable execution records, not retained ledger transactions. Return up
  to three distinct, non-dropped runs in descending business-month order:
  credited, pending and failed. Return `[]` when none exist; never invent runs
  for eligible months without a persisted execution. Dropped months remain
  durable but are not presented as credited, pending or failed.
- Normally select the three newest business months. Always include the oldest
  outstanding execution, if any, even when three newer runs exist; in that
  unusual case replace the third-newest selection and sort the resulting
  entries descending. This preserves visibility of the blocking outstanding
  work while keeping the pane bounded. This exception is proposed for review.
- Preserve existing `latestExecution` and `outstandingExecution` semantics for
  Overview and existing consumers. A running worker can change state between
  requests; the pane reflects the returned read, not a live subscription.

### Types, persistence and contract

- Existing [AllowanceExecution](../../app/backend/PocketMonkey.Storage/Entities/AllowanceExecution.cs)
  (`PocketMonkey.Storage.Entities`) records an account, unique business month
  and posting key, selected revision, attempts, nullable UTC attempt/credit/drop
  timestamps and nullable stable error code. Its existing account and revision
  relationships, unique `(AccountId, BusinessMonth)` and posting-key indexes,
  checks, restrictive foreign keys and account-deletion behavior remain
  unchanged; see [PocketMonkeyDbContext](../../app/backend/PocketMonkey.Storage/PocketMonkeyDbContext.cs).
  [AllowanceRevision](../../app/backend/PocketMonkey.Storage/Entities/AllowanceRevision.cs)
  supplies the selected historical amount in integer minor units. No new
  entities, fields, indexes, migrations, data backfill or recovery-format
  changes are proposed.
- Extend existing `PocketMonkey.Host.Services.AllowanceAdministration` in
  [AllowanceAdministration.cs](../../app/backend/PocketMonkey.Host/Services/AllowanceAdministration.cs)
  to select a bounded candidate set from executions and their referenced
  revisions using the account/month index, resolve the selection above, and
  project the existing `AllowanceExecutionResponse`. Avoid fetching an
  unbounded account history or looking up each revision separately; surface
  invalid persisted references/amounts as errors rather than inventing data.
  Selection must use a consistent database view of its candidate executions
  and amounts; it performs no financial writes.
- Add required non-null `recentExecutions` (array, zero to three elements) to
  `PocketMonkey.Host.Contracts.Accounts.AllowanceResponse` in
  [AllowanceResponse.cs](../../app/backend/PocketMonkey.Host/Contracts/Accounts/AllowanceResponse.cs).
  Each element reuses
  [AllowanceExecutionResponse](../../app/backend/PocketMonkey.Host/Contracts/Accounts/AllowanceExecutionResponse.cs):
  `businessMonth` is `YYYY-MM`, `amount` is the exact decimal string from its
  selected revision, `status` is `credited`, `pending` or `failed`, and
  `creditedAtUtc` is nullable. `attempts`, `lastAttemptAtUtc` and `errorCode`
  remain nullable and are populated only for Managers; no internal exception
  messages are returned. Existing fields remain unchanged.
- Existing `GET /api/accounts/{id}/allowance` and Manager-only
  `PUT /api/accounts/{id}/allowance` in
  [AllowanceEndpoints.cs](../../app/backend/PocketMonkey.Host/Endpoints/AllowanceEndpoints.cs)
  return the extended response, including successful idempotent PUT replays.
  Request validation, authentication, antiforgery, success and error codes are
  unchanged: unauthenticated reads are `401`, inaccessible/nonexistent account
  reads are `404`/`not_found`, and write authorization and validation retain
  their current responses. Managers may read retired accounts; Members may
  read assigned active accounts only. Backend redaction applies to all returned
  execution elements, including through SSR.
- Update the existing Angular `AllowanceState` in
  [allowance-state.ts](../../app/web/src/app/models/accounts/allowance-state.ts)
  and keep [AccountsService](../../app/web/src/app/services/accounts/accounts.service.ts)
  on the same GET/PUT routes. Its Overview, Accounts and SSR summary reads also
  receive the bounded array but continue using the existing summary fields.
  Render both separate panels from the existing shared allowance state in
  [AccountAllowance](../../app/web/src/app/components/account-allowance/account-allowance.ts),
  avoiding duplicate requests and preserving loading, retry, save and dialog
  behavior; [AccountDetails](../../app/web/src/app/components/account-details/account-details.html)
  retains the left-column order shown in the approved prototype.
- No worker, posting, retry, locking, atomicity or idempotency behavior changes.
  Populated databases already contain the records and need no schema upgrade;
  transaction-detail pruning cannot remove execution history. Since the change
  is read-only and additive, rollback restores the previous response behavior
  without altering stored financial data.

### Decisions and verification

[ADR-0016](../../docs/ADR/ADR-0016-monthly-allowance-execution.md) already
requires durable execution history and Manager-only attempt/failure details;
[ADR-0012](../../docs/ADR/ADR-0012-manual-transactions-and-signed-balances.md)
governs ledger retention, [ADR-0003](../../docs/ADR/ADR-0003-shared-instance-access.md)
account visibility, and [ADR-0017](../../docs/ADR/ADR-0017-backend-project-boundaries.md)
service and storage boundaries. No ADR conflict or new enduring architectural
decision is anticipated. A separate history endpoint was considered but would
duplicate the account-details fetch and loading/retry state; deriving runs from
ledger rows is incompatible with retention. The blocking-run selection above
is a proposed presentation/read policy, not an approved change to execution.

Verify with focused real-image E2E and real-SQLite checks:

- Zero, one, two, three and more than three runs; exact amounts, month ordering,
  catch-up dates, pending/failure, excluded dropped runs, and the older
  blocking-outstanding exception. Check history after allowance ledger details
  are pruned and after a worker retry changes the outcome.
- GET and PUT response shape and redaction, Manager and assigned Member reads,
  inaccessible/nonexistent and retired-account behavior, existing Overview
  summaries, and no loss of status after configuration saves.
- Approved desktop/phone placement, empty/loading/error/retry states, failure
  icon and text, keyboard dialog behavior, and separate German/English catalog
  validation. Preserve the existing failure/retry and idempotency coverage.

### R1 implementation evidence

On 2026-11-28 the Release runtime probe passed against real SQLite, including
bounded selection, the older outstanding exception, pending/failure, dropped
runs, Member redaction and transaction retention. The production image,
Angular build, catalog validation and E2E type check passed. Nineteen focused
allowance API/browser cases passed on desktop and mobile; after a formatting-only
template change the image was rebuilt and four focused failure/retry cases
passed again. Desktop and mobile failure screenshots were inspected.

```text
dotnet build tests/integration/RuntimeChecks/RuntimeChecks.csproj --configuration Release -p:RestoreLockedMode=true
dotnet tests/integration/RuntimeChecks/bin/Release/net11.0/RuntimeChecks.dll allowance-execution
npm --prefix app/web run build:image
npm --prefix app/web run check:catalogs
npm --prefix tests/e2e run check
npm --prefix tests/e2e test -- specs/accounts/allowance-api.spec.ts specs/accounts/allowance-execution.spec.ts specs/accounts/allowance-workflows.spec.ts --workers=2
npm --prefix tests/e2e test -- specs/accounts/allowance-execution.spec.ts specs/accounts/allowance-workflows.spec.ts --grep "manager sees failure details.*active allowance|allowance summary failures" --workers=2
```