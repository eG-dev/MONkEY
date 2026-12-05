# ADR-0020 Third-Party Dependency Overview and Notices

_Creation date_: 2026-10-18

_Updated_: 2026-12-05

## Context

Recipients need information about third-party dependencies and applicable
license, copyright and NOTICE material. Maintaining a separate curated catalog
of component versions, document mappings and evidence duplicates dependency
reporting and requires disproportionate routine maintenance.

GitHub provides an exportable dependency-graph SBOM with package identities,
versions and available license metadata. It is an accessible snapshot, not an
inventory of the distribution: it can include development tools and omit
transitive dependencies, runtimes, native code, operating-system packages and
copied assets. Its metadata does not necessarily include complete license texts,
copyright notices or other material required for distribution.

## Decision

- Keep a GitHub dependency-graph SBOM in the repository as the source for a
  generated, searchable third-party dependency overview in About. Show available
  package identities, versions, license information and the snapshot date.
  Do not present it as a verified list of shipped components or represent
  missing or unknown metadata as reviewed or complete.
- Refresh the snapshot during release preparation and when appropriate after
  significant dependency changes. GitHub's graph reflects its available
  default-branch data; an export does not by itself establish the dependencies
  of an arbitrary commit or image. Keep the snapshot and generated output local;
  ordinary builds and the running application must not fetch registry data.
- Retain existing local third-party license, copyright and NOTICE material
  in one local notices bundle, separately accessible from the SBOM-derived
  overview in About and without relying on external links. Maintain applicable
  material as dependencies and distributions change; an SBOM license identifier
  is not a replacement for the original text or component-specific attribution.
- Do not require a separately curated About entry, version-evidence record or
  document mapping for every dependency. Do not equate generation of the
  overview or retained notices with a complete inventory, legal review or
  permission to distribute.
- Before release, review significant changes to dependencies, assets, runtimes
  and image inputs, and resolve known missing notices, rights and applicable
  source or other distribution obligations. Preserve applicable upstream
  material supplied with the distribution. Source publication and distributed
  images have their own applicable obligations; accepting a simplified overview
  does not waive them.

This complements [build identity and About assets](ADR-0019-build-identity-and-about-assets.md)
and [GitHub delivery](ADR-0006-github-delivery.md). Maintainer procedures belong
in the [notice guide](../../notices/README.md) and
[build and release guide](../wiki/maintainers/Builds-and-Releases.md).

## Alternatives

- A manually curated catalog with component-to-document mappings offers more
  control over the presentation and evidence, but duplicates the dependency
  graph and creates ongoing bookkeeping.
- A complete automated distribution inventory and license scan would provide
  additional evidence, but would add tooling and still require judgment about
  obligations. The GitHub SBOM is preferred as a proportionate overview.
- External package links or SBOM license identifiers alone do not retain
  applicable license, copyright and NOTICE material for recipients.

## Change History

- 2026-12-05: Replaced the curated catalog decision with a committed GitHub
  SBOM-derived About overview to reduce routine maintenance; retained separate
  local notices and distribution review. Earlier decisions are preserved in Git.
