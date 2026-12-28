---
description: "Use when designing or implementing the .NET backend: model/database/entity design, endpoint contracts, application services, authorization, exact money, persistence, migrations, and durable jobs."
applyTo: "app/**"
---
# Backend

- Follow [application boundaries](../../docs/ADR/ADR-0002-application-boundaries.md) and [shared-instance access](../../docs/ADR/ADR-0003-shared-instance-access.md). Enforce authorization and input validation in the backend, including SSR data access.
- Follow the evaluated [runtime stack](../../docs/ADR/ADR-0007-application-foundation.md) and [reproducible commands](../../docs/wiki/contributors/Development-and-Testing.md). Use the root solution and its pinned NuGet/SDK configuration.
- Keep domain/application behavior independent of Blazor and Azure SDK entities. Define explicit API contracts and stable error codes, not raw exception messages for display.
- Follow [backend project boundaries](../../docs/ADR/ADR-0017-backend-project-boundaries.md): `PocketMonkey.Host` owns runtime composition, application behavior, security, and filesystem lifecycle; `PocketMonkey.Storage` owns persisted entities, context/mappings, and migrations. Only Host references Storage; do not introduce a reverse dependency or routine repository wrappers.
- Use meaningful names and separate interface files. Respect inherited EditorConfig rules; do not introduce primary constructors against the existing preference.
- Use exact money arithmetic, with the representation/rounding agreed before financial implementation. Post entries and stored balance updates atomically; enforce idempotency and concurrency guarantees in the selected persistence layer.
- Preserve immutable financial history in the ledger, with exact balances, actor attribution, atomic writes and retry safeguards. Do not add a separate persisted audit trail; follow the applicable money, retention and allowance ADRs rather than assuming business policies.
- Use immutable internal user IDs and UTC timestamps. Apply the validated IANA timezone from Docker ENV `TZ` explicitly for business periods; UI language must not change those periods.
- Make scheduled work durable, retry-safe, and observable. Do not hold database transactions across network/filesystem operations or rely on timers firing exactly once.
- Keep credentials and persistent authentication keys private. Validate configuration/permissions before readiness; log failures without passwords, cookies, or private payloads.
- Keep projects within the root NuGet/build configuration. Restore locked dependencies and build from the repository root so its SDK pin is applied.
- Keep all EF migration implementations, designer metadata, and the single model snapshot directly in `app/PocketMonkey.Storage/Migrations`, using namespace `PocketMonkey.Storage.Migrations`. Before generating, inspect the existing history/snapshot and use the exact scoped command in the development guide, targeting Storage with Host as `--startup-project`, explicit `--output-dir Migrations`, and `--namespace PocketMonkey.Storage.Migrations`. Never generate a second migration folder or snapshot. Run the migration-layout guard and a real populated-schema upgrade check after generation or relocation; preserve existing migration IDs and operations.
- Verify user-facing behavior through E2E tests; use focused real-persistence integration tests for rollback, constraints, migrations, concurrency, and controlled job failures. Do not add routine mock/unit suites or coverage quotas.
