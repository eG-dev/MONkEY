# ADR-0007 Application Runtime

_Creation date_: 2026-10-04
_Updated_: 2026-12-25

## Context

POCKET MONkEY needs a small, offline-capable Docker deployment with durable state,
server rendering, bilingual presentation, and a reproducible build. Its small
shared-instance workload does not require an external database service. Runtime
compatibility and process/storage failures must be verified against the real image.

## Decision

- Use supported stable .NET with Blazor Interactive Server and MudBlazor. Pin and service development tooling independently.
- Keep exact toolchain versions, SDKs, container base digests, and dependency lockfiles pinned; do not use floating `latest` or `lts` selectors. Evaluate compatibility and verify upgrades against the real production image before adopting new pins. Keep reproducible commands in [Development and Testing](../wiki/contributors/Development-and-Testing.md); versions belong in the pinned manifests and configuration.
- Use EF Core SQLite for backend-only structured storage, with foreign keys, bounded busy handling, short transactions, and migrations before readiness. Use local disk, not a network share. Monetary representation remains a separate business decision.
- Do not automatically delete or reset the database on startup, including for prerelease schema changes. Ordinary restarts and compatible migrations preserve data; an operator must manage an incompatible database explicitly.
- Keep the database, images, and Data Protection keys beneath one configurable private data root. Create directories owner-only and require writable storage; fail rather than fall back to ephemeral state, but only warn when an operator-provided directory is broader than owner-only. Keys are filesystem-protected, not encrypted at rest by this arrangement.
- Run one ASP.NET Core host as a non-root application under Tini. Serve UI, SignalR, API and readiness on port 8080. Forward shutdown and propagate process failure. Terminate TLS at the configured reverse proxy with WebSocket support.
- Default Compose storage to a host bind mount with separate data and optional export directories. Keep the image's default user and the default application UID/GID at `10001`. Allow operators to set positive numeric `USERMAP_UID` and `USERMAP_GID` values to align application access with host bind-mount ownership. Bundled Compose temporarily starts its entrypoint as root with only the capabilities needed to create missing directories and drop privileges. The entrypoint does not change existing directories or their contents, then drops all capabilities and runs application processes as the configured UID/GID. Fail clearly if existing directories are unusable.
- Use the documented `TZ`, public-origin, data-path, language, logging, and proxy settings. Production requires an HTTPS public origin supplied by the host deployment; never infer financial periods from browser language.
- Use .NET resources with English fallback, German instance default and locally bundled assets. Resolve anonymous language from an explicit supported-language cookie, then supported Accept-Language negotiation, then the instance default; authenticated preferences take priority when available.
- Keep SSR language/data request-scoped, disable automatic HTTP transfer caching, and transfer only explicitly reviewed browser-safe data. Bundle Lucide fonts and retain their license locally.
- Use Playwright for .NET and MSTest against isolated real production-image instances and volumes for browser acceptance and lifecycle checks. Use test-only mounted probes for runtime contracts. Repository and build tooling runs on .NET without a separately installed Node.js or npm. Playwright supplies its own browser driver.

This implements the boundaries in [ADR-0002](ADR-0002-application-boundaries.md),
language/timezone separation in [ADR-0004](ADR-0004-language-and-timezone.md), and
verification strategy in [ADR-0005](ADR-0005-e2e-first-verification.md).

## Change History

- 2026-12-25: Consolidate rendering and HTTP handling in the ASP.NET Core host to simplify deployment and dependency maintenance.

- 2026-12-05: Keep host-visible Compose storage while removing the separate initialization service; the container entrypoint prepares missing directories and drops privileges before starting application processes.
- 2026-12-05: Allow optional `USERMAP_UID` and `USERMAP_GID` values while keeping `10001:10001` as the zero-configuration default, so host bind mounts can use matching ownership without changing existing storage.
- 2026-12-02: Relaxed rejection of non-owner-only data directories to a startup warning so bind mounts need no strict `chmod`; the default image and named volumes remain private.
- 2026-11-26: Adopted the latest supported stable .NET release, including STS, to allow timely adoption of supported .NET updates while retaining pinned and verified releases.
- 2026-10-28: Withdrew the unimplemented prerelease automatic-reset decision; database deletion remains an explicit operator action.
- 2026-10-28: Approved a narrowly guarded automatic reset for explicitly incompatible prerelease schema changes, preserving ordinary restart persistence and requiring fail-closed behavior.
- 2026-10-26: Replaced fixed Angular, Node.js, and .NET major versions with the latest available official LTS release policy, retaining exact pins and compatibility verification for reproducible upgrades.
