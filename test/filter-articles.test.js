import test from 'node:test';
import assert from 'node:assert/strict';
import { topLevelArticle } from '../src/features/filter/engine.js';

/** A node whose nearest article ancestor is `outer` (or none). */
const inside = (id, outer) => ({
  nodeType: 1,
  id,
  closest: (selector) => (selector === 'article' ? outer : null),
  parentElement: { closest: (selector) => (selector === 'article' ? outer : null) },
});

test('topLevelArticle maps a quoted post to the post that holds it', () => {
  const outer = { nodeType: 1, id: 'outer', parentElement: { closest: () => null } };
  const quote = inside('quote', outer);
  assert.equal(topLevelArticle(quote), outer);
});

test('topLevelArticle keeps a post that is not quoted', () => {
  const post = { nodeType: 1, id: 'post', parentElement: { closest: () => null } };
  assert.equal(topLevelArticle(post), post);
});

test('topLevelArticle maps a repost wrapper to the post it nests', () => {
  const post = {
    nodeType: 1,
    id: 'post',
    closest: (selector) => (selector === 'article' ? wrapper : null),
    parentElement: { closest: (selector) => (selector === 'article' ? wrapper : null) },
    querySelectorAll: () => [],
  };
  const wrapper = {
    nodeType: 1,
    id: 'wrapper',
    closest: (selector) => (selector === 'article' ? wrapper : null),
    parentElement: { closest: () => null },
    querySelectorAll: (selector) => (selector === 'article' ? [post] : []),
    contains: () => false,
  };
  assert.equal(topLevelArticle(wrapper), post);
});
