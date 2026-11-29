import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * The shared scroll lock must not collapse the document: X's timeline is
 * virtualised against the document height, so a `position: fixed` body (or a
 * hidden body overflow under the locked root) made it drop its cells and fetch
 * the feed again — closing the gallery "refreshed" the timeline.
 */
const CSS = readFileSync(fileURLToPath(new URL('../src/styles/base.css', import.meta.url)), 'utf8');

test('the scroll lock hides only the viewport overflow', () => {
  const rule = CSS.match(/html\.xp-scroll-lock\s*\{([^}]*)\}/s)?.[1] ?? '';
  assert.match(rule, /overflow:\s*hidden\s*!important/);
  // The body keeps its place in the flow and its own overflow.
  assert.doesNotMatch(CSS, /body\.xp-scroll-lock/);
});

test('the scroll lock touches the root only and restores a moved page', async () => {
  const classes = new Set();
  const scrolledTo = [];
  const html = {
    classList: {
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
      contains: (name) => classes.has(name),
    },
    scrollTop: 0,
  };
  const body = { style: {} };
  globalThis.document = { documentElement: html, body };
  globalThis.window = {
    scrollY: 400,
    scrollTo: (x, y) => {
      scrolledTo.push(y);
      globalThis.window.scrollY = y;
    },
  };

  const { lockPageScroll, unlockPageScroll } = await import('../src/ui/scroll-lock.js');

  lockPageScroll();
  assert.ok(classes.has('xp-scroll-lock'));
  assert.deepEqual(body.style, {});

  // The page did not move (hiding the overflow keeps the offset): no restore jump.
  unlockPageScroll();
  assert.equal(classes.has('xp-scroll-lock'), false);
  assert.deepEqual(scrolledTo, []);

  // Something moved it: the offset comes back.
  lockPageScroll();
  globalThis.window.scrollY = 1200;
  unlockPageScroll();
  assert.deepEqual(scrolledTo, [400]);
  assert.equal(globalThis.window.scrollY, 400);
});

test('an overlay can keep an offset it scrolled to on purpose', async () => {
  const classes = new Set();
  const scrolledTo = [];
  const html = {
    classList: {
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
      contains: (name) => classes.has(name),
    },
    scrollTop: 0,
  };
  const body = { style: {} };
  globalThis.document = { documentElement: html, body };
  globalThis.window = {
    scrollY: 500,
    scrollTo: (x, y) => {
      scrolledTo.push(y);
      globalThis.window.scrollY = y;
    },
  };

  const { keepPageScroll, lockPageScroll, unlockPageScroll } = await import('../src/ui/scroll-lock.js');

  lockPageScroll();
  // The gallery followed ↑ / ↓ to another post with a smooth scroll.
  globalThis.window.scrollY = 2500;
  keepPageScroll();
  unlockPageScroll();

  assert.deepEqual(scrolledTo, []);
  assert.equal(globalThis.window.scrollY, 2500);
  assert.equal(classes.has('xp-scroll-lock'), false);

  // Outside a lock there is nothing to keep.
  keepPageScroll();
  lockPageScroll();
  unlockPageScroll();
  assert.deepEqual(scrolledTo, []);
});
