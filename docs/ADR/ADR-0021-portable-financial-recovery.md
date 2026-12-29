# ADR-0021 Portable Financial Recovery

_Creation date_: 2026-10-25

_Updated_: 2026-12-29

## Context

An operator needs portable financial recovery information independent of SQLite
files. Recovery tests need repeatable financial states, while local development
needs realistic data relative to the current month. This does not replace a complete installation backup.

## Decision

- Reject an unsupported snapshot format rather than guessing or importing incomplete state. Do not publish a snapshot that cannot represent the current financial state; suspend incompatible import and export with a clear operator-facing reason until the contract supports it. Preserve existing snapshot files. Support recovery scenarios using compatible snapshots under the requirements below. Version 3 is the supported format; reject version 2 and other unsupported versions explicitly.
- Export a version 3 JSON snapshot of accounts, exact stored balances, retained
  ledger details, a required `hasManualTransactions` value per account,
  allowance revisions/executions, retired posting keys and ledger maintenance
  counters. Preserve historical ledger attribution. Do not include separate
  audit-event records. Exclude images, login identities, credentials, sessions
  and authentication keys.
- Exclude user-to-account access assignments from financial-only recovery. Leave assignments empty for Managers to recreate; never infer identity matches from names or historical actors. A complete installation backup/restore must preserve assignments along with users and other installation state. This boundary does not itself approve introducing account assignments.
- Keep money as exact decimal strings, 64-bit identifiers/counters as integer
  strings and timestamps as precise UTC instants. Preserve stored balances rather
  than reconstructing them from history that may have been pruned.
- Opt in through a separate host-backed export directory by default; the application creates its files owner-only. Check daily at 01:00 in
  business `TZ`. Publish only changed content compared with the last successful
  snapshot, ignoring capture metadata and the retention scan-completion heartbeat
  (still preserved in exported JSON). Actual pruning and safety counters remain
  part of comparison. Atomically publish completed files and
  record checked slots durably, including unchanged results. Retry interrupted
  work and capture one current snapshot after downtime, not invented past files.
- For ambiguous 01:00 use its first occurrence; for an invalid 01:00 use the first
  valid local instant after the gap. Never use elapsed 24-hour additions for
  business-date boundaries. Keep file timestamps in UTC.
- Keep 30 completed snapshots by default; allow counts 1 through 365, with 0
  meaning unlimited. Prune only owned completed files after successful publication,
  never on unchanged days. Count retention is separate from transaction retention.
- Recover only offline into empty financial state using one validated atomic
  transaction. Existing separately created users may remain. Never merge, replay
  credits, alter historical actors or replace existing financial records. Resume
  normal allowance and retention policies only when the application starts.
- Keep the backend responsible for snapshot consistency and import validation,
  following [ADR-0017](ADR-0017-backend-project-boundaries.md). No recovery HTTP
  endpoint or settings UI is provided. Require matching recovery configuration.
- Share version-controlled synthetic snapshots and the production importer
  across isolated E2E and integration recovery tests. Keep edge cases in tests.
  Local development uses one date-relative demo household. Only replace
  financial data in the stopped local development database after explicit
  confirmation, preserving users. Do not reset Compose volumes or ship reset
  capability in the production recovery command or image.
- Continue manual stopped-container backups for the complete data root and
  deployment configuration under [ADR-0007](ADR-0007-application-foundation.md).
  Portable exports do not recover missing credentials, images, pruned details or
  writes made after capture, and a same-disk mount is not disaster protection.

This permits controlled empty-target reconstruction alongside the live-history
rules in [ADR-0012](ADR-0012-manual-transactions-and-signed-balances.md), preserving
the durable allowance identities in [ADR-0016](ADR-0016-monthly-allowance-execution.md).

## Alternatives

- CSV does not retain typed relationships and recovery metadata adequately.
- Separate account files can accidentally mix snapshots; ZIP adds no value when
  images are excluded. SQLite copies remain a separate complete-backup procedure.
- A web import or production replacement flag unnecessarily exposes destructive
  operations. Local development tooling keeps that privilege outside runtime delivery.

## Change History

- 2026-12-29: Separated repeatable recovery fixtures from local demo data to avoid maintaining multiple loaders and a destructive Compose reset workflow.
- 2026-12-09: Removed separate audit-event data from financial recovery and introduced version 3 account manual-activity state; existing version 2 files remain untouched but are unsupported by the new format, while financial and retry safeguards remain.
- 2026-12-05: Remove the deferral of compatible recovery scenarios while retaining safeguards for incompatible formats and incomplete financial state.
- 2026-12-05: Use a host-backed export directory by default, initialized alongside application storage, for operator-visible files.
- 2026-12-02: Exports default to a named volume with owner-only files; directory ownership is no longer pre-created by operators.
- 2026-11-28: Permit an explicit external development-only reset of designated Compose named volumes, with fresh Manager bootstrap and no automatic backup.
- 2026-10-30: Confirmed that financial-only recovery leaves access assignments empty for deliberate Manager reassignment; full installation backups preserve them.
- 2026-10-28: Clarified that prerelease imports need not support incompatible snapshot versions; unsupported formats are rejected.
- 2026-10-28: Incompatible prerelease recovery is suspended rather than allowed to silently lose state; recovery work is deferred until requested or required for 1.0.
