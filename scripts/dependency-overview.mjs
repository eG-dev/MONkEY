import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const sbomPath = 'notices/dependency-graph.spdx.json';

function optionalText(value, label) {
  if (value === undefined || value === null || value === 'NOASSERTION' || value === 'NONE') {
    return null;
  }

  assert(typeof value === 'string' && value.trim() && !/[\r\n\0]/.test(value), `Invalid ${label}.`);
  return value;
}

export function dependencyOverview(inputRoot) {
  const bytes = readFileSync(resolve(inputRoot, sbomPath));
  const sbom = JSON.parse(bytes.toString('utf8'));

  assert.equal(sbom.spdxVersion, 'SPDX-2.3', 'Unsupported SBOM format.');
  assert(
    Array.isArray(sbom.creationInfo?.creators) && sbom.creationInfo.creators.includes('Tool: GitHub.com-Dependency-Graph'),
    'SBOM is not a GitHub dependency-graph export.',
  );
  const created = optionalText(sbom.creationInfo.created, 'SBOM creation date');

  assert(created && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(created) && !Number.isNaN(Date.parse(created)), 'Invalid SBOM creation date.');
  assert(Array.isArray(sbom.packages) && Array.isArray(sbom.relationships), 'Missing SBOM packages or relationships.');
  const described = new Set(
    sbom.relationships
      .filter((relationship) => relationship.spdxElementId === 'SPDXRef-DOCUMENT' && relationship.relationshipType === 'DESCRIBES')
      .map((relationship) => relationship.relatedSpdxElement),
  );

  assert(described.size > 0, 'SBOM does not identify its root package.');
  const ids = new Set();
  const entries = sbom.packages
    .map((component) => {
      const id = optionalText(component.SPDXID, 'package identifier');
      const name = optionalText(component.name, 'package name');

      assert(id && name && !ids.has(id), 'Missing or duplicate SBOM package identifier or name.');
      ids.add(id);
      return {
        id,
        name,
        version: optionalText(component.versionInfo, 'package version'),
        licenseExpression:
          optionalText(component.licenseConcluded, 'package license') ?? optionalText(component.licenseDeclared, 'package license'),
      };
    })
    .filter((component) => !described.has(component.id));

  assert(
    [...described].every((id) => ids.has(id)),
    'SBOM root package is missing.',
  );
  assert(entries.length > 0, 'SBOM has no dependency packages.');
  entries.sort((left, right) =>
    left.name < right.name ? -1 : left.name > right.name ? 1 : left.id < right.id ? -1 : left.id > right.id ? 1 : 0,
  );

  return { bytes, about: { schemaVersion: 1, created, entries } };
}
