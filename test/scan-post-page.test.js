import test from 'node:test';
import assert from 'node:assert/strict';
import { POST_PAGE_ATTR } from '../src/core/constants.js';
import { isPostPage, syncPostPage } from '../src/core/scan.js';

/**
 * The opened-post rules in `features/interface/posts.js` are scoped to
 * `<html data-xp-post-page>`, because the post page renders the post outside a
 * timeline cell. The marker must follow the route before X paints it.
 */

const fakeRoot = () => {
  const attributes = new Set();
  return {
    attributes,
    hasAttribute: (name) => attributes.has(name),
    setAttribute: (name) => attributes.add(name),
    removeAttribute: (name) => attributes.delete(name),
  };
};

test('single-post routes are /status/<id> pages', () => {
  assert.equal(isPostPage('/jack/status/20'), true);
  assert.equal(isPostPage('/jack/status/20/photo/1'), true);
  assert.equal(isPostPage('/jack/status/20?lang=en'), true);
  assert.equal(isPostPage('/jack/status/20/analytics'), true);
});

test('timelines, profiles and X Articles are not post pages', () => {
  assert.equal(isPostPage('/home'), false);
  assert.equal(isPostPage('/jack'), false);
  assert.equal(isPostPage('/jack/article/123'), false);
  assert.equal(isPostPage('/i/article/123'), false);
  assert.equal(isPostPage('/statuses/20'), false);
  assert.equal(isPostPage('/jack/status/abc'), false);
  assert.equal(isPostPage(''), false);
});

test('the marker turns on for a post page and off when leaving it', () => {
  const root = fakeRoot();
  assert.equal(syncPostPage(root, '/jack/status/20'), true);
  assert.equal(root.hasAttribute(POST_PAGE_ATTR), true);
  // Navigation inside the post page keeps it.
  assert.equal(syncPostPage(root, '/jack/status/20/photo/1'), true);
  assert.equal(root.hasAttribute(POST_PAGE_ATTR), true);
  // Leaving removes it before X renders the timeline.
  assert.equal(syncPostPage(root, '/home'), false);
  assert.equal(root.hasAttribute(POST_PAGE_ATTR), false);
});
