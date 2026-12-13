import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/**
 * Shorts mode used to measure, mark, blur and scan the videos of every cell in
 * the document on every ~10 Hz update. X keeps a long tail of posts in the DOM,
 * so the work grew with every post scrolled past — the lag the user sees after
 * a long session. The engine now works on a window around the active post.
 */

const engine = readFileSync(new URL('../src/features/shorts/engine.js', import.meta.url), 'utf8');
const videos = readFileSync(new URL('../src/features/shorts/videos.js', import.meta.url), 'utf8');

function body(source, name) {
  const match = source.match(new RegExp(`function ${name}\\([^)]*\\) \\{([\\s\\S]*?)\\n\\}`));
  return match?.[1] ?? '';
}

test('the engine measures only the cells around the active one', () => {
  assert.match(engine, /const WINDOW_CELLS = \d+;/);
  const collect = body(engine, 'collect');
  assert.match(collect, /windowAround\(anchor, cells\.length, WINDOW_CELLS\)/, 'the slice is built from the anchor');
  assert.match(collect, /collectRange\(cells, from, to\)/, 'only the slice is measured');
});

test('the window falls back to the full list after a jump or a recycled anchor', () => {
  // A native jump (scrollbar, PageDown) leaves the window off the viewport;
  // then the post covering the middle cannot be inside it.
  const collect = body(engine, 'collect');
  assert.match(collect, /anchorCell \? cells\.indexOf\(anchorCell\) : -1/);
  assert.match(collect, /if \(!covered && \(at === 0 \|\| at === units\.length - 1\)\) return all\(\);/);
});

test('settled cells are cleared from a Set instead of a document query', () => {
  const clear = body(engine, 'clearSettled');
  assert.doesNotMatch(clear, /querySelectorAll/, 'no full-document scan on every change of the current post');
  assert.match(clear, /for \(const cell of settledCells\)/);
  assert.match(body(engine, 'settleCells'), /settledCells\.add\(cell\)/);
});

test('the auto-scroll loop reads the current cells the engine tracked', () => {
  assert.match(engine, /activeCells = current\?\.cells \?\? \[\];/);
  assert.match(engine, /cells: \(\) => activeCells/);
});

test('videos are synchronized inside the marked window, not across the document', () => {
  assert.match(videos, /export function syncVideos\(cells, activeCells, resume = true\)/);
  const sync = body(videos, 'syncVideos');
  assert.doesNotMatch(sync, /document\.querySelectorAll/, 'the long tail of posts is not walked');
  assert.match(sync, /for \(const cell of cells\)/);
  assert.match(sync, /cell\.querySelectorAll\('video'\)/);
  assert.match(body(engine, 'update'), /syncVideos\(seen, current\?\.cells \?\? \[\], !tween\)/);
});
