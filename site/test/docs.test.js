import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BLOB_BASE, RAW_BASE } from '../lib/config.js';
import { README_SECTIONS } from '../lib/sections.js';
import {
  parseDocs,
  rewriteHref,
  rewriteImage,
  stripGeneratedHeader,
} from '../lib/docs.js';
import { SUPPORTED_LOCALES } from '../../src/i18n/meta.js';

const readme = (code) => {
  const name = code === 'en' ? 'README.md' : `README.${code}.md`;
  return readFileSync(fileURLToPath(new URL(`../../${name}`, import.meta.url)), 'utf8');
};

test('relative links become GitHub blob links', () => {
  assert.equal(
    rewriteHref('docs/ARCHITECTURE.md#verifying-x-selectors', { blobBase: BLOB_BASE }),
    `${BLOB_BASE}/docs/ARCHITECTURE.md#verifying-x-selectors`,
  );
  assert.equal(rewriteHref('LICENSE', { blobBase: BLOB_BASE }), `${BLOB_BASE}/LICENSE`);
  assert.equal(rewriteHref('https://x.com', { blobBase: BLOB_BASE }), 'https://x.com');
  assert.equal(rewriteHref('#install', { blobBase: BLOB_BASE }), '#install');
  assert.equal(rewriteHref('mailto:a@b.c', { blobBase: BLOB_BASE }), 'mailto:a@b.c');
});

test('raw screenshot URLs become local asset URLs', () => {
  assert.equal(
    rewriteImage(`${RAW_BASE}/docs/screenshots/translation.png`, {
      rawBase: RAW_BASE,
      assetBase: '/x-plus/assets/',
    }),
    '/x-plus/assets/screenshots/translation.png',
  );
  assert.equal(
    rewriteImage('https://example.com/a.png', { rawBase: RAW_BASE, assetBase: '/x-plus/assets/' }),
    'https://example.com/a.png',
  );
});

test('generated README header is stripped and required', () => {
  const text = '# X Plus\n\n<!-- xp:readme -->\nbadge\n<!-- /xp:readme -->\n\n## Install\n';
  assert.equal(stripGeneratedHeader(text).includes('<!-- xp:readme -->'), false);
  assert.throws(() => stripGeneratedHeader('# X Plus\n'), /xp:readme/);
});

test('all localized READMEs parse to the same canonical heading ids', () => {
  for (const code of SUPPORTED_LOCALES) {
    const { html, toc } = parseDocs(readme(code), { locale: code, basePath: '/x-plus/' });
    assert.deepEqual(toc.map((section) => section.id), README_SECTIONS.filter((s) => s.level === 2).map((s) => s.id));
    for (const section of README_SECTIONS) {
      assert.ok(html.includes(`id="${section.id}"`), `${code}: ${section.id}`);
    }
    assert.ok(!html.includes(`${RAW_BASE}/docs/screenshots`), code);
    assert.ok(html.includes('/x-plus/assets/screenshots/'), code);
  }
});

test('English heading text must match the section map', () => {
  const markdown = readme('en').replace('## Limitations', '## Limits');
  assert.throws(() => parseDocs(markdown, { locale: 'en' }), /Limits|Limitations/);
});

test('a removed required heading fails the build', () => {
  const markdown = readme('en').replace('### Filtering', '');
  assert.throws(() => parseDocs(markdown, { locale: 'en' }), /heading|Filtering/i);
});
