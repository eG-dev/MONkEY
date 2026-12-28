---
description: "Use when writing browser E2E or .NET integration tests: real-stack coverage, fixture isolation, deterministic time, security checks, and failure diagnostics."
applyTo: "tests/**/*.cs,tests/**/*.csproj"
---
# Tests

- Follow [E2E-first verification](../../docs/ADR/ADR-0005-e2e-first-verification.md) and [Development and Testing](../../docs/wiki/contributors/Development-and-Testing.md). Browser E2E tests are the main acceptance/regression suite; unit tests may be absent entirely.
- Exercise real prerendering, Blazor circuits, application services, authentication, and persistence. Do not mock core services in the main E2E suite or replace login coverage entirely with preloaded browser state.
- Isolate mutable data/session state per test or worker, using separate instances/data roots where required. Avoid execution-order dependencies and arbitrary sleeps.
- Follow [ADR-0005 browser selectors](../../docs/ADR/ADR-0005-e2e-first-verification.md#browser-selectors): interact through document-unique `<scope>-<purpose>` IDs, row-scoped `data-testid` values for repeated items, and role/label locators only when no stable ID exists. Keep explicit accessible role/name and English text assertions; never use MudBlazor implementation selectors. Wait for enabled controls and completed navigation (for example, the post-login reload) before interacting. Assert persisted results and meaningful user outcomes.
- Organize MSTest browser workflows under tests/PocketMonkey.E2E and API and persistence checks under tests/PocketMonkey.Integration. Keep reusable Docker fixtures in tests/PocketMonkey.Testing.
- Keep C# runtime probe implementations beneath `tests/integration/RuntimeChecks/Tests/`, with namespaces matching the folder. Leave only command dispatch in `Program.cs` and keep project/configuration files at the project root.
- Separate Arrange, Act, and Assert phases with blank lines. Multi-stage browser/lifecycle workflows may repeat action/assertion groups; do not force them into one oversized Act block or add comments that merely label obvious steps.
- Cover manager/member behavior, direct API denials and CSRF attempts, invalid inputs, failure recovery, and relevant desktop/mobile layouts in English. Follow [ADR-0005](../../docs/ADR/ADR-0005-e2e-first-verification.md) for the sole German first-render/hydration exception and separate localization verification; do not duplicate workflows by language.
- Use EUR for core E2E workflows. Do not duplicate workflows for USD; follow [ADR-0011](../../docs/ADR/ADR-0011-currency-display-unit.md) for the focused USD setting/rendering check, display-unit-change persistence checks, and unsupported-currency startup validation.
- Use focused integration checks for actual persistence rollback, constraints, concurrency, migrations, job retries, and deterministic period boundaries. Do not substitute mocked repositories for those guarantees.
- Provision fixtures and control clocks/failures through isolated test-host composition or protected operator tooling, never production-accessible test backdoors.
- Attach traces/screenshots and relevant logs to failures without exposing credentials or private data. Diagnose flaky tests rather than hiding them with unconditional retries.
- Playwright is the selected browser runner. Follow [Development and Testing](../../docs/wiki/contributors/Development-and-Testing.md) for locked installs, the solution build/test-only runtime probe, image build, and checks against the actual production artifact.
- Fixtures use their own containers/volumes and dynamically published loopback ports. Rediscover ports after Docker restart; do not assume an automatically assigned port is stable.