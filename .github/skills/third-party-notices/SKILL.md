---
name: third-party-notices
description: "On request, maintain POCKET MONkEY's curated third-party catalog and notices after dependency, runtime or asset changes, using lockfiles and a user-provided GitHub dependency-graph SBOM."
---

# Third-Party Notice Maintenance

Use this workflow when asked to check or update the curated catalog. It is
on demand; do not create an automated workflow or a separate PR for it. If the
request is review-only, report findings without changing files.

## Identify Changes

1. Always ask the user to provide the current GitHub dependency-graph SBOM,
   even if an earlier export is available, and wait for their response. If
   they cannot provide one, ask whether to continue without it or stop.
2. Read [ADR-0020](../../../docs/ADR/ADR-0020-shipped-component-inventory.md)
   and the [notice guide](../../../notices/README.md). Inspect the relevant
   changes, [catalog](../../../notices/catalog.json), existing originals and
   the evidence referenced by affected components.
3. Use the catalog's npm or NuGet lockfile evidence for exact package versions
   in the current source. For runtime, native and asset entries, inspect the
   recorded files and the relevant runtime or upstream version evidence; a file
   hash alone does not establish a version.
4. If an SBOM is supplied, use its package URLs, versions and license metadata
   as supporting evidence. Check its source and freshness against the change;
   GitHub's graph is a default-branch snapshot and may include build-only
   packages or omit shipped components. An absent package is not evidence that
   it is absent from the image. Report ambiguous matches or version conflicts.

## Update and Verify

1. Update affected catalog entries from verified evidence, including version,
   PURL, version evidence and upstream references where applicable. Do not guess
   versions, URLs, licenses, mappings or provenance. Keep the existing curated
   scope; do not add every SBOM dependency to About.
2. Check applicable supplied license, copyright and NOTICE material for changed
   components. Reuse an existing original within the same major series unless
   terms changed or evidence conflicts; inspect new major versions or known
   changes. Preserve original texts byte-for-byte, with their actual source,
   revision and SHA-256. Do not claim a license review or mark an unresolved
   component reviewed without evidence. Report missing or conflicting material
   for human review.
3. After updating inputs, run from the repository root:

   ```sh
   npm --prefix app/web run assemble:notices
   node app/web/scripts/assemble-notices.mjs --check
   npm --prefix app/web run check:about
   ```

   The assembler generates the committed
   [THIRD-PARTY-NOTICES.txt](../../../THIRD-PARTY-NOTICES.txt); do not edit it
   by hand. Do not bypass failed checks or silently replace unrelated originals.
4. Review the diff and report changed components, checks run, unresolved issues
   and any missing evidence. If a check cannot pass, report why. Do not claim
   that the SBOM or generated notices prove complete coverage or release
   approval. Leave commits, pushes and release actions to the user unless
   explicitly requested.
