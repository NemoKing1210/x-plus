import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  clampDockWidth,
  DOCK_COMPACT,
  DOCK_DEFAULT,
  DOCK_FULL,
  DOCK_MAX,
  DOCK_MIN,
  DOCK_PAGE_MIN,
  useFullDock,
} from '../src/features/settings/dock.js';

const css = readFileSync(new URL('../src/styles/settings.css', import.meta.url), 'utf8');
const panelSource = readFileSync(new URL('../src/features/settings/panel.js', import.meta.url), 'utf8');

/** Body of the first rule whose selector block contains `fragment`. */
function ruleBody(fragment) {
  const start = css.indexOf(fragment);
  assert.notEqual(start, -1, `missing rule: ${fragment}`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

test('the panel stays inside its width bounds', () => {
  assert.equal(clampDockWidth(100, 1920), DOCK_MIN);
  assert.equal(clampDockWidth(5000, 1920), DOCK_MAX);
  assert.equal(clampDockWidth(500, 1920), 500);
});

test('a remembered width is kept but never exceeds 60% of the window', () => {
  assert.equal(clampDockWidth(600, 1920), 600);
  assert.equal(clampDockWidth(600, 800), 340);
  assert.equal(clampDockWidth(DOCK_DEFAULT, 1920), DOCK_DEFAULT);
});

test('the page always keeps room next to the panel', () => {
  // The panel is never allowed to overlap the timeline, whatever the window.
  assert.equal(clampDockWidth(DOCK_MAX, 1920), DOCK_MAX);
  assert.equal(clampDockWidth(DOCK_MAX, 1280), 640);
  assert.equal(clampDockWidth(DOCK_MAX, 1000), 384, 'the timeline keeps its 600px');
  assert.equal(clampDockWidth(DOCK_MAX, 900), 340, 'the panel stops at its minimum');
  for (const viewport of [1920, 1440, 1280, 1000]) {
    assert.ok(
      viewport - clampDockWidth(DOCK_MAX, viewport) >= DOCK_PAGE_MIN,
      `room at ${viewport}`,
    );
  }
});

test('a missing or broken width falls back to the default', () => {
  assert.equal(clampDockWidth(undefined, 1920), DOCK_DEFAULT);
  assert.equal(clampDockWidth(null, 1920), DOCK_DEFAULT);
  assert.equal(clampDockWidth('', 1920), DOCK_DEFAULT);
  assert.equal(clampDockWidth('wide', 1920), DOCK_DEFAULT);
});

test('the width is a whole number of pixels', () => {
  assert.equal(clampDockWidth(440.6, 1920), 441);
  assert.equal(clampDockWidth(440.4, 1920), 440);
});

test('an unknown viewport does not shrink the panel', () => {
  assert.equal(clampDockWidth(DOCK_DEFAULT, 0), DOCK_DEFAULT);
  assert.equal(clampDockWidth(DOCK_DEFAULT, undefined), DOCK_DEFAULT);
});

test('the page is pushed only while the panel is docked', () => {
  // The shift lives on html.xp-settings-docked, so closing the rail restores it.
  assert.match(
    css,
    /html\.xp-settings-docked body\s*\{[^}]*padding-right:\s*var\(--xp-settings-dock[^)]*\)\s*!important/,
  );
  assert.doesNotMatch(css, /^body\s*\{[^}]*padding-right/m);
});

test('the panel is a fixed-height rail on the right edge', () => {
  const body = ruleBody('.xp-settings {');
  assert.match(body, /position:\s*(absolute|fixed)/);
  assert.match(body, /right:\s*0/);
  assert.match(body, /box-sizing:\s*border-box/);
  assert.match(body, /width:\s*var\(--xp-settings-panel/);
  assert.match(body, /height:\s*100(d)?vh/);
});

test('the resizer sits on the panel’s left edge', () => {
  const body = ruleBody('.xp-settings-dock__resizer {');
  assert.match(body, /right:\s*calc\(var\(--xp-settings-panel/, 'the handle follows the panel width');
});

test('the panel never becomes an overlay', () => {
  assert.doesNotMatch(css, /\.xp-settings-scrim/);
  assert.doesNotMatch(css, /is-narrow/);
});

test('a narrow window gives the panel the whole viewport', () => {
  // A page sliver next to the rail is unusable, so the panel stops pushing the
  // page and spans the window instead of overlaying it.
  assert.equal(DOCK_FULL, 720);
  assert.equal(useFullDock(719), true);
  assert.equal(useFullDock(720), false);
  assert.equal(useFullDock(1920), false);
  assert.equal(useFullDock(0), false, 'an unknown viewport keeps the docked rail');
  assert.equal(useFullDock(undefined), false);

  const body = ruleBody('.xp-settings-dock.is-full .xp-settings {');
  // 100% of the fixed dock: 100vw would include the page scrollbar and push
  // the panel off the left edge.
  assert.match(body, /width:\s*100%;/);
  assert.doesNotMatch(body, /100vw/);
  assert.match(body, /max-width:\s*none/);
  assert.match(body, /box-shadow:\s*none/);
  assert.match(ruleBody('.xp-settings-dock.is-full .xp-settings-dock__resizer {'), /display:\s*none/);
  assert.match(panelSource, /useFullDock\(layoutWidth\(\)\)/);
  assert.match(panelSource, /toggle\('is-full', full\)/);
  assert.match(panelSource, /full \? 0 : state\.width \+ DOCK_GAP/);
});

test('a narrow panel keeps an icon rail instead of covering the page', () => {
  const body = ruleBody('.xp-settings-dock.is-compact .xp-settings__tabs {');
  assert.match(body, /flex-basis:\s*60px/);
  assert.ok(DOCK_COMPACT > DOCK_MIN);
  // In the full mode the rail was not resized, so the compact check must use
  // the effective (viewport) width, not the remembered one.
  assert.match(panelSource, /const effective = full \? layoutWidth\(\) : state\.width/);
});

test('the search field lives in the panel header', () => {
  assert.match(panelSource, /header\.append\(heading, searchUi\.row, close\)/);
  assert.doesNotMatch(panelSource, /content\.append\(contentHead, searchUi\.row/);
  const body = ruleBody('.xp-settings__search {');
  assert.match(body, /flex:\s*1 1 auto/);
  assert.doesNotMatch(body, /padding:/, 'the header owns the spacing');
  assert.match(css, /\.xp-settings\.is-searching \.xp-settings__content-head\s*\{\s*display:\s*none/);
});

test('the active tab is marked by the sliding pill, not by bold text', () => {
  assert.doesNotMatch(ruleBody('.xp-settings__tab.is-active {'), /font-weight/);
  assert.match(ruleBody('.xp-settings__tab-ink {'), /transition:/);
  assert.match(panelSource, /strip\.appendChild\(ink\)/);
  assert.match(panelSource, /function moveInk\(\)/);
});
