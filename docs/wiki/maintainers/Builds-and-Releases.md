# Builds and Releases

This page describes the maintained public **prerelease** workflow for
`eG-dev/MONkEY`. It publishes Linux amd64 images to `ghcr.io/eg-dev/monkey`.
Stable-release publication and `latest`, major or minor convenience aliases are
not enabled. A published beta is for acceptance testing, not a claim of
production readiness.

Operators installing an existing version should use
[Getting Started](../operators/Getting-Started.md) and that version's deployment bundle.
Contributors should use [Development and Testing](../contributors/Development-and-Testing.md).
Commands here are maintainer procedures, not instructions to create a release
as part of an ordinary contribution.

## Verification and Build Identity

[CI](../../../.github/workflows/ci.yml) runs repository checks and application builds
in parallel, then verifies the production image after both succeed. It includes
locked builds, dependency audits, catalog/type/About-input checks and
workflow/migration safeguards. PRs use the
bounded real-image smoke suite; the `full-e2e` label requests full coverage.
Pushes to `main`, manual verification, release verification and image export use
the full suite. Ordinary verification is read-only and does not need publishing
secrets. Test diagnostics are uploaded as `test-results` with seven-day retention.

The application version comes from
[app/web/package.json](../../../app/web/package.json); both version fields in its
[lockfile](../../../app/web/package-lock.json) must agree. Framework/runtime versions are
separate identities. Use the exact toolchain and container pins maintained in the
repository, not floating `latest` or `lts` selectors.

For local image builds, use the maintained wrapper:

```sh
npm --prefix app/web run build:image
```

It prepares build metadata and local license/notice assets before building
`pocket-monkey:local`, then checks for input drift. About, static metadata and OCI
labels share the version, revision, build kind and source-cleanliness inputs.
Development builds may identify uncommitted changes; a release must have clean,
matching tagged identity and an explicit public repository URL. A local rebuild
is not a substitute for the image retained by release verification.

License/notice and source-delivery review remain independent gates. Changed
shipped packages, assets, native components, runtimes or operating-system inputs
require applicable review. The curated About list, dependency graph and a passing
audit do not establish complete distribution rights. Follow the
[notice maintenance guide](../../../notices/README.md),
[build identity decision](../../ADR/ADR-0019-build-identity-and-about-assets.md) and
[notice decision](../../ADR/ADR-0020-shipped-component-inventory.md). Release builds
enforce input consistency; complete the short manual check below before tagging.

## Prepare a Prerelease

Before creating a tag, confirm:

1. The chosen version is unused and its reviewed source commit is reachable from
   `main`. The repository and exact source commit must be publicly accessible.
2. An active tag ruleset protects `v*` tags against unauthorized creation,
   modification and deletion.
3. The GitHub `release` environment has required reviewers and appropriate
   release-tag deployment restrictions. Ensure an eligible reviewer can approve;
   self-review prevention must not leave a sole maintainer without a reviewer.
4. The trusted publisher can write repository releases and GHCR packages through
   its scoped `GITHUB_TOKEN`. No additional registry PAT is required. The GHCR
   package must be explicitly public; public repository visibility is not enough.
5. Complete the distribution check below, as well as applicable security and
   operational review. No private data or secrets may be present in the source,
   image, logs or exported artifact.

The optional [prerelease helper](../../../scripts/invoke-prerelease.mjs) can
prepare a version-only branch from clean, up-to-date `main` and, after its PR
is merged, check hosted CI and notice inputs before creating a tag:

```sh
node scripts/invoke-prerelease.mjs --action Prepare --version 0.3.0-beta.1
node scripts/invoke-prerelease.mjs --action Tag
```

Run the commands separately: review and merge the prepared branch before
switching back to updated `main` for tagging. Both actions require confirmation;
the helper does not approve publication or bypass tag protection. A failed
push may leave a local tag; inspect it and the remote before proceeding.

Update the single version source and lockfile without creating an automatic tag.
For example, **only if this version is unused**:

```sh
npm --prefix app/web version 0.1.0-beta.3 --no-git-tag-version --ignore-scripts
```

Review the version diff, commit it, push it to `main` and confirm verification of
the selected source. Then, from that exact clean commit, create and push its
matching annotated tag:

```sh
git tag -a v0.1.0-beta.3 -m "POCKET MONkEY 0.1.0-beta.3"
git push origin v0.1.0-beta.3
```

The application/image version has no `v`; the Git tag does. Select a fresh
version rather than copying an example over an existing tag. Do not create a
branch for every release. Maintenance branches are for independently supporting
older lines, not an alternative to the current workflow's `main` ancestry check.

## Distribution Check Before Tagging

1. Look at the [dependency graph](https://github.com/eG-dev/MONkEY/network/dependencies);
   export its SBOM if useful. It is a default-branch snapshot, includes build/test
   tools, and may omit shipped native, runtime, OS and copied assets.
2. Check significant changes to shipped dependencies, assets and image inputs
   against the existing notices. The .NET 11, SQLite and runtime-image changes
   need particular attention for the next release. Update notices when needed.
3. Resolve known missing license/NOTICE material and applicable source obligations
   before tagging. Actions artifacts are downloadable before publication approval,
   so this check also precedes image export. Repeat it if relevant inputs change.

The SBOM is an aid, not a complete list of shipped contents or legal approval.
OS packages may change independently of the source through package repositories.
There is no separate review flag or pre-export approval.

## Review Before Approval

The [GHCR Pre-release workflow](../../../.github/workflows/ghcr-prerelease.yml) runs
in this order:

1. Validate the protected prerelease tag, package version, selected revision and
   ancestry from `main`.
2. Reuse full CI to build once, test the actual image and export `verified-image`.
   Verification has no package/release-write permissions.
3. Prepare generated draft release notes, preserving an existing reviewed draft.
   Show the **Candidate Image Review** summary with version, run, attempt, source
   and a link to this review guidance.
4. Wait for approval on the protected `release` environment before publishing.

Review and edit the draft while publication waits. Include highlights,
limitations, breaking changes, deployment/upgrade instructions and recovery
precautions; generated pull-request summaries alone are not enough.

For manual candidate acceptance, use the run and full source revision in the
summary. Confirm that all jobs in the current attempt's **Verify release
candidate** reusable workflow, including **Build and verify app image**, succeeded,
and download its unexpired, unambiguous `verified-image` artifact from that run.
Check every entry in `SHA256SUMS`, and compare `build-info.json` and `image.json`
with the summary: clean release build, matching version, repository and revision,
and Linux amd64 image labels. Load `verified-image.tar.gz` with `docker load`,
then inspect the loaded image ID and labels against `image.json`. Stop if any
check fails or the artifact cannot be tied to the current attempt.

Run the loaded image by its exact local image ID with registry pulls and builds
disabled, in a separate Docker instance and data volume. Configure a private
HTTPS origin and trusted proxy as described in [Getting Started](../operators/Getting-Started.md);
use synthetic data. Check readiness, authentication and intended changes against
that image and record the run, attempt, artifact, revision, image ID and results.
Do not substitute a source rebuild or registry tag. A rerun or changed artifact
requires fresh review before approving the same run. This is a manual procedure,
not an automated candidate verifier; local review of this procedure remains open.

The `verified-image` Actions artifact contains `verified-image.tar.gz`,
`image.json`, `build-info.json`, `compose.yaml`, `compose.exports.yaml`,
`deployment.json`, `DEPLOYMENT.md` and `SHA256SUMS`. The deployment note is
maintained in [Release Deployment](../operators/Release-Deployment.md). Retention is
seven days. Actions artifacts are
**not private escrow**: people with the repository's Actions-artifact access can
download the candidate before publication approval. Distribution obligations
therefore apply before export, not only after approving GHCR publication.

## Publish the Tested Artifact

After approval, the privileged job checks environment reviewer rules, anonymous
source access and the unpublished draft. It downloads the same run's artifact,
checks its checksums and loaded image identity, and verifies Linux amd64,
version, revision and clean release labels. It does not check out application
source or rebuild the image.

The publisher pushes only the immutable version tag, verifies an anonymous pull
of its exact digest, then attaches deployment assets and publishes the reviewed
GitHub prerelease. It does not advance stable aliases.

The [published release](https://github.com/eG-dev/MONkEY/releases) provides:

- Reviewed release notes with the exact source revision and image digest.
- `deployment.tar.gz`, containing digest-pinned `compose.yaml`, optional
  `compose.exports.yaml` and `DEPLOYMENT.md`.
- `image.json`, `build-info.json`, `release-identity.json` and `SHA256SUMS` for the
  downloadable assets.

Verify checksums before unpacking and retain the installation's exact Compose
project name, data volume and operator settings when upgrading. New bundles use
direct environment settings; already published assets retain their original
format. See [Backup, Restore and Upgrades](../operators/Backup-Restore-and-Upgrades.md).
These JSON records and checksums are not an SBOM or a cryptographic attestation.
Only Linux amd64 is advertised; an exported candidate archive is not an extra
published offline-distribution offering.

## Handle a Failed Attempt

Read the failed job and diagnostics before rerunning. If verification failed,
do not bypass it or approve publication of a replacement local build. If the
first GHCR package is private and anonymous pull fails, make that package public
through GitHub's package settings, then rerun only the failed publishing job
with the retained artifact. The publisher may resume an existing version only
when its image identity matches; different contents are rejected.

Do not move a published tag, reuse its version, replace distributed contents or
delete evidence of a failed run. An expired artifact or required source change
normally calls for a new version and full verification, not a rebuild beneath
an existing image tag. An already published GitHub Release cannot be overwritten
by rerunning this workflow.

For a failed **unpublished** attempt, moving a tag is an exceptional,
explicitly owner-authorized operation only after confirming that no versioned
image, public release or distributed release assets exist. Reconcile stale draft
assets/metadata, retain run history and repeat verification using the approved
tag-protection mechanism; never weaken the ruleset. Follow the exact conditions
in [GitHub delivery](../../ADR/ADR-0006-github-delivery.md#release-identity-and-maintenance).

After beta publication, verify the digest-pinned bundle on the intended HTTPS
host, including storage, restarts, jobs and a complete backup/restore rehearsal.
Successful publishing and anonymous pulls do not prove production readiness.

## Wiki Publication

The [Wiki sources](../Home.md) and [navigation manifest](../navigation.json) live
in the repository. Preview or compare managed files without publishing:

```sh
node scripts/check-wiki.mjs
node scripts/check-docs.mjs
node scripts/wiki.mjs
node scripts/wiki.mjs --check-directory .local/wiki-remote
```

The final command compares against an existing local Wiki clone; clone it with
`git -c core.autocrlf=false clone https://github.com/eG-dev/MONkEY.wiki.git .local/wiki-remote`
to preserve exact bytes. Preview writes only under `.local/wiki-preview`.
The [trusted-main workflow](../../../.github/workflows/wiki-publish.yml) validates
without credentials before its narrowly scoped publication step. It refuses
conflicting edits, missing managed files and unsafe paths; do not broaden
credentials to bypass a refusal.