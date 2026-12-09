# Monthly Allowance Scan Frequency

## Proposal: Allowance Scan Frequency R1

### Purpose and invariants

Change the recurring allowance scan from once per minute to once per ten
minutes. Keep the startup scan immediate. The timer only wakes the scanner;
persisted revisions and execution records remain authoritative. Catch-up,
oldest-first processing, retry safety, atomic postings, idempotency, and
account-level failure blocking remain unchanged. A due allowance or failed
attempt may consequently wait up to ten minutes for the next scan.

### Types and responsibilities

- Existing `PocketMonkey.Host.HostedServices.AllowanceWorker` in
  [AllowanceWorker.cs](../../app/backend/PocketMonkey.Host/HostedServices/AllowanceWorker.cs)
  remains responsible for running an immediate scan and waking it every ten
  minutes thereafter.
- Existing `PocketMonkey.Host.Services.AllowanceExecutor` remains responsible
  for durable eligibility, catch-up, and retry behavior; no change proposed.

### Data and API

Unaffected: no entity, schema, migration, API contract, authorization, or
financial-write changes.

### Architecture

Before this proposal, [ADR-0016](../ADR/ADR-0016-monthly-allowance-execution.md)
required the hosted scanner to run once per minute. The approved change updates
that cadence to once per ten minutes in the existing ADR. No new ADR is needed.

### Verification

- Confirm the worker still performs its first scan immediately and configures
  its recurring timer for ten minutes.
- Run the focused backend build and the existing allowance execution real-
  persistence runtime check to confirm catch-up, retry, and idempotency behavior
  remains intact.

Completed:

- Confirmed `AllowanceWorker` still scans before its first timer wait and now
  uses a ten-minute timer.
- `dotnet build PocketMonkey.slnx --configuration Release
  -p:RestoreLockedMode=true` passed with no warnings or errors.
- `dotnet run --project tests/integration/RuntimeChecks --configuration
  Release --no-build -- allowance-execution` passed.

### Approval

Approved **Allowance Scan Frequency R1** on 2026-12-09. Scope: immediate
startup scan retained; recurring allowance scan changed to ten minutes; no
other scheduling or execution behavior changed.
