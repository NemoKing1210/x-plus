import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/**
 * Fixed pills sit over the timeline for the whole session. A backdrop blur on
 * them makes the compositor resnapshot and re-blur the scrolling feed every
 * frame, which is a direct cause of scroll stutter. The same applies to the
 * Shorts toolbar while a step tweens the page.
 */

const settingsCss = readFileSync(new URL('../src/styles/settings.css', import.meta.url), 'utf8');
const shortsCss = readFileSync(new URL('../src/styles/shorts.css', import.meta.url), 'utf8');
const motionCss = readFileSync(new URL('../src/styles/motion.css', import.meta.url), 'utf8');

function rule(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, 's'))?.[1] ?? '';
}

test('the always-on dock pills do not blur the scrolling page', () => {
  assert.doesNotMatch(rule(settingsCss, '.xp-hotkey-hint'), /backdrop-filter/);
  assert.doesNotMatch(rule(shortsCss, '.xp-dock-switch'), /backdrop-filter/);
});

test('the Shorts toolbar does not re-blur the feed on every step', () => {
  assert.doesNotMatch(rule(shortsCss, '.xp-shorts-nav'), /backdrop-filter/);
});

test('the translation reveal does not animate a blur filter', () => {
  const keyframes = motionCss.match(/@keyframes xp-reveal\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';
  assert.doesNotMatch(keyframes, /filter\s*:/);
  // Motion is carried by compositor-only properties.
  assert.match(keyframes, /opacity/);
  assert.match(keyframes, /transform/);
});
