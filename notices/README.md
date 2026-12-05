# Third-Party Dependencies and Notices

[dependency-graph.spdx.json](dependency-graph.spdx.json) is the single
repository snapshot of GitHub's dependency graph. About generates its
searchable package overview from this file. GitHub's graph reflects available
default-branch data; it can include development tools and omit shipped
transitives, runtimes, native code, operating-system packages and copied assets.
The displayed update date is the SBOM export date, not proof of the dependencies
in a particular commit or image.

To refresh the snapshot, export the SBOM from the
[GitHub dependency graph](https://github.com/eG-dev/MONkEY/network/dependencies)
and replace the file, rather than adding another export. Review significant
changes and commit the replacement. Refresh during release preparation and
when appropriate after important dependency changes. Builds validate and
capture this input locally; they do not fetch dependency metadata.

[THIRD-PARTY-NOTICES.txt](../THIRD-PARTY-NOTICES.txt) is the separate local
notices bundle available in About and to source recipients. The original
upstream documents remain under [originals](originals/); the bundle records
their captured provenance. Existing component versions in the bundle describe
the earlier collection, not necessarily the current SBOM. Maintain applicable
license, copyright and NOTICE material when distributions change; preserve
upstream texts and attributions. SBOM license identifiers cannot replace them.

Before tagging, follow the
[distribution check](../docs/wiki/maintainers/Builds-and-Releases.md#distribution-check-before-tagging).
Resolve known missing notices, rights and applicable source or other obligations.
Neither the snapshot nor the bundle establishes legal completeness or release
approval. See [ADR-0020](../docs/ADR/ADR-0020-shipped-component-inventory.md).
