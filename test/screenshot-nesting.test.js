import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isOursOrNested } from '../src/features/screenshot/nesting.js';

/**
 * The screenshot button is mounted for every post the scan finds. Posts we
 * already injected into and posts embedded inside another post (a quote, a
 * post inside an X Article) must not get their own chrome. The nesting check
 * used a hard-coded `article` selector in the feature; it belongs to the DOM
 * compatibility layer (`dom.getPostRoot`).
 */

const uiSelector = '[data-xp-ui]';
const noRoot = () => null;

function article({ ours = false } = {}) {
  return {
    closest: (selector) => (ours && selector === uiSelector ? { id: 'ours' } : null),
  };
}

test('a post inside our own UI is skipped', () => {
  assert.equal(isOursOrNested(article({ ours: true }), noRoot), true);
});

test('a post nested inside another post is skipped', () => {
  const node = article();
  assert.equal(isOursOrNested(node, () => ({ id: 'outer-article' })), true);
});

test('a top-level post is processed', () => {
  const node = article();
  assert.equal(isOursOrNested(node, (candidate) => (candidate === node ? node : null)), false);
});

test('a missing article never crashes the scan', () => {
  assert.equal(isOursOrNested(null, noRoot), false);
});

/* ------------------------------------------------------------------ */

const source = readFileSync(new URL('../src/features/screenshot/button.js', import.meta.url), 'utf8');

function bodyOf(name) {
  const match = source.match(new RegExp(`function ${name}\\([^)]*\\) \\{([\\s\\S]*?)\\n\\}`));
  return match?.[1] ?? '';
}

test('a post without a header row still gets the button', () => {
  const body = bodyOf('placeButton');
  assert.match(body, /ensureToolbar\(anchor\)/, 'the fallback toolbar takes the post text root');
  assert.doesNotMatch(body, /if \(!slot\) return false;/);
});

test('the fallback hangs the toolbar off the post text root, like Translate', () => {
  // `ensureToolbar` re-places the bar after the node it is given. Passing the
  // article made it steal Translate's in-post toolbar; Translate then rebuilt
  // its own and every scan stacked another camera button.
  const body = bodyOf('fallbackAnchor');
  assert.match(body, /dom\.getPostText\(article\)/);
  assert.match(body, /\|\| article/, 'a post without text falls back to the article');
});

test('the scan reuses a control mounted in the fallback toolbar', () => {
  const body = bodyOf('ensureButton');
  assert.match(body, /findExistingButton\(article, anchor, getToolbar, selector\)/);
});

test('the scan refreshes a label that changed with the locale', () => {
  const body = bodyOf('ensureButton');
  assert.match(body, /setButtonLabel\(btn, ss\('button'\)/, 'the label is written on every scan');
});

test('the feature keeps no X selector of its own', () => {
  assert.doesNotMatch(source, /'article'/, 'nesting is asked from `dom`');
});
