import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUPPORTED_LOCALES } from '../../src/i18n/meta.js';

const siteRoot = fileURLToPath(new URL('..', import.meta.url));
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const out = join(siteRoot, '_site');

const decodeEntities = (value) =>
  value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

const read = (path) => readFileSync(path, 'utf8');
const localeJson = (code) =>
  JSON.parse(read(join(siteRoot, 'src', 'locales', `${code}.json`)));

before(() => {
  execSync('npm run build', { cwd: siteRoot, stdio: 'pipe' });
});

test('build produces a landing page per locale', () => {
  for (const code of SUPPORTED_LOCALES) {
    const html = read(join(out, code, 'index.html'));
    const copy = localeJson(code);
    assert.match(html, new RegExp(`<html lang="${code}"`));
    assert.ok(html.includes('https://raw.githubusercontent.com/NemoKing1210/x-plus/main/x-plus.user.js'));
    assert.ok(decodeEntities(html).includes(copy.landing.hero.title));
    for (const card of Object.values(copy.landing.features.cards)) {
      assert.ok(html.includes(`/x-plus/${code}/docs/#${card.anchor}`));
    }
  }
});

test('root page redirects by browser language', () => {
  const html = read(join(out, 'index.html'));
  assert.ok(html.includes('location.replace'));
  assert.ok(html.includes('"zh-cn":"zh"'));
  assert.ok(html.includes("'./en/'") || html.includes('"./en/"'));
  assert.ok(html.includes('<noscript>'));
});

test('404 links to every language', () => {
  const html = read(join(out, '404.html'));
  for (const code of SUPPORTED_LOCALES) {
    assert.ok(html.includes(`/x-plus/${code}/`));
  }
});

test('static assets and screenshots are present', () => {
  for (const file of ['styles.css', 'site.js', 'favicon.svg']) {
    assert.ok(existsSync(join(out, 'assets', file)), file);
  }
  for (const file of [
    'settings-panel.png',
    'translation.png',
    'media-download.png',
    'shorts.png',
    'filtering.png',
    'appearance.png',
  ]) {
    assert.ok(existsSync(join(out, 'assets', 'screenshots', file)), file);
  }
});
