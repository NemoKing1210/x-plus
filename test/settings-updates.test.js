import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  compareVersions,
  newestVersion,
  RELEASES,
  unseenReleases,
} from '../src/features/settings/updates.js';
import en from '../src/i18n/locales/en.js';

const tabSource = readFileSync(
  new URL('../src/features/settings/tabs/updates.js', import.meta.url),
  'utf8',
);
const panelSource = readFileSync(
  new URL('../src/features/settings/panel.js', import.meta.url),
  'utf8',
);
const css = readFileSync(new URL('../src/styles/settings.css', import.meta.url), 'utf8');

test('versions compare part by part, not as text', () => {
  assert.equal(compareVersions('0.16.10', '0.16.9'), 1);
  assert.equal(compareVersions('0.17.0', '0.16.8'), 1);
  assert.equal(compareVersions('0.9.0', '0.10.0'), -1);
  assert.equal(compareVersions('v0.16.0', '0.16.0'), 0);
  assert.equal(compareVersions('1', '1.0.0'), 0);
});

test('release highlights are newest first', () => {
  for (let i = 1; i < RELEASES.length; i += 1) {
    assert.equal(
      compareVersions(RELEASES[i - 1].version, RELEASES[i].version),
      1,
      `${RELEASES[i - 1].version} should be newer than ${RELEASES[i].version}`,
    );
  }
  assert.equal(newestVersion(), RELEASES.find((release) => !release.upcoming).version);
});

test('a release carries a date, or is flagged as upcoming', () => {
  for (const release of RELEASES) {
    assert.match(release.version, /^\d+\.\d+\.\d+$/);
    assert.ok(release.items.length > 0, `${release.version} has no items`);
    if (release.upcoming) assert.equal(release.date, undefined);
    else assert.match(release.date, /^\d{4}-\d{2}-\d{2}$/);
  }
  assert.equal(RELEASES.filter((release) => release.upcoming).length, 1, 'only the newest block is upcoming');
});

test('a first run treats every released version as new', () => {
  const released = RELEASES.filter((release) => !release.upcoming).length;
  assert.equal(unseenReleases('').length, released);
  assert.equal(unseenReleases(null).length, released);
});

test('only released versions newer than the seen one stay unread', () => {
  assert.equal(unseenReleases(newestVersion()).length, 0);
  assert.equal(unseenReleases('0.16.0').length, 0, 'the upcoming block has not shipped yet');
  assert.deepEqual(
    unseenReleases('0.8.0').map((release) => release.version),
    ['0.16.0', '0.14.0', '0.9.0'],
  );
  assert.equal(
    unseenReleases('0.1.0').length,
    RELEASES.filter((release) => !release.upcoming).length,
  );
});

test('every highlight key exists in English', () => {
  for (const key of ['updates.title', 'updates.new', 'updates.upcoming', 'updates.hint', 'updates.changelog']) {
    assert.ok(key in en, `missing ${key}`);
  }
  for (const release of RELEASES) {
    for (const key of release.items) {
      assert.ok(key in en, `missing ${key}`);
      assert.match(key, /^updates\.v\d+\./);
    }
  }
});

test('opening the tab stores the newest version it listed', () => {
  // The dot is driven by unseenReleases(seen); render() must record the top
  // version, or the dot would come back on every open.
  assert.match(tabSource, /const newest = newestVersion\(\);/);
  assert.match(tabSource, /if \(seenVersion\(\) !== newest\) \{/);
  assert.match(tabSource, /setValue\(UPDATES_SEEN_KEY, newest\)/);
  assert.match(tabSource, /navBadge:\s*\(\)\s*=>\s*\(unseenReleases\(seenVersion\(\)\)/);
});

test('the rail draws the dot on the icon and refreshes it after a tab renders', () => {
  assert.match(panelSource, /function applyNavBadge\(/);
  assert.match(panelSource, /'xp-settings__tab-dot'/);
  assert.match(panelSource, /syncNavBadges\(\);/);
  // Inside the icon, so the compact rail (labels hidden) keeps the dot.
  assert.match(panelSource, /glyph\.appendChild\(dot\)/);
  assert.match(css, /\.xp-settings__tab-dot\s*\{[^}]*background:\s*var\(--xp-accent\)/);
});
