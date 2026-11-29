import test from 'node:test';
import assert from 'node:assert/strict';
import { buttonBelongsToScope } from '../src/features/translate/ownership.js';

/**
 * `getTranslateButton` looked for a header button anywhere inside the scope.
 * When X renders an Article (a post embedded inside a post) the outer post's
 * lookup could pick the inner post's button, and then translate the wrong text
 * or move someone else's control.
 */

const outer = { id: 'outer' };
const nested = { id: 'nested' };
const quote = { id: 'quote' };

/** Mirrors `dom.getPostArticle`: articles answer themselves, a quote card answers its post. */
function getPostArticle(node) {
  if (!node) return null;
  if (node === outer || node === nested) return node;
  if (node === quote) return outer;
  return node.owner ?? null;
}

test('a button of the scope’s own post is accepted', () => {
  assert.equal(buttonBelongsToScope({ owner: outer }, outer, getPostArticle), true);
});

test('a button of a post nested in the scope is rejected', () => {
  assert.equal(buttonBelongsToScope({ owner: nested }, outer, getPostArticle), false);
});

test('a quote card’s button resolves to the enclosing post', () => {
  assert.equal(buttonBelongsToScope({ owner: outer }, quote, getPostArticle), true);
});

test('without an owner answer the button is accepted (best effort)', () => {
  assert.equal(buttonBelongsToScope({}, {}, () => null), true);
});
