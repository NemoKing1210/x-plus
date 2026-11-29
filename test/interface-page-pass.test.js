import test from 'node:test';
import assert from 'node:assert/strict';
import { pageMayNeedRefresh } from '../src/features/interface/page-refresh.js';

/**
 * X removes and re-inserts nodes constantly while a post renders (translation
 * swaps, media, hover cards). Treating any removal as a reason to re-run the
 * page-level rule pass made the interface engine run its full-document finders
 * on every such tick, which showed up as scroll stutter. Only removals outside
 * a post can take away a page-level mark.
 */

const record = (target, removed = 1) => ({
  target,
  removedNodes: Array.from({ length: removed }, () => ({})),
});

test('a removal inside a post does not schedule the page pass', () => {
  const post = { id: 'post' };
  assert.equal(pageMayNeedRefresh(record(post), (node) => node === post), false);
});

test('a removal outside posts schedules the page pass', () => {
  assert.equal(pageMayNeedRefresh(record({ id: 'page' }), () => null), true);
});

test('adding nodes alone is not a removal', () => {
  assert.equal(pageMayNeedRefresh({ target: {}, removedNodes: [] }, () => null), false);
});
