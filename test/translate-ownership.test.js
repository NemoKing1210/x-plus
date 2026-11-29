import test from 'node:test';
import assert from 'node:assert/strict';
import { buttonBelongsToArticle } from '../src/features/translate/ownership.js';

/**
 * `getTranslateButton` looked for a header button anywhere inside the scope.
 * When X renders an Article (a post embedded inside a post) the outer post's
 * lookup could pick the inner post's button, and then translate the wrong text
 * or move someone else's control.
 *
 * On the new design a quote card also wraps an `<article>` of its own: the
 * lookup must compare candidates with the article of the text root, not with
 * the article around the scope (the quote frame sits in the outer article while
 * its button belongs to the quoted one). Comparing with the scope made every
 * scan reject the quote's own button and mount another, stacking controls in
 * the quote header.
 */

const outer = { id: 'outer' };
const nested = { id: 'nested' };
const quoteFrame = { id: 'quote' };

/** Mirrors `dom.getPostArticle`: the closest article, so a frame answers its enclosing post. */
function getPostArticle(node) {
  if (!node) return null;
  if (node === outer || node === nested) return node;
  if (node === quoteFrame) return outer;
  return node.owner ?? null;
}

test('a button of the post’s own article is accepted', () => {
  assert.equal(buttonBelongsToArticle({ owner: outer }, outer, getPostArticle), true);
});

test('a button of a post nested in the article is rejected', () => {
  assert.equal(buttonBelongsToArticle({ owner: nested }, outer, getPostArticle), false);
});

test('a quote’s button is accepted when compared with the quoted article', () => {
  // The regression: the quote text root lives in `nested`, whose header holds
  // its button; the frame around it answers `outer`.
  assert.equal(buttonBelongsToArticle({ owner: nested }, nested, getPostArticle), true);
});

test('a quote’s button is not mistaken for the enclosing post’s control', () => {
  assert.equal(buttonBelongsToArticle({ owner: nested }, outer, getPostArticle), false);
});

test('a legacy quote’s button resolves to the enclosing post', () => {
  // The legacy build has no nested article: the quote card's button belongs to
  // the outer post, which is also the article of the quote text root.
  assert.equal(buttonBelongsToArticle({ owner: outer }, outer, getPostArticle), true);
});

test('without an owner answer the button is accepted (best effort)', () => {
  assert.equal(buttonBelongsToArticle({}, outer, () => null), true);
});

test('without an article to compare against the button is accepted (best effort)', () => {
  assert.equal(buttonBelongsToArticle({ owner: nested }, null, getPostArticle), true);
});
