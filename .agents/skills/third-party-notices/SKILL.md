---
name: third-party-notices
description: "On request, refresh POCKET MONkEY's GitHub SBOM snapshot or maintain its separate third-party notice material."
---

# Third-Party Dependency and Notice Maintenance

Use this workflow when asked to refresh the dependency overview or maintain
third-party notice material. Review-only requests do not change files.

1. Read [ADR-0020](../../../docs/ADR/ADR-0020-shipped-component-inventory.md)
   and the [notice guide](../../../notices/README.md).
2. The single committed [SBOM](../../../notices/dependency-graph.spdx.json) is
   the About overview input. If a refresh is requested, ask for a current GitHub
   dependency-graph export unless the user has already supplied one; replace
   the existing file rather than adding snapshots. Do not infer that the graph
   exactly describes a commit or distribution.
3. Keep the separate [notice bundle](../../../THIRD-PARTY-NOTICES.txt) and
   applicable original texts for recipients. For changed material, use the
   matching upstream version as evidence and preserve applicable license,
   copyright and NOTICE texts. Record missing or conflicting information for
   human review; do not infer rights or completeness from SBOM identifiers.
4. Run `dotnet run --project tools/PocketMonkey.Tools -- check-about` and review the diff. The About
   build generates its local overview from the committed snapshot. Report
   unresolved findings; leave commits, pushes and release actions to the user
   unless explicitly requested.
