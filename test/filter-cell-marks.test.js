import test from 'node:test';
import assert from 'node:assert/strict';
import { createCellMarks } from '../src/features/filter/cell-marks.js';

/**
 * On the modern build one timeline cell can hold several top-level posts (a
 * thread). Marking the cell for one post and clearing it for another used to
 * remove a mark the first post still earned. A cell must stay marked while any
 * of its posts matches.
 */

function fakeCell() {
  return {
    attr: false,
    setAttribute() {
      this.attr = true;
    },
    removeAttribute() {
      this.attr = false;
    },
  };
}

const post = (id) => ({ id });

test('a cell stays marked while another of its posts still matches', () => {
  const marks = createCellMarks();
  const cell = fakeCell();
  const a = post('a');
  const b = post('b');

  marks.claim(a, cell);
  marks.claim(b, cell);
  assert.equal(cell.attr, true);

  marks.release(a);
  assert.equal(cell.attr, true, 'b still marks the shared cell');

  marks.release(b);
  assert.equal(cell.attr, false, 'the last post unmarks the cell');
});

test('claiming a post in another cell releases the old one', () => {
  const marks = createCellMarks();
  const first = fakeCell();
  const second = fakeCell();
  const a = post('a');

  marks.claim(a, first);
  marks.claim(a, second);
  assert.equal(first.attr, false);
  assert.equal(second.attr, true);
});

test('releasing an unmarked post is a no-op', () => {
  const marks = createCellMarks();
  assert.doesNotThrow(() => marks.release(post('missing')));
});

test('releaseAll takes every mark back', () => {
  const marks = createCellMarks();
  const cell = fakeCell();
  marks.claim(post('a'), cell);
  marks.reset();
  assert.equal(cell.attr, false);
});

test('a recycled cell drops claims whose post no longer lives in it', () => {
  const marks = createCellMarks();
  const cell = fakeCell();
  const a = post('a');
  marks.claim(a, cell);
  // X recycled the cell for a different post: the old post is not inside it.
  cell.contains = () => false;
  marks.prune(cell);
  assert.equal(cell.attr, false, 'a reused cell must become visible again');
});

test('a detached cell is forgotten with its marks', () => {
  const marks = createCellMarks();
  const cell = fakeCell();
  marks.claim(post('a'), cell);
  cell.isConnected = false;
  marks.pruneDetached();
  assert.equal(cell.attr, false);
});
