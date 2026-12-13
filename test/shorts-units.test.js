import test from 'node:test';
import assert from 'node:assert/strict';

import { cellPosts, windowAround } from '../src/features/shorts/units.js';

/** A fake article; the compat layer already canonicalises the list. */
function article(id) {
  return { id };
}

test('a cell reports the posts the compat layer returned', () => {
  // X may draw a post and its reply inside one cell: both are posts of the cell.
  const post = article('post');
  const reply = article('reply');
  assert.deepEqual(cellPosts([post, reply]), [post, reply]);
});

test('a repost is already folded into its post upstream', () => {
  const repost = article('repost');
  assert.deepEqual(cellPosts([repost]), [repost]);
});

test('a cell without posts yields nothing', () => {
  assert.deepEqual(cellPosts([]), []);
});

test('the measured window keeps its size on each side of the active cell', () => {
  assert.deepEqual(windowAround(50, 200, 20), { from: 30, to: 70 });
});

test('the measured window is clamped to the ends of the feed', () => {
  assert.deepEqual(windowAround(3, 200, 20), { from: 0, to: 23 });
  assert.deepEqual(windowAround(197, 200, 20), { from: 177, to: 199 });
});

test('a feed shorter than the window is measured whole', () => {
  assert.deepEqual(windowAround(4, 12, 20), { from: 0, to: 11 });
});

test('a stale index outside the list settles on the nearest end', () => {
  assert.deepEqual(windowAround(500, 30, 20), { from: 9, to: 29 });
  assert.deepEqual(windowAround(-3, 30, 20), { from: 0, to: 20 });
});

test('an empty list has an empty range', () => {
  assert.deepEqual(windowAround(0, 0, 20), { from: 0, to: -1 });
});
