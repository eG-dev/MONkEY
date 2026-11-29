# Third-Party Notices

POCKET MONkEY keeps a curated About list and accompanying third-party notices.
GitHub's [dependency graph](https://github.com/eG-dev/MONkEY/network/dependencies)
and its exportable SBOM are the dependency overview, not a complete list of
shipped image contents. They include development dependencies and may omit native
components, runtimes, operating-system packages and copied assets.

Before tagging a release, follow the short
[distribution check](../docs/wiki/maintainers/Builds-and-Releases.md#distribution-check-before-tagging).
Keep applicable license, copyright and NOTICE material with the distribution;
resolve known missing material and applicable source obligations before export.
The SBOM alone does not provide those texts or establish distribution rights.

## Maintained Inputs

- [catalog.json](catalog.json) maps curated components and About entries to
  their applicable original documents, versions and evidence.
- [originals](originals/) contains unmodified upstream license and notice texts
  with their provenance and hashes recorded in the catalog.
- [THIRD-PARTY-NOTICES.txt](../THIRD-PARTY-NOTICES.txt) is generated from those
  inputs and committed for source recipients. Do not edit it by hand.

The curated collection is not an exhaustive dependency inventory. The owner's
project artwork, logo and favicon are first-party assets. The SQLite engine's
public-domain status is separate from the terms of its provider and bindings.

## Updating Notices

For an assisted update, invoke the
[third-party-notices skill](../.github/skills/third-party-notices/SKILL.md);
it asks for the current GitHub dependency-graph SBOM.

When a cataloged component or its supplied legal material changes:

1. Update its exact version and evidence in the catalog. Check the matching
   package or upstream release for applicable license, copyright and NOTICE
   material; preserve original text and provenance when adding or changing it.
2. Reuse an existing original within the same major series unless terms changed
   or the material is inconsistent. A shared license does not replace a
   component-specific notice.
3. Regenerate and verify the combined document:

   ```sh
   npm --prefix app/web run assemble:notices
   node app/web/scripts/assemble-notices.mjs --check
   npm --prefix app/web run check:about
   ```

4. Review the catalog, originals and generated document together, and commit
   the applicable changes. Update them with the dependency change when practical.

Ordinary development builds use the maintained inputs without enforcing version
evidence or document hashes. Release builds and the prerelease helper enforce
those consistency checks, completed curated coverage and resolved mapped
components. These checks protect the maintained output; they do not prove that
the graph or notices cover every shipped component.

See [ADR-0020](../docs/ADR/ADR-0020-shipped-component-inventory.md) for the
notice and dependency-reporting decision.
