# Builds and Releases

This page is the maintainer procedure for public releases of `eG-dev/MONkEY`.
They publish tested Linux amd64 images to `ghcr.io/eg-dev/monkey`.
Stable releases also maintain the major, major.minor and `latest` image aliases;
prereleases do not change them.

Operators should use [Getting Started](../operators/Getting-Started.md) and the
matching release bundle. Contributors should use
[Development and Testing](../contributors/Development-and-Testing.md).

## Verification and Build Identity

[CI](../../../.github/workflows/ci.yml) owns repository checks, application builds
and production-image verification. The E2E scope and branch-protection checks are
documented in [Development and Testing](../contributors/Development-and-Testing.md#coverage-and-ci-gates).
Routine local builds and tests do not replace the artifact produced and retained
by release verification.

The application version comes from
[app/web/package.json](../../../app/web/package.json); both version fields in its
lockfile must match. Use the maintained wrapper for local image checks:

```sh
npm --prefix app/web run build:image
```

The wrapper prepares build metadata and local notices, builds
`pocket-monkey:local`, and detects input drift. Release identity must be clean and
match the selected tag, version, source revision, repository URL and Linux amd64
image labels. See the [build identity
decision](../../ADR/ADR-0019-build-identity-and-about-assets.md).

## Prepare a Release

Before tagging, confirm:

1. The version is unused and the reviewed source is on `main`, clean and publicly
   accessible at the exact commit.
2. One active `refs/tags/v*` ruleset without exclusions protects creation,
   modification and deletion. The workflow checks these rules before verification.
3. The `release` environment requires eligible reviewers and restricts deployment
   to protected release tags, with bypass disabled or explicitly controlled.
   Verify tag creation, modification, deletion and ruleset bypass permissions.
   Configure an approval path that works for the maintainer count.
4. The trusted workflow can write GitHub Releases and GHCR packages. The GHCR
   package must be explicitly public; public repository visibility is insufficient.
5. The [distribution check](#distribution-check-before-tagging), security review
   and operational review are complete. Source, image, logs and artifacts must
   contain no private data or secrets.

The **Prepare and tag version** workflow offers two separately dispatched actions
on `main`:

1. Select **Prepare**, enter the exact SemVer without `v` or build metadata, and confirm with
   `prepare-<version>`. It creates a version-only branch and pull request. Review
   the PR and approve its Actions runs if GitHub requires approval for a PR created
   by `GITHUB_TOKEN`. Merge only after required checks pass.
2. Complete the distribution, security and operational reviews above, and wait
   for successful `main` CI on the merged commit. Select **Tag**, enter the same
   version and confirm with `v<version>`. The workflow validates CI and the
   committed SBOM and notice inputs before creating an annotated tag at that
   exact current `main` commit.

The GitHub App's tag push starts the release workflow automatically; do not
dispatch it again. Neither action approves publishing or moves an existing tag.

To enable the workflow, allow GitHub Actions to create pull requests in repository
settings. Install a dedicated GitHub App on this repository with **Contents: read
and write** and **Actions: read**. Add the app as an authorized bypass actor to
the protected `v*` tag ruleset; this also permits the app to modify or delete
matching tags, so restrict and audit its use. Configure a protected `release-tag`
environment restricted to `main`, with required reviewers, environment variable
`RELEASE_APP_ID`, and environment secret `RELEASE_APP_PRIVATE_KEY`. Keep the app
private key outside the repository. The existing protected `release` environment
and publication approval remain separate.

If PR creation fails after the branch is pushed, inspect the run and open a PR
for that branch manually. If tagging succeeds but the release run does not
start, inspect Actions and manually dispatch the release workflow on the
existing tag; do not recreate or move the tag.

The [prerelease helper](../../../scripts/invoke-prerelease.mjs) remains an
alternative for local preparation and tagging:

```sh
node scripts/invoke-prerelease.mjs --action Prepare --version 0.3.0-beta.1
node scripts/invoke-prerelease.mjs --action Tag
```

Run the actions separately and review the prepared PR before tagging from updated
`main`. The helper requires confirmation and does not approve publication or
bypass tag protection.

For a manual equivalent, update only the application version:

```sh
npm --prefix app/web version 0.1.0-beta.3 --no-git-tag-version --ignore-scripts
```

Review and merge the version change, confirm verification, then tag that exact
clean commit:

```sh
git tag -a v0.1.0-beta.3 -m "POCKET MONkEY 0.1.0-beta.3"
git push origin v0.1.0-beta.3
```

Use a fresh version; the package/image version omits `v` and the Git tag includes
it. Do not create routine release branches. Follow
[GitHub delivery](../../ADR/ADR-0006-github-delivery.md) for maintenance and
immutable-release rules.

## Distribution Check Before Tagging

1. Export the [dependency graph](https://github.com/eG-dev/MONkEY/network/dependencies)
   SBOM and replace the single committed snapshot. The default-branch graph includes
   build/test tools and may omit shipped native, runtime, OS and copied assets.
2. Compare significant dependency, asset, runtime and image-input changes with the
   separate notice bundle. Resolve missing license, NOTICE and applicable source
   material before tagging.
3. Repeat the check if relevant inputs change. Actions artifacts are downloadable
   before publication approval, so distribution obligations apply before export.

Use the [notice maintenance guide](../../../notices/README.md) and
[notice decision](../../ADR/ADR-0020-shipped-component-inventory.md). A dependency
graph, About overview or successful audit is not a complete rights review.

## Review Before Approval

The [GHCR release workflow](../../../.github/workflows/ghcr-prerelease.yml):

1. Validates the protected tag, package version, revision and ancestry from `main`.
2. Reuses full CI to test the actual image, then packages and attests the exact
   verified artifact as `release-bundle-<attempt>`.
3. Prepares or preserves the matching draft release and shows the bundle ID,
   SHA-256, run, attempt and required approval comment.
4. Waits on the protected `release` environment.

Before approval:

1. Review and edit the draft. Add highlights, limitations, breaking changes,
   upgrade instructions and recovery precautions beyond generated PR summaries.
2. Select the exact run, attempt and artifact ID from the summary. Confirm the
   full **Verify release candidate** workflow and **Attest verified release bundle**
   job succeeded. Download that unexpired `release-bundle-<attempt>` artifact.
3. Using GitHub CLI 2.102.0 or later, verify the archive's attestation against
   this repository, the exact release workflow certificate identity, tag and
   source revision. Check the archive SHA-256 against the summary before
   extracting it. Verify every entry in `SHA256SUMS`. Compare `build-info.json`, `image.json` and
   image labels with the summary: clean release build, matching version/revision,
   repository and Linux amd64.
4. Load `verified-image.tar.gz`, inspect the loaded image ID and labels, and
   confirm they match `image.json`.
5. Run that image by exact local image ID, with pulls and builds disabled, in a
   separate Docker instance and volume. Use synthetic data and the documented
   HTTPS setup. Test readiness, authentication and the intended changes.
6. Record the revision, image ID and review result, then enter the summary's
   exact approval comment in the `release` environment review. The publisher
   requires that comment to match the run, attempt, artifact ID and SHA-256.
   Reruns or changed artifacts require fresh review and approval.

For step 3, replace the values with the tag and full source revision from the
summary, and compare the checksum output with its SHA-256:

```sh
RELEASE_TAG='vX.Y.Z'
REVISION='full-source-commit-from-summary'
sha256sum release-bundle.tar
gh attestation verify release-bundle.tar --repo eG-dev/MONkEY \
  --cert-identity "https://github.com/eG-dev/MONkEY/.github/workflows/ghcr-prerelease.yml@refs/tags/$RELEASE_TAG" \
  --source-ref "refs/tags/$RELEASE_TAG" --source-digest "$REVISION" \
  --deny-self-hosted-runners
```

The attested archive also contains `compose.yaml`, `compose.exports.yaml`,
`deployment.json`, `DEPLOYMENT.md` and `SHA256SUMS`; retention is seven days.
The attestation identifies the release workflow and bundle; it does not
independently attest the build job or prove that its source and inputs are safe.
Artifact access is not private escrow, so review distribution obligations before
export. Do not substitute a source rebuild or registry tag. Manual acceptance does
not replace automation or prove real-host production readiness.

## Publish the Tested Artifact

After approval, the privileged job downloads the same artifact by ID, checks the
approval and verifies the archive attestation before extraction. It verifies
checksums and image identity, pushes the immutable version tag, verifies an anonymous
digest pull, attaches the deployment assets and publishes the reviewed release.
It does not rebuild the image. For stable releases, it advances the major,
major.minor and `latest` aliases only when their existing stable image versions
are older; unknown or conflicting alias identities stop publication. Publishing
jobs are serialized to prevent concurrent releases moving aliases backward.
GitHub determines the latest stable release using its legacy version and date
selection; prereleases are never marked latest.

The release contains:

- reviewed notes with source revision and image digest;
- digest-pinned deployment assets and quick reference;
- `image.json`, `build-info.json`, `release-identity.json` and `SHA256SUMS`.

Verify checksums before use and preserve the installed Compose project name,
data volume and configuration during upgrades. The JSON records and checksums are
not an SBOM or cryptographic attestation. Operator procedures belong in
[Backup, Restore and Upgrades](../operators/Backup-Restore-and-Upgrades.md).

## Handle a Failed Attempt

- Read diagnostics before rerunning. Never bypass failed verification or approve a
  replacement local build.
- If the first GHCR package is private and anonymous pull fails, make that package
  public and rerun the entire workflow. Review and approve the new bundle;
  publishing-only reruns are rejected because their attempt was not reviewed.
- Do not move a published tag, reuse a version, replace distributed contents or
  delete evidence. An expired artifact or source change normally requires a new
  version and full verification.
- A failed unpublished attempt may move its tag only under the explicit
  owner-authorized exception in [GitHub
  delivery](../../ADR/ADR-0006-github-delivery.md#release-identity-and-maintenance).
  First confirm no versioned GHCR image, public release or distributed assets
  exist. Reconcile stale draft metadata, retain run history and keep tag
  protection. Merge the required workflow changes into `main` and verify the
  new commit before moving the tag with an authorized ruleset bypass.

After publication, rehearse the digest-pinned bundle on the intended HTTPS host,
including persistent storage, restarts, jobs and complete backup/restore. A
successful publish and anonymous pull still do not establish production readiness.

## Wiki Publication

[Wiki sources](../Home.md) and the [navigation manifest](../navigation.json) are
authoritative in this repository. Preview and validate them with:

```sh
node scripts/check-wiki.mjs
node scripts/check-docs.mjs
node scripts/wiki.mjs
node scripts/wiki.mjs --check-directory .local/wiki-remote
```

The final command compares an existing local Wiki clone:

```sh
git -c core.autocrlf=false clone https://github.com/eG-dev/MONkEY.wiki.git .local/wiki-remote
```

Preview output stays under `.local/wiki-preview`. The
[trusted-main workflow](../../../.github/workflows/wiki-publish.yml) validates
without credentials before a narrowly scoped publication step. Do not broaden its
credentials to bypass conflicting edits, missing managed files or unsafe paths.
