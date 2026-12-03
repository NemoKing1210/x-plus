import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUPPORTED_LOCALES } from '../../src/i18n/meta.js';
import { README_SECTIONS } from '../lib/sections.js';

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

test('the quick look gallery is a lightbox with captions over the images', () => {
  for (const code of SUPPORTED_LOCALES) {
    const html = read(join(out, code, 'index.html'));
    const copy = localeJson(code);
    assert.ok(html.includes('class="shot__frame"'), `${code}: framed image`);
    assert.ok(html.includes('class="shot__caption"'), `${code}: caption over the image`);
    assert.ok(html.includes(`data-lightbox-src="/x-plus/assets/screenshots/settings-panel.png"`), `${code}: opens the panel`);
    assert.ok(html.includes('data-lightbox-close'), `${code}: lightbox close`);
    assert.ok(
      html.includes(`data-lightbox-close aria-label="${copy.landing.shots.close}"`),
      `${code}: labeled close button`,
    );
    assert.ok(html.includes(copy.landing.shots.panelCaption), `${code}: caption copy`);
  }
});

test('the feature grid is a bento of tappable cards', () => {
  for (const code of SUPPORTED_LOCALES) {
    const html = read(join(out, code, 'index.html'));
    const copy = localeJson(code);
    assert.ok(html.includes('class="features"'), `${code}: grid`);
    for (const [key, card] of Object.entries(copy.landing.features.cards)) {
      assert.ok(html.includes(`class="feature feature--${key}`), `${code}: ${key} card`);
      assert.ok(
        html.includes(`class="feature__link" href="/x-plus/${code}/docs/#${card.anchor}"`),
        `${code}: ${key} card links to its docs section`,
      );
    }
    assert.ok(html.includes('feature--translation feature--wide'), `${code}: wide lead card`);
    assert.ok(!html.includes('feature--appearance feature--wide'), `${code}: one wide card only`);
  }
});

test('the other Plus scripts render as a directory of rows', () => {
  for (const code of SUPPORTED_LOCALES) {
    const html = read(join(out, code, 'index.html'));
    const copy = localeJson(code);
    assert.ok(html.includes('class="family__panel"'), `${code}: panel`);
    assert.equal((html.match(/class="family__row"/g) || []).length, 5, `${code}: five scripts`);
    for (const [slug, script] of Object.entries(copy.landing.family.scripts)) {
      assert.ok(html.includes(`href="https://github.com/NemoKing1210/${slug}"`), `${code}: ${slug} repo`);
      assert.ok(html.includes(`class="family__name">${script.name}`), `${code}: ${slug} name`);
      assert.ok(html.includes(script.desc), `${code}: ${slug} description`);
      assert.ok(
        html.includes(
          `<img class="family__favicon" src="/x-plus/assets/favicons/${slug.replace('-plus', '')}.png"`,
        ),
        `${code}: ${slug} favicon`,
      );
      assert.ok(
        html.includes(`aria-label="${copy.landing.family.install} ${script.name}"`),
        `${code}: ${slug} labeled install`,
      );
    }
    assert.ok(html.includes('class="family__mark"'), `${code}: script mark`);
  }
});

test('the updates page mirrors the settings tab in every locale', async () => {
  const { RELEASES } = await import('../../src/features/settings/updates.js');
  const { TRANSLATIONS } = await import('../../src/i18n/locales/index.js');
  for (const code of SUPPORTED_LOCALES) {
    const html = read(join(out, code, 'updates', 'index.html'));
    const copy = TRANSLATIONS[code];
    assert.match(html, new RegExp(`<html lang="${code}"`));
    assert.ok(html.includes('class="container updates-page"'), `${code}: page wrapper`);
    assert.ok(html.includes(copy['updates.title']), `${code}: title`);
    assert.ok(html.includes(copy['updates.hint']), `${code}: hint`);
    assert.ok(html.includes('updates.changelog') === false, `${code}: no raw keys`);
    RELEASES.forEach((release, index) => {
      assert.ok(html.includes(`v${release.version}`), `${code}: v${release.version}`);
      for (const key of release.items) {
        assert.ok(html.includes(copy[key]), `${code}: ${key}`);
      }
      if (index === 0) assert.ok(html.includes('updates-release--latest'), `${code}: latest card`);
      if (release.upcoming) assert.ok(html.includes(copy['updates.upcoming']), `${code}: upcoming chip`);
      else assert.ok(html.includes(`datetime="${release.date}"`), `${code}: ${release.version} date`);
    });
    const changelog = html.indexOf(copy['updates.changelog']);
    assert.ok(changelog > 0, `${code}: changelog link`);
    assert.ok(
      html.includes('href="https://github.com/NemoKing1210/x-plus/blob/main/CHANGELOG.md"'),
      `${code}: changelog target`,
    );
  }
});

test('the updates page is reachable from every page and the sitemap', () => {
  for (const code of SUPPORTED_LOCALES) {
    const landing = read(join(out, code, 'index.html'));
    assert.ok(landing.includes(`href="/x-plus/${code}/updates/"`), `${code}: header link`);
    const updates = read(join(out, code, 'updates', 'index.html'));
    assert.ok(
      updates.includes(`<link rel="canonical" href="https://nemoking1210.github.io/x-plus/${code}/updates/">`),
      `${code}: canonical`,
    );
    assert.equal((updates.match(/rel="alternate"/g) || []).length, 9, `${code}: hreflang`);
    assert.ok(updates.includes(`<meta property="og:url" content="https://nemoking1210.github.io/x-plus/${code}/updates/">`));
  }
  const sitemap = read(join(out, 'sitemap.xml'));
  assert.equal((sitemap.match(/<loc>/g) || []).length, 24);
  assert.ok(sitemap.includes('https://nemoking1210.github.io/x-plus/ja/updates/'));
});

test('the header shows the userscript version on every page', () => {
  const version = JSON.parse(read(join(repoRoot, 'package.json'))).version;
  for (const code of SUPPORTED_LOCALES) {
    for (const file of [`${code}/index.html`, `${code}/docs/index.html`]) {
      const html = read(join(out, file));
      assert.ok(html.includes('class="wordmark__version"'), `${file}: version chip`);
      assert.ok(html.includes(`v${version}`), `${file}: version ${version}`);
    }
  }
  const notFound = read(join(out, '404.html'));
  assert.ok(notFound.includes(`v${version}`), '404: version');
});

test('the header collapses into a menu button on small screens', () => {
  for (const code of SUPPORTED_LOCALES) {
    const pages = [
      `${code}/index.html`,
      `${code}/docs/index.html`,
      `${code}/updates/index.html`,
    ];
    for (const file of pages) {
      const html = read(join(out, file));
      const copy = localeJson(code);
      assert.ok(html.includes('data-site-menu'), `${file}: toggle`);
      assert.ok(html.includes('aria-controls="site-nav"'), `${file}: toggle controls the nav`);
      assert.ok(html.includes('aria-expanded="false"'), `${file}: starts closed`);
      assert.ok(html.includes('id="site-nav"'), `${file}: nav id`);
      assert.ok(html.includes(`aria-label="${copy.ui.menu}"`), `${file}: labeled toggle`);
      assert.ok(html.includes(`data-label-close="${copy.ui.menuClose}"`), `${file}: labeled close state`);
    }
  }
  const js = read(join(siteRoot, 'src', 'assets', 'site.js'));
  assert.ok(js.includes('data-site-menu'), 'script wires the toggle');
  assert.ok(js.includes('Escape'), 'script closes on Escape');
  const css = read(join(siteRoot, 'src', 'assets', 'styles.css'));
  assert.ok(/\.site-nav\.is-open\s*\{\s*display:\s*flex/.test(css), 'CSS has an open state');
});

test('the hero pairs the pitch with a framed product shot', () => {
  for (const code of SUPPORTED_LOCALES) {
    const html = read(join(out, code, 'index.html'));
    assert.ok(html.includes('class="hero__content"'), `${code}: copy column`);
    assert.ok(html.includes('class="hero__art"'), `${code}: visual column`);
    assert.ok(/class="hero__shot"[\s\S]*settings-panel\.png/.test(html), `${code}: shot`);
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
  assert.match(html, /^<!doctype html>/i, '404 is a full document');
  assert.match(html, /<html lang="en"/, '404 declares its language');
  assert.ok(/assets\/styles\.css\?v=[a-f0-9]{8}/.test(html), '404 loads the stylesheet');
  assert.ok(html.includes('class="site-header"'), '404 renders the site header');
  assert.ok(html.includes('class="site-footer"'), '404 renders the site footer');
  assert.ok(html.includes('<meta name="robots" content="noindex">'), '404 is not indexed');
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

test('build produces a full docs page per locale', () => {
  for (const code of SUPPORTED_LOCALES) {
    const html = read(join(out, code, 'docs', 'index.html'));
    assert.match(html, new RegExp(`<html lang="${code}"`));
    for (const section of README_SECTIONS) {
      assert.ok(html.includes(`id="${section.id}"`), `${code}: ${section.id}`);
      assert.ok(html.includes(`href="#${section.id}"`), `${code}: toc ${section.id}`);
    }
    assert.ok(!html.includes('raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots'), code);
    const markdown = read(join(repoRoot, code === 'en' ? 'README.md' : `README.${code}.md`));
    const firstH2 = /^## (.+)$/m.exec(markdown)?.[1];
    assert.ok(firstH2, code);
    assert.ok(decodeEntities(html).includes(firstH2), `${code}: ${firstH2}`);
  }
});

test('pages carry canonical, hreflang and social metadata', () => {
  const pages = [];
  for (const code of SUPPORTED_LOCALES) {
    pages.push([`${code}/index.html`, `https://nemoking1210.github.io/x-plus/${code}/`]);
    pages.push([`${code}/docs/index.html`, `https://nemoking1210.github.io/x-plus/${code}/docs/`]);
  }
  for (const [file, url] of pages) {
    const html = read(join(out, file));
    assert.ok(html.includes(`<link rel="canonical" href="${url}">`), file);
    assert.equal((html.match(/rel="alternate"/g) || []).length, 9, file);
    assert.ok(html.includes(`<meta property="og:url" content="${url}">`), file);
    assert.ok(html.includes('assets/screenshots/settings-panel.png'), file);
    assert.ok(/assets\/styles\.css\?v=[a-f0-9]{8}/.test(html), file);
  }
});

test('sitemap and robots point at all localized pages', () => {
  const sitemap = read(join(out, 'sitemap.xml'));
  assert.equal((sitemap.match(/<loc>/g) || []).length, 24);
  assert.ok(sitemap.includes('https://nemoking1210.github.io/x-plus/ja/docs/'));
  const robots = read(join(out, 'robots.txt'));
  assert.ok(robots.includes('Sitemap: https://nemoking1210.github.io/x-plus/sitemap.xml'));
});

test('docs images keep the README alt text', () => {
  for (const code of SUPPORTED_LOCALES) {
    const html = read(join(out, code, 'docs', 'index.html'));
    const markdown = read(join(repoRoot, code === 'en' ? 'README.md' : `README.${code}.md`));
    const alt = /!\[([^\]]+)\]\([^)]*docs\/screenshots\/settings-panel\.png\)/.exec(markdown)?.[1];
    assert.ok(alt, `${code}: README alt text`);
    assert.ok(
      html.includes(`alt="${alt.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`),
      `${code}: docs image alt`,
    );
  }
});

test('docs sidebar offers an accessible, collapsible navigation', () => {
  for (const code of SUPPORTED_LOCALES) {
    const html = read(join(out, code, 'docs', 'index.html'));
    const copy = localeJson(code);
    assert.ok(html.includes('data-docs-toc'), `${code}: data-docs-toc`);
    assert.ok(html.includes('data-docs-progress'), `${code}: progress`);
    assert.ok(html.includes('docs-toc__list'), `${code}: list`);
    assert.ok(html.includes(`aria-label="${copy.ui.onThisPage}"`), `${code}: aria-label`);
    assert.ok(html.includes('aria-controls="docs-toc-list"'), `${code}: toggle`);
  }
});
