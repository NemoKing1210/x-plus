import test from 'node:test';
import assert from 'node:assert/strict';
import { findExistingButton } from '../src/features/screenshot/lookup.js';

/**
 * The screenshot control is mounted in a post's header row, or — when the post
 * has no header actions row — in a fallback toolbar that `ensureToolbar` puts
 * after the post's text root. For a post without text that toolbar is a
 * sibling *outside* the article, so a lookup scoped to the article missed it
 * and `ensureButton` mounted another camera button on every scan. The stacked
 * controls reported on live x.com came from exactly that miss.
 */

const BUTTON = '[data-xp-shot-btn]';

function element(found = null) {
  return { querySelector: (selector) => (selector === BUTTON ? found : null) };
}

test('a control inside the post is reused without asking for the toolbar', () => {
  const own = { id: 'own' };
  let toolbarAsked = false;
  const found = findExistingButton(element(own), element(), () => {
    toolbarAsked = true;
    return element();
  }, BUTTON);
  assert.equal(found, own);
  assert.equal(toolbarAsked, false);
});

test('a control in the fallback toolbar after the post is reused', () => {
  const barButton = { id: 'bar' };
  const article = element(); // nothing inside the article
  const anchor = { id: 'text-root' };
  const getToolbar = (node) => (node === anchor ? element(barButton) : null);
  assert.equal(findExistingButton(article, anchor, getToolbar, BUTTON), barButton);
});

test('a post with neither an article control nor a toolbar has none', () => {
  assert.equal(findExistingButton(element(), element(), () => element(), BUTTON), null);
  assert.equal(findExistingButton(element(), element(), () => null, BUTTON), null);
});

test('a missing article or toolbar lookup never crashes the scan', () => {
  assert.equal(findExistingButton(null, element(), () => element(), BUTTON), null);
  assert.equal(findExistingButton(element(), element(), undefined, BUTTON), null);
});
