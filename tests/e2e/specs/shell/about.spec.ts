import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

import { test, expect, bootstrapManager, credentials, docker } from '../../fixtures';

test.use({ ignoreHTTPSErrors: true });

test('image metadata, licenses and dependency inventory match the build inputs @api', async ({ request, instance }) => {
  const metadataResponse = await request.get('/about/build-info.json');

  expect(metadataResponse.status()).toBe(200);

  const metadata: Record<string, unknown> = await metadataResponse.json();
  const labels: Record<string, string> = JSON.parse(docker('inspect', instance.container, '--format', '{{json .Config.Labels}}'));
  const manifest: Record<string, unknown> = JSON.parse(readFileSync(resolve(__dirname, '../../../../package.json'), 'utf8'));

  expect(metadata['schemaVersion']).toBe(1);
  expect(metadata['version']).toBe(manifest['version']);
  expect(metadata['version']).toBe(labels['org.opencontainers.image.version']);
  expect(metadata['revision'] ?? 'unavailable').toBe(labels['org.opencontainers.image.revision']);
  expect(metadata['kind']).toBe(labels['org.pocketmonkey.build.kind']);
  expect(String(metadata['dirty'])).toBe(labels['org.pocketmonkey.build.dirty']);
  expect(metadata['repositoryUrl'] ?? '').toBe(labels['org.opencontainers.image.source']);

  const notices = (await (await request.get('/about/third-party.json')).json()) as {
    created: string;
    entries: { id: string }[];
  };
  const sbom: {
    creationInfo: { created: string };
    packages: { SPDXID: string; name: string }[];
    relationships: { spdxElementId: string; relationshipType: string; relatedSpdxElement: string }[];
  } = JSON.parse(readFileSync(resolve(__dirname, '../../../../notices/dependency-graph.spdx.json'), 'utf8'));
  const rootIds = new Set(
    sbom.relationships
      .filter((relationship) => relationship.spdxElementId === 'SPDXRef-DOCUMENT' && relationship.relationshipType === 'DESCRIBES')
      .map((relationship) => relationship.relatedSpdxElement),
  );

  expect(notices.created).toBe(sbom.creationInfo.created);
  expect(notices.entries.map((entry) => entry.id).sort()).toEqual(
    sbom.packages
      .filter((entry) => !rootIds.has(entry.SPDXID))
      .map((entry) => entry.SPDXID)
      .sort(),
  );

  const bundle = await request.get('/licenses/THIRD-PARTY-NOTICES.txt');

  expect(await bundle.body()).toEqual(readFileSync(resolve(__dirname, '../../../../THIRD-PARTY-NOTICES.txt')));

  const license = readFileSync(resolve(__dirname, '../../../../LICENSE'), 'utf8');

  expect(metadata['licenseSha256']).toBe(createHash('sha256').update(license).digest('hex'));
  const licenseFile = await request.get('/licenses/AGPL-3.0-only.txt');

  expect(licenseFile.status()).toBe(200);
  expect(await licenseFile.text()).toBe(license);
});

test('public About preserves sign-in values, supports keyboard tabs, and displays the canonical license', async ({
  page,
  instance,
  isMobile,
}) => {
  bootstrapManager(instance);
  const errors: string[] = [];
  const external: string[] = [];
  const unfinished = credentials('unfinished');

  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) => {
    if (new URL(route.request().url()).origin !== instance.origin) {
      external.push(route.request().url());
      return route.abort();
    }

    return route.continue();
  });

  if (isMobile) {
    await page.setViewportSize({ width: 320, height: 740 });
  }

  await page.goto('/');
  const metadata = await (await page.request.get('/about/build-info.json')).json();
  await expect(page.locator('#login-version')).toHaveText(`Version ${metadata['version']}`);

  const firstRender = await page.request.get('/');

  expect(await firstRender.text()).toContain(`Version ${metadata['version']}`);
  await expect(page.locator('#login-about')).toBeEnabled();
  await expect(page.locator('#login-about')).toHaveAccessibleName('About');
  await page.locator('#login-username').fill(unfinished.username);
  await page.locator('#login-password').fill(unfinished.password);
  await page.locator('#login-about').click();

  const dialog = page.locator('#about-dialog');

  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveRole('dialog');
  await expect(dialog).toHaveAccessibleName('About');
  await expect(page.locator('#about-version')).toHaveText(`Version ${metadata['version']}`);

  if (typeof metadata['revision'] === 'string') {
    await expect(page.locator('#about-revision')).toContainText(metadata['revision']);
    await expect(page.locator('#about-revision')).toContainText(metadata['kind'] === 'release' ? 'Release' : 'Development build');

    if (metadata['dirty'] === true) {
      await expect(page.locator('#about-revision')).toContainText('uncommitted changes');
      expect(metadata['sourceUrl']).toBeNull();
    }
  } else {
    await expect(page.locator('#about-revision')).toHaveText('Source revision unavailable in this build.');
  }
  await expect(page.locator('#about-dialog-close')).toBeFocused();
  await expect(page.locator('#about-tab-overview')).toHaveAccessibleName('Overview');
  await expect(page.locator('#about-tab-license')).toHaveAccessibleName('Project license');
  await expect(page.locator('#about-tab-notices')).toHaveAccessibleName('Third-party notices');
  await expect(page.locator('#about-tab-legal')).toHaveAccessibleName('Legal information');
  await expect(page.locator('#about-tab-overview')).toHaveAttribute('aria-selected', 'true');
  for (const [selector, key] of [
    ['#about-github', 'repositoryUrl'],
    ['#about-source', 'sourceUrl'],
  ]) {
    if (typeof metadata[key] === 'string') {
      await expect(page.locator(selector)).toHaveAttribute('href', metadata[key]);
    } else {
      await expect(page.locator(selector)).toHaveAttribute('aria-disabled', 'true');
    }
  }
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(
    await page.locator('#about-product-title').evaluate((element) => {
      const image = element.previousElementSibling as HTMLImageElement;

      return image.complete && image.naturalWidth > 0;
    }),
  ).toBe(true);

  await page.locator('#login-username').evaluate((element) => element.focus());

  await expect(page.locator('#about-dialog-close')).toBeFocused();
  expect(await dialog.evaluate((element) => element.matches(':modal'))).toBe(true);

  await page.locator('#about-tab-overview').focus();
  await page.keyboard.press('End');

  await expect(page.locator('#about-tab-legal')).toBeFocused();
  await expect(page.locator('#about-panel-legal')).toBeVisible();
  await expect(page.locator('#about-operator-title')).toHaveText('Operator responsibilities');
  await expect(page.locator('#about-warranty-title')).toHaveText('Warranty and liability');
  await expect(page.locator('#about-privacy-title')).toHaveText('Privacy information');

  const legalDocument = readFileSync(resolve(__dirname, '../../../../docs/terms/self_hosted_legal_information.md'), 'utf8');
  const acceptedEnglish = legalDocument.match(/## English\r?\n([\s\S]*?)\r?\n## Deutsch/);

  if (!acceptedEnglish) {
    throw new Error('Missing accepted English legal information');
  }

  const acceptedSections = acceptedEnglish[1].split(/^### /m).slice(1);

  for (const [sectionIndex, sectionId] of ['operator', 'warranty', 'privacy'].entries()) {
    const expectedParagraphs = acceptedSections[sectionIndex]
      .trim()
      .split(/\r?\n\r?\n/)
      .slice(1)
      .map((paragraph) => paragraph.replaceAll(String.fromCharCode(96), '').replace(/\s+/g, ' ').trim());
    const paragraphs = page.locator(`#about-${sectionId}-section p`);

    await expect(paragraphs).toHaveText(expectedParagraphs);
  }

  await expect(page.locator('#about-legal-review')).toHaveText(
    'This general software description is not a complete privacy notice for every deployment.',
  );

  await page.locator('#about-privacy-section p').last().scrollIntoViewIfNeeded();

  await expect(dialog.getByRole('tablist')).toBeInViewport();
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);

  await page.keyboard.press('ArrowRight');

  await expect(page.locator('#about-tab-overview')).toBeFocused();

  await page.keyboard.press('ArrowRight');

  await expect(page.locator('#about-tab-license')).toBeFocused();
  await expect(page.locator('#about-panel-license')).toBeVisible();
  await expect(page.locator('#about-license-text')).toBeVisible();
  await expect(page.locator('#about-project-license-toggle')).toHaveCount(0);

  await page.keyboard.press('ArrowRight');

  await expect(page.locator('#about-tab-notices')).toBeFocused();
  await expect(page.locator('#about-panel-notices')).toBeVisible();
  const noticesResponse = await page.request.get('/about/third-party.json');

  expect(noticesResponse.status()).toBe(200);

  const notices: {
    created: string;
    entries: { id: string; name: string; version: string | null; licenseExpression: string | null }[];
  } = await noticesResponse.json();
  await expect(page.locator('#about-snapshot-created')).toHaveText(
    `Updated: ${new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(notices.created))}`,
  );
  await expect(page.locator('#about-inventory-review')).toHaveCount(0);
  await expect(page.locator('#about-notices-file')).toHaveAttribute('href', '/licenses/THIRD-PARTY-NOTICES.txt');

  const known = notices.entries.find((entry) => entry.version && entry.licenseExpression);
  const unknown = notices.entries.find((entry) => entry.licenseExpression === null);

  if (!known || !unknown) {
    throw new Error('SBOM needs representative known and unknown license entries');
  }

  await page.locator('#about-search').fill(known.name.toUpperCase());
  await expect(page.getByTestId(`about-component-${known.id}`)).toContainText(`${known.version} · ${known.licenseExpression}`);
  await page.locator('#about-search').fill(unknown.name);
  await expect(page.getByTestId(`about-component-${unknown.id}`)).toContainText('Unknown license');
  await page.locator('#about-tab-license').click();
  await page.locator('#about-tab-notices').click();
  await expect(page.locator('#about-search')).toHaveValue(unknown.name);
  await page.locator('#about-search').fill('no-such-component');
  await expect(page.locator('#about-no-results')).toHaveText('No matching components.');

  await page.locator('#about-tab-notices').focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');

  await expect(page.locator('#about-tab-license')).toBeFocused();
  await expect(page.locator('#about-panel-license')).toBeVisible();
  await expect(page.locator('#about-license-text')).toBeVisible();

  const license = readFileSync(resolve(__dirname, '../../../../LICENSE'), 'utf8');

  expect(await page.locator('#about-license-text').textContent()).toBe(license);

  await expect(page.locator('#about-license-file')).toHaveAccessibleName('Open full license file');

  await page.locator('#about-license-text').focus();
  await page.keyboard.press('Control+End');
  await expect(page.locator('#about-dialog-close')).toBeInViewport();
  await expect(dialog.getByRole('tablist')).toBeInViewport();

  await page.keyboard.press('Escape');

  await expect(dialog).not.toBeVisible();
  await expect(page.locator('#login-about')).toBeFocused();
  await expect(page.locator('#login-username')).toHaveValue(unfinished.username);
  await expect(page.locator('#login-password')).toHaveValue(unfinished.password);

  await page.locator('#login-about').click();

  await expect(page.locator('#about-tab-overview')).toHaveAttribute('aria-selected', 'true');
  await page.locator('#about-tab-notices').click();
  await expect(page.locator('#about-search')).toHaveValue('');

  await expect(page.getByTestId(`about-component-${known.id}`)).toBeVisible();

  await page.locator('#about-dialog-close').click();

  await expect(dialog).not.toBeVisible();
  await expect(page.locator('#login-about')).toBeFocused();
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});
