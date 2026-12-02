import test from 'node:test';
import assert from 'node:assert/strict';

import { cellPosts } from '../src/features/shorts/units.js';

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
