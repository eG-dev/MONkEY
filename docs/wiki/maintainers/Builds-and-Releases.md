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
[Directory.Build.props](../../../Directory.Build.props). `VersionPrefix` holds
the numeric version and the optional `VersionSuffix` identifies a prerelease.
From the repository root, build a local image with the repository tools.

```sh
dotnet run --project tools/PocketMonkey.Tools -- build-image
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

Use the [local release helper](../../../tools/PocketMonkey.Tools/Build/Prerelease.cs) for both
stable and prerelease versions. It requires a clean `main` checkout matching
`origin/main` and Git credentials authorized to push the version branch and
create protected tags.

```sh
dotnet run --project tools/PocketMonkey.Tools -- prerelease --action Prepare --version 1.1.0
dotnet run --project tools/PocketMonkey.Tools -- prerelease --action Tag
```

1. Run **Prepare** with the exact version, without `v` or build metadata. Confirm
   the prompt, open a pull request for the pushed version-only branch, and merge
   it after review and required checks.
2. Complete the distribution, security and operational reviews above. Update the
   local `main` checkout to the merged commit and wait for its successful `main`
   CI. Run **Tag** and confirm the prompt. The helper validates CI and committed
   SBOM and notice inputs before creating and pushing an annotated tag.

The tag push starts the release workflow automatically; do not dispatch it again.
Neither action approves publication or moves an existing tag. If the run does not
start, inspect Actions and manually dispatch it on the existing tag; do not
recreate or move the tag. If the push is rejected by tag protection, an authorized
maintainer must use the existing ruleset's permitted path; do not weaken the
ruleset. Any authorized bypass may also permit modification or deletion, so
restrict and audit its use. A rejected push can leave the annotated tag locally;
after resolving authorization, verify that it still points to the reviewed commit
and push that same tag rather than recreating it.

For a manual equivalent, update only `VersionPrefix` and the optional
`VersionSuffix` in `Directory.Build.props`. Remove the suffix for stable releases.
Verify the version before committing it.

```sh
dotnet run --project tools/PocketMonkey.Tools -- version
```

Review and merge the version change. Confirm the same successful `main` CI,
SBOM and notice checks and other release gates before tagging that exact clean
commit:

```sh
git tag -a v1.1.0 -m "POCKET MONkEY 1.1.0"
git push origin v1.1.0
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

The [GHCR release workflow](../../../.github/workflows/ghcr-release.yml):

1. Validates the protected tag, package version, revision and ancestry from `main`.
2. Reuses full CI to test the actual image, then packages and attests the exact
   verified artifact as `release-bundle-<attempt>`.
3. Prepares or preserves the matching draft release and shows the bundle ID,
   SHA-256, run and attempt.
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
6. Record the revision, image ID and review result, then approve the `release`
   environment for that run. The comment is optional free text; it does not
   prove which artifact was reviewed. Reruns or changed artifacts require fresh
   review and approval.

For step 3, replace the values with the tag and full source revision from the
summary, and compare the checksum output with its SHA-256:

```sh
RELEASE_TAG='vX.Y.Z'
REVISION='full-source-commit-from-summary'
sha256sum release-bundle.tar
gh attestation verify release-bundle.tar --repo eG-dev/MONkEY \
  --cert-identity "https://github.com/eG-dev/MONkEY/.github/workflows/ghcr-release.yml@refs/tags/$RELEASE_TAG" \
  --source-ref "refs/tags/$RELEASE_TAG" --source-digest "$REVISION" \
  --deny-self-hosted-runners
```

For an older run, use the workflow filename recorded by that run and its tagged
source instead; runs using `ghcr-prerelease.yml` retain that attestation identity.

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
- If anonymous source verification fails, inspect GitHub's response for rate
  limits or access errors. Confirm the exact source commit is publicly accessible
  and resolve the error before rerunning the entire workflow.
- Rerun the entire workflow after a failed attempt and review its new bundle.
  A publishing-only rerun cannot reuse the old bundle.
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

### Retag an unpublished failed attempt

Only with the owner's explicit authorization, use a clean, up-to-date `main`
checkout with the original annotated tag present locally and on `origin`.
Keep the same application version. Provide `GH_TOKEN` or `GITHUB_TOKEN` through
the environment for GitHub API reads (Actions, release drafts and GHCR package
versions; use an account with repository push access and `read:packages`).
Git uses its own credentials for the protected tag update.

```sh
dotnet run --project tools/PocketMonkey.Tools -- prerelease --action Retag
```

The helper checks the latest main CI and failed release revision, rejects
active or successful release runs, published releases, draft assets and an
existing GHCR version. API errors stop the operation. Review any draft,
remove stale unpublished attachments and refresh its notes before confirming.
The helper never deletes assets or edits drafts. Confirm separately that no
assets were distributed outside GitHub and the version was never published.
Type the displayed confirmation including both full commit IDs.

The helper repeats the checks and pushes an annotated replacement with a lease
on the original tag object. It updates the local tag only after the push
succeeds. Check that the tag push started full release verification for the
new commit. Retain the old run and review the new bundle before approval.

After publication, rehearse the digest-pinned bundle on the intended HTTPS host,
including persistent storage, restarts, jobs and complete backup/restore. A
successful publish and anonymous pull still do not establish production readiness.

## Demo Publication

Select **GitHub Actions** as the source in **Settings → Pages**. The
[demo workflow](../../../.github/workflows/demo-pages.yml) runs on relevant
changes to main or by manual dispatch. Only the deploy job on the original
repository's main branch gets Pages and OIDC write permissions. No application
server, database or release image is involved.

Run `dotnet run --file scripts/BuildDemo.cs` at the repository root with a
fresh output directory (move a previous `.local/pages` aside). Open
`.local/pages/index.html` for a local preview. To test caching, serve the
output over HTTP. Asset URLs include the commit SHA (a fresh ID locally).
Each demo view checks the deployed revision without using the browser cache
and reopens stale HTML with a versioned URL, preserving query and fragment.

## Wiki Publication

[Wiki sources](../Home.md) and the [navigation manifest](../navigation.json) are
authoritative in this repository. Preview and validate them with:

```sh
dotnet run --project tools/PocketMonkey.Tools -- check-wiki
dotnet run --project tools/PocketMonkey.Tools -- check-docs
dotnet run --project tools/PocketMonkey.Tools -- wiki
dotnet run --project tools/PocketMonkey.Tools -- wiki --check-directory .local/wiki-remote
```

The final command compares an existing local Wiki clone:

```sh
git -c core.autocrlf=false clone https://github.com/eG-dev/MONkEY.wiki.git .local/wiki-remote
```

Preview output stays under `.local/wiki-preview`. The
[trusted-main workflow](../../../.github/workflows/wiki-publish.yml) validates
without credentials before a narrowly scoped publication step. Do not broaden its
credentials to bypass conflicting edits, missing managed files or unsafe paths.
