---
description: "Use when implementing Docker deployment or GitHub Actions builds/releases: process lifecycle, persistent state, secure publishing, and operational recovery."
applyTo: "deploy/**,.github/workflows/*.yml,.github/workflows/*.yaml"
---
# Deployment and CI

- Follow [GitHub delivery](../../docs/ADR/ADR-0006-github-delivery.md), the [release guide](../../docs/wiki/maintainers/Builds-and-Releases.md), and the [operator guides](../../docs/wiki/Home.md).
- Use the primary public registry, [GHCR](../../docs/ADR/ADR-0006-github-delivery.md), with narrowly scoped `GITHUB_TOKEN` publishing jobs. Verify anonymous pulls and explicit public package visibility; public source visibility alone is insufficient. Registry selection does not authorize publishing before the release gates are met.
- The selected [runtime arrangement](../../docs/ADR/ADR-0007-application-foundation.md) is one non-root Node/.NET image with Tini/Supervisor and fail-fast process events, locally verified on Linux x86-64. Keep its crash/shutdown tests passing; extra services or architectures require explicit evaluation.
- Run applications non-root, forward shutdown signals, reap child processes, and surface failed child processes. Readiness must cover meaningful backend/storage availability, not just a listening frontend port.
- Persist database, images, and authentication keys outside the container writable layer. Validate the [ENV contract](../../docs/wiki/operators/Configuration.md); do not log secrets or weaken Secure cookies for deployment convenience.
- Use explicit trusted proxies and production HTTPS. Document host mount paths separately from container data paths and published ports.
- Keep test/build toolchains out of production images. Verify offline runtime assets and only advertise tested architectures.
- GitHub PR checks must work without Azure secrets or publishing privileges. Use numeric action versions in read-only CI; pin actions in workflows with write access or secrets to reviewed SHAs and include version comments. Use read-only permissions except narrowly scoped trusted publishing jobs.
- Never execute untrusted contribution code or PR artifacts in privileged publishing jobs. Publish the tested image/digest and matching release assets; failed checks must not publish stable releases.
- Legacy Azure workflows were removed with owner approval. Keep root CI read-only and secret-free; run the guardrail validator when workflow scopes change.
- Back up persistent state consistently, rehearse restore/upgrades, and document schema compatibility. Image rollback alone is not a database rollback.
- Follow [Development and Testing](../../docs/wiki/contributors/Development-and-Testing.md) and the [release guide](../../docs/wiki/maintainers/Builds-and-Releases.md). Local image tests and workflow parsing do not prove hosted publishing or production readiness.