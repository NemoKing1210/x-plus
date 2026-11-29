import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/**
 * Shorts mode listens on `window` for the wheel and keys. These guards keep it
 * from paying for DOM lookups on every scroll tick and from hijacking input the
 * user meant for our own panels.
 */

const engine = readFileSync(new URL('../src/features/shorts/engine.js', import.meta.url), 'utf8');
const autoplay = readFileSync(new URL('../src/features/shorts/autoplay.js', import.meta.url), 'utf8');

function body(source, name) {
  const match = source.match(new RegExp(`function ${name}\\([^)]*\\) \\{([\\s\\S]*?)\\n\\}`));
  return match?.[1] ?? '';
}

test('the wheel does not query the page chrome on every event', () => {
  const wheel = body(engine, 'onWheel');
  assert.doesNotMatch(wheel, /dom\.getSidebarColumn|dom\.getLeftNav/);
  assert.match(engine, /function refreshChrome\(\)/, 'the chrome nodes are cached');
});

test('the wheel over our own UI is left to the page', () => {
  const wheel = body(engine, 'onWheel');
  assert.match(wheel, /inOwnUi\(/);
  assert.ok(wheel.indexOf('inOwnUi(') < wheel.indexOf('preventDefault'), 'checked before consuming the event');
});

test('keys pressed inside our own UI do not step the feed', () => {
  const key = body(engine, 'onKeyDown');
  assert.match(key, /inOwnUi\(/);
  assert.doesNotMatch(key, /dom\.getSidebarColumn|dom\.getLeftNav/);
});

test('a step does not collect the timeline twice', () => {
  assert.match(engine, /function go\(direction, units = null\)/, 'the caller hands in the list it collected');
  const wheel = body(engine, 'onWheel');
  assert.match(wheel, /go\(direction,\s*units\)/);
});

test('stopping autoplay that is not running does not scan every video', () => {
  const stop = body(autoplay, 'stopAutoplay');
  const query = stop.indexOf(`querySelectorAll('video')`);
  const guard = stop.indexOf('if (!running) return;');
  assert.ok(guard !== -1, 'an idle stop returns early');
  assert.ok(query === -1 || guard < query, 'the guard comes before the video query');
  assert.match(body(autoplay, 'runAutoplay'), /running = true/);
});
