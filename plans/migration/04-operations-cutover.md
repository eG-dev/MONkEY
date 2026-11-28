# Milestone 4: Operations and Cutover

Status: application lifecycle and portable financial recovery are implemented and
locally verified. Successful beta publication, real-host rehearsal and production
acceptance remain open. Follow the ordered [finish-line checklist](README.md).

## Prerelease Schema Reset (R1)

Before 1.0, unsupported snapshot format versions are rejected rather than
requiring backwards compatibility. Incompatible snapshots must not be published
or imported as complete; see
[ADR-0021](../../docs/ADR/ADR-0021-portable-financial-recovery.md). Recovery
scenarios remain deferred unless requested or needed for 1.0. Account deletion
implementation and any necessary recovery-contract changes remain pending.

## Real-Host Rehearsal

The target is the home server's Ubuntu Docker VM. It needs a published beta from
GHCR before rehearsal can begin. Do not make those host checks a prerequisite for
obtaining the beta; public beta distribution still requires automated checks,
reviewed notices/source and approval under [builds and releases](builds-releases.md).

Use disposable data first:

1. Pull the published digest and use its matching deployment bundle.
2. Verify HTTPS termination, configured public URL, trusted proxies and LAN/VPN access.
3. Verify non-root ownership, private local-disk storage, persistent keys and optional private export mount.
4. Bootstrap a Manager; check Manager/Member core workflows, both languages and the deployed build/source identity.
5. Restart/replace the container and check persistence, jobs, readiness, logs and graceful shutdown.
6. Rehearse complete backup/restore and an upgrade failure with a recoverable pre-upgrade snapshot.
7. Record the image digest, host/configuration, actual results and unresolved findings without publishing private data.

Commands and configuration are maintained in the
[operator guide](../../docs/development.md#docker-compose-configuration).

## Deployment Contract

- One supervised application container, running Node/.NET as non-root; only the web port is exposed and the backend binds to loopback.
- SQLite, images and Data Protection keys use private persistent local-disk storage. Single-instance operation only; no multi-replica or untested architecture claim.
- Initial published platform is Linux amd64. Add architectures only after their actual images are verified.
- HTTPS/proxy settings, resource limits, log rotation, storage monitoring and updates are operator responsibilities.
- No Azure, SMTP, external identity provider or runtime CDN is required.
- Startup rejects invalid configuration; credentials and keys must not be committed or included in the image.

## Backup, Restore, and Upgrades

Full-installation backup/restore is a manual operator procedure using ordinary
host/container tools, not a new backend endpoint, command, scheduler or UI.

- Stop the instance; back up the complete private data root, including SQLite/WAL state, images and authentication keys. Preserve private deployment configuration separately, particularly `TZ` and the Compose project/volume identity.
- Keep backups outside the container and preferably outside the Docker host. Agree frequency, retention, encryption, recovery point objective and recovery time objective.
- Restore into an empty compatible volume with correct ownership/permissions; start and verify users, accounts, history, sessions and jobs. Rehearse without touching real operator data.
- Take a recoverable backup before upgrades. Image rollback does not undo schema migrations; use a compatible image or restore the pre-upgrade installation.
- Older state may trigger normal allowance catch-up and retention at startup. Explain lost later writes and retained-key/session behavior; never imply stale recovery preserves newer activity.

## Portable Financial Export and Recovery

Implemented under
[ADR-0021](../../docs/ADR/ADR-0021-portable-financial-recovery.md).
The [operator guide](../../docs/development.md#portable-financial-recovery) and
[scenario catalog](../../tests/fixtures/financial-snapshots/README.md) own the commands.

- One versioned instance-wide JSON snapshot preserves exact balances, retained ledger details, audit attribution, allowance revisions/executions, retired keys and maintenance state.
- Exclude images, Identity users/roles/passwords, sessions and Data Protection keys. Recovery uses default images and separately created users; historical attribution is not remapped.
- `MONKEY_EXPORT_PATH` enables a private directory outside the data root. Check at startup and daily at 01:00 in configured `TZ`, handling downtime/DST safely. Publish only changed content, including an initial snapshot; unchanged checks do not create/prune files.
- `MONKEY_EXPORT_KEEP_COUNT`: default `30`, positive `1..365`, or `0` unlimited. Count successful snapshots, not elapsed days. Publish atomically, preserve the last valid export and retry failures without blocking financial operations.
- Content hashes exclude snapshot/build identity, capture time and retention's scan-only completion timestamp; financial changes, pruning and permanent safety metadata still count. Hashes detect differences, not authenticity.
- Offline `import-financial` requires an empty business target, matching configuration and exclusive access. Strictly validate the supported JSON contract, 256 MiB size limit, exact money, references and permanent identities, then import atomically without replaying postings or rewriting live history.
- Shared synthetic snapshots feed E2E/manual fixtures. Destructive scenario
  reset belongs only to the external test loader, never the production importer.

Real SQLite probes and production-image tests cover export scheduling, DST,
atomic failure, recovery validation, idempotency, private files and role behavior.
Financial JSON recovery is not a replacement for full-volume backup/restore.

## Existing development installation scenarios — backend/data proposal R4

**Approved 2026-11-28:** R4 covers the guided, offline reset of explicitly
designated Compose named-volume development installations described below,
including the stated no-backup and interruption limitations. The owner wants to switch scenarios
or clear an existing development installation and have a familiar Manager
login. R4 retains R2's fresh Manager and R3's guided workflow for Docker Compose
named volumes. On 2026-11-28 the owner approved the wizard, preferred entering
the password each time with no backup workflow, and accepted that the tool
cannot prevent another operator from manually starting an incomplete instance.

### Behavior and boundaries

- Propose an explicit, offline, test-only operation against an installation
  deliberately designated for development. It loads a named synthetic
  scenario or starts with empty financial state. Replace all existing users,
  assignments, accounts, ledger history, allowances, account images and
  authentication keys. Each result gets a fresh Manager named `manager`; its
  user ID and profile are new, and existing sessions are invalid. Historical
  actor attribution in a fixture remains synthetic and is not remapped.
- Prompt privately for the Manager password and confirmation each time; the
  operator can enter the same password for every scenario. Do not hard-code or
  store it in fixtures, the image, arguments, environment variables or logs.
  Apply normal bootstrap validation and abort without replacing the target if
  bootstrap fails. No default password is introduced.
- Invoked without arguments, the loader offers an interactive wizard. Discover
  Compose projects and their application services, let the operator select the
  intended project/service, and inspect its exact image and named data volume.
  Bind-mounted data roots and non-Compose installations are out of scope.
  Refuse an ambiguous service, volume, Docker context or unexpected mount.
- Require the operator to explicitly designate the selected installation for
  development. Remember its Docker context, project, service and volume
  name and creation identity locally without credentials; re-inspect and reject
  a changed or ambiguous target on each use. A remembered designation is not
  proof that the data is disposable. Show the exact project, service, image and volume,
  require the operator to confirm that its data may be destroyed, and require
  explicit confirmation for every reset. Never select a target silently.
- Offer named scenarios and `clear` in the wizard. Require the operator to stop
  the instance before a reset; check the target volume is not in use by any
  running container or attached to unrelated containers. Do not stop or remove
  other containers, or modify unrelated volumes or files. The operator must
  prevent other processes from starting or mounting the target during reset;
  Docker checks cannot exclude an independently issued concurrent command.
- Do not create or require a backup. Clearly warn that the operation is
  irreversible and that all data in the selected volume is lost. Leave any
  existing backups and external financial exports untouched.
- Fixture currency, `TZ` and retention must match the target configuration.
  Normal startup may execute due allowance work and retention, so a loaded
  historical scenario need not remain byte-for-byte unchanged after startup.
  Existing from-scratch checks remain separate.

### Types, persistence and contracts

- Extend the external [financial-scenarios.mjs](../../scripts/financial-scenarios.mjs)
  loader with [development-scenarios.mjs](../../scripts/development-scenarios.mjs)
  for discovery, designation, safety checks and the offline operation;
  [scenario-volume-transfer.mjs](../../scripts/scenario-volume-transfer.mjs)
  checks, replaces and verifies the mounted volumes. Its existing
  isolated-instance behavior remains available. No Identity-copy helper is needed.
- Stage a fresh data root using the selected image, import the selected
  snapshot with the existing
  [FinancialImportCommand](../../app/backend/PocketMonkey.Host/Operations/FinancialImportCommand.cs)
  (`PocketMonkey.Host.Operations.FinancialImportCommand`)
  and create the Manager with `PocketMonkey.Host.Operations.OperatorCommands` in
  [OperatorCommands](../../app/backend/PocketMonkey.Host/Operations/OperatorCommands.cs)'s
  `bootstrap-manager` command. For a clear operation, skip the import. Pass
  prompted credentials through standard input, not command arguments. No new
  persisted fields, indexes, entities or migrations are proposed. Production
  import remains empty-target-only, with no reset or merge option.
- Use a separately created, uniquely labelled temporary Docker volume for the
  staging root. Import, bootstrap and validate it before changing the target.
  Recheck the selected target and stopped-container conditions, then persist an
  incomplete-operation marker in private local tool state before replacing the
  target volume's contents with the staged data. Remove the marker only after
  the copy completes and the resulting data is verified; clean up only the
  temporary volume created for this operation. Do not claim the multi-file
  replacement is atomic.
- On a later invocation, report an incomplete marker and require an explicit
  retry from a freshly staged scenario or operator intervention; never silently
  report success. The operator must not start an incomplete installation.
  Neither the marker nor the wizard can prevent a manual or independently
  triggered start. With no backup, a failure after replacement begins may leave
  the previous data unrecoverable.
- No HTTP routes, DTOs, authorization rules, hosted services or normal account
  deletion behavior change. No new product user-deletion workflow is proposed.
  The operation deliberately discards development history; it must not be used
  on production or real financial data.

### Architecture and verification

This proposes a narrow, explicit development-only exception to
[ADR-0021](../../docs/ADR/ADR-0021-portable-financial-recovery.md)'s
disposable-only reset boundary. It also needs an agreed exception to financial
history and deletion rules in
[ADR-0009](../../docs/ADR/ADR-0009-shared-accounts.md),
[ADR-0012](../../docs/ADR/ADR-0012-manual-transactions-and-signed-balances.md)
and [ADR-0016](../../docs/ADR/ADR-0016-monthly-allowance-execution.md); it
must not weaken normal product behavior. Preserve the authentication and
project boundaries in [ADR-0008](../../docs/ADR/ADR-0008-local-authentication.md)
and [ADR-0017](../../docs/ADR/ADR-0017-backend-project-boundaries.md).
Update affected ADRs only after the design and exception are explicitly approved.
Alternatives include retaining the original Identity user, which requires
Identity-aware copying, or the existing disposable loader, which avoids
modifying an existing installation but generates new credentials on reset.

Verify with a disposable copy of an existing installation, never actual operator data:
switch between scenarios, clear, and sign in with the newly bootstrapped
Manager using the prompted password; check removal of previous users, sessions,
assignments and images, exact imported balances and allowed visibility.
Exercise rejected passwords, running or unrelated containers, changed Docker
context/volume, wrong configuration/schema, invalid snapshots, cancelled
confirmation and interrupted publication. Preserve the existing empty-target
import refusal and separate from-scratch image coverage.

### R4 implementation evidence

On 2026-11-28 two focused desktop real-image tests passed against an isolated
Compose installation and the existing disposable loader. They exercised
scenario loading, clearing, fresh Manager login, old-session invalidation,
user/assignment/image removal, busy and unrelated containers, rejected
credentials and incompatible fixture configuration, cancelled confirmation,
and an injected interrupted replacement followed by explicit retry. The E2E
TypeScript check, scenario-script syntax checks and documentation validation
also passed. These checks do not prove protection against independent Docker
operations or startup after interruption.

## Open-Source Translation Contributions

Complete or verify one contributor guide covering the language registry, catalog
layout, fallback language, Taiga mapping, placeholders/plurals, local preview and
the CI catalog-validation command. Keep German/English complete; define and test
the completion/fallback policy for additional languages. Verify a sample language
addition without scattered code changes. Do not assume translated legal wording
is automatically equivalent. No external translation platform is required.

## Observability and Security

- Verify structured logs, readiness/liveness and Manager-visible allowance failures on the real host. Do not log secrets, cookies or private financial payloads.
- Confirm host rotation, disk/backups monitoring, update ownership and bounded requests/uploads. Optional telemetry must not become an Azure dependency.
- Keep Dependabot alerts and notifier-only Renovate; no automated update PRs. Review the current low-severity dependency alert and record its disposition rather than treating an audit threshold as acceptance.
- Verify fork-safe CI without secrets/publishing permissions and review deployed authorization, CSRF, session, upload and private-cache behavior.
- Settle any outstanding security scan, SBOM/provenance and stable-publishing requirements before claiming stable release support. Existing identity/checksum files are not an SBOM or signed attestation.

## Production Cutover

After acceptance, create the production instance with deliberate accounts and
opening entries. No Azure import, dual writes or synchronization. Agree whether
and how long to retain the old environment/data, and prevent writes to both systems.
Azure shutdown, resource deletion, old-data disposal and credential removal each
require explicit approval. Removed repository source/workflows do not retire the
deployed resources. Do not rewrite Git history as part of plan cleanup.

## Release Gate

These unchecked items describe production acceptance, not missing feature code.
Local implementation/test completion is recorded in [testing](testing.md).

- [ ] Current full hosted E2E/integration/lifecycle checks pass against the release image; failures have actionable private diagnostics.
- [ ] [Publishing gates](builds-releases.md#acceptance-gates) pass, including matching source/version/digest, notices, assets, anonymous pulls and protected approval.
- [ ] Application-wide desktop/mobile, German/English and accessibility review accepts every shipped screen against the approved design.
- [ ] Translation contribution and future-language fallback guidance is documented and verified.
- [ ] Ubuntu host HTTPS/proxy, private storage, persistent keys, core workflows, restart and job behavior are verified.
- [ ] Full backup/restore and upgrade-failure recovery succeed on disposable state; backup policy and recovery objectives are agreed.
- [ ] Logs, job failures, storage limits and security/update responsibilities are operationally verified; remaining security/provenance decisions are closed.
- [ ] Deployment-specific legal/privacy review, accepted limitations and production scope are recorded. Deferred reversals are not silently promoted into scope.

Azure retirement is a separate authorized operation after these gates, not a
prerequisite for publishing the beta or testing the new installation.
