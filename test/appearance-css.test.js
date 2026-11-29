import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`../src/styles/${name}`, import.meta.url), 'utf8');
const tokens = read('tokens.css');
const settings = read('settings.css');
const appearance = read('appearance.css');

/** Body of the first rule whose selector starts at `selector`. */
function block(css, selector) {
  const start = css.indexOf(selector);
  assert.notEqual(start, -1, `missing block: ${selector}`);
  const open = css.indexOf('{', start);
  return css.slice(open + 1, css.indexOf('}', open));
}

test('every theme block carries the contrast tokens', () => {
  for (const selector of [
    "html[data-xp-theme='light']",
    "html[data-xp-theme='dim']",
    "html[data-xp-theme='dark'],",
  ]) {
    const body = block(tokens, selector);
    for (const name of ['--xp-accent-ink', '--xp-on-accent', '--xp-warn-ink']) {
      assert.match(body, new RegExp(`${name}:\\s*#[0-9a-f]{6};`), `${selector} ${name}`);
    }
  }
});

test('accent text and filled controls use the contrast tokens', () => {
  assert.match(block(settings, '.xp-btn-ui--primary'), /color: var\(--xp-on-accent\)/);
  assert.match(block(settings, '.xp-release__tag'), /color: var\(--xp-on-accent\)/);
  assert.match(block(settings, '.xp-settings__tab.is-active .xp-settings__tab-icon'), /--xp-accent-ink/);
  assert.match(block(settings, '.xp-meter__pct'), /--xp-accent-ink/);
});

test('the accent halos follow a custom accent', () => {
  assert.doesNotMatch(settings, /rgba\(29, 155, 240/);
  assert.match(settings, /color-mix\(in srgb, var\(--xp-accent\)/);
});

test('glass and reduced motion are opt-in, scoped and have a fallback', () => {
  assert.match(appearance, /html\[data-xp-glass\] \.xp-settings/);
  assert.match(appearance, /html\[data-xp-glass\] \.xp-popup/);
  assert.match(appearance, /@supports not \(\(-webkit-backdrop-filter/);

  // Every rule is guarded by one of the two attributes; animation overrides
  // stay inside our own UI so X keeps its motion.
  for (const match of appearance.matchAll(/([^{}]+)\{/g)) {
    const selector = match[1].trim();
    if (!selector || selector.startsWith('@') || selector.startsWith('/*')) continue;
    assert.match(selector, /data-xp-glass|data-xp-reduce-motion/, selector);
    if (selector.includes('data-xp-reduce-motion')) {
      assert.match(selector, /\[data-xp-ui\]/, 'reduced motion is limited to X Plus UI');
    }
  }
});

test('the appearance stylesheet contains no X selectors', () => {
  assert.doesNotMatch(appearance, /data-testid|xds-|\.r-[a-z0-9]/);
  assert.doesNotMatch(settings, /data-testid|xds-/);
});
