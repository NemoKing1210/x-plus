import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/**
 * The hover-peek badge registry is a `WeakMap`, which has no `keys()` — yet
 * `prunePeekBadges()` iterated it that way, so every scan threw a `TypeError`
 * and the rest of `scanPosts()` (the auto-queue re-check and the button
 * relabel) was skipped. A tracked `Set` gives pruning something real to walk
 * without turning the registry into a strong reference for every post.
 */

const display = readFileSync(new URL('../src/features/translate/display.js', import.meta.url), 'utf8');

function body(name) {
  const match = display.match(new RegExp(`function ${name}\\([^)]*\\) \\{([\\s\\S]*?)\\n\\}`));
  return match?.[1] ?? '';
}

test('pruning walks a tracked Set, never WeakMap.keys()', () => {
  assert.doesNotMatch(display, /peekUiByPost\.keys\(\)/);
  assert.match(display, /const peekPosts = new Set\(\)/);
  assert.match(body('prunePeekBadges'), /for \(const postEl of peekPosts\)/);
});

test('a badge is tracked while shown and forgotten when hidden', () => {
  assert.match(body('showFloatingPeekBadge'), /peekPosts\.add\(postEl\)/);
  assert.match(body('hideFloatingPeekBadge'), /peekPosts\.delete\(postEl\)/);
});
