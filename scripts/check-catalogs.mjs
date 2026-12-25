import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../tests/e2e/package.json', import.meta.url));
const { JSDOM } = require('jsdom');
const resources = new URL('../app/PocketMonkey.Host/Components/Localization/', import.meta.url);

function catalog(file) {
  const xml = readFileSync(new URL(file, resources), 'utf8');
  const { document } = new JSDOM(xml, { contentType: 'text/xml' }).window;
  const keys = new Map();

  for (const entry of document.querySelectorAll('root > data')) {
    const key = entry.getAttribute('name');
    const value = entry.querySelector('value')?.textContent.trim();

    assert(key && value && !keys.has(key), file + ' has an empty or duplicate entry (' + key + ')');

    const placeholders = value.match(/\{\w+\}/g) ?? [];

    assert(!/[{}]/.test(value.replace(/\{\w+\}/g, '')), file + ' has invalid placeholders in ' + key);
    keys.set(key, placeholders.sort());
  }

  assert(keys.size > 0, file + ' has no entries');

  return keys;
}

assert.deepEqual(catalog('DisplayText.de.resx'), catalog('DisplayText.resx'));
