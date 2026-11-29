import test from 'node:test';
import assert from 'node:assert/strict';
import { isRelevantMutation } from '../src/core/scan.js';

/**
 * Which mutation batches deserve a rescan.
 *
 * Two bugs made action buttons go missing:
 *  - `[data-xp-post]` was treated as "ours", so X re-rendering anything inside
 *    an enhanced post never caused a scan (stale translation, dropped chrome);
 *  - only added nodes counted, so our button removed by X's reconciler was
 *    never re-mounted.
 *
 * Our own injected UI (`[data-xp-ui]`) must still be ignored, or every button
 * we mount would rescan the page.
 */

const element = ({ closest, matches, querySelector } = {}) => ({
  nodeType: 1,
  closest: closest || (() => null),
  matches: matches || (() => false),
  querySelector: querySelector || (() => null),
});

const added = (...nodes) => [{ addedNodes: nodes, removedNodes: [] }];
const removed = (...nodes) => [{ addedNodes: [], removedNodes: nodes }];

const insideUi = () => element({ closest: (selector) => (selector.includes('data-xp-ui') ? element() : null) });
const insidePost = () => element({ closest: () => null });
const ourNode = () => element({ matches: (selector) => selector.includes('data-xp-ui') });

test('a node added inside our own UI is ignored', () => {
  assert.equal(isRelevantMutation(added(insideUi())), false);
});

test('a node added inside an enhanced post is relevant', () => {
  // X replacing the text root / "Show more" / a native translate bar must be
  // seen even though the surrounding text root carries `data-xp-post`.
  assert.equal(isRelevantMutation(added(insidePost())), true);
});

test('a node added inside another post is relevant', () => {
  const fresh = element();
  assert.equal(isRelevantMutation(added(fresh)), true);
});

test('a removed piece of our UI is relevant, so it can be re-mounted', () => {
  assert.equal(isRelevantMutation(removed(ourNode())), true);
});

test('a removed plain X node does not schedule a scan', () => {
  assert.equal(isRelevantMutation(removed(element())), false);
});

test('text nodes are ignored on both sides', () => {
  const text = { nodeType: 3 };
  assert.equal(isRelevantMutation([{ addedNodes: [text], removedNodes: [text] }]), false);
});

test('a batch with one relevant addition is relevant', () => {
  assert.equal(isRelevantMutation([...added(insideUi()), ...added(element())]), true);
});
