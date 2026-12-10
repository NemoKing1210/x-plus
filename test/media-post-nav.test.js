import assert from 'node:assert/strict';
import test from 'node:test';
import { neighbourPost, postNeighbours, scrollToPost } from '../src/features/media/post-nav.js';

function photo(src) {
  return { currentSrc: src, src, alt: '' };
}

function host(kind, owner, images) {
  return { kind, owner, el: { querySelectorAll: () => images, parentElement: null } };
}

function article(hosts = []) {
  return { hosts };
}

function apiFor(articles) {
  return {
    getArticles: (root) => (root === undefined ? [] : articles),
    getMediaHosts: (post) => post.hosts || [],
  };
}

test('neighbourPost moves to the next post that has photos', () => {
  const first = article([host('photo', 'main', [photo('a')])]);
  const textOnly = article();
  const videoOnly = article([host('video', 'main', [photo('v')])]);
  const target = article([host('photo', 'main', [photo('b1'), photo('b2')])]);
  const api = apiFor([first, textOnly, videoOnly, target]);

  const found = neighbourPost(first, 1, { root: {}, api });
  assert.equal(found.article, target);
  assert.deepEqual(found.images, target.hosts[0].el.querySelectorAll());
});

test('neighbourPost moves backwards to the previous post that has photos', () => {
  const target = article([host('photo', 'main', [photo('a')])]);
  const textOnly = article();
  const last = article([host('photo', 'main', [photo('b')])]);
  const api = apiFor([target, textOnly, last]);

  assert.equal(neighbourPost(last, -1, { root: {}, api }).article, target);
});

test('neighbourPost ignores quoted posts and video hosts', () => {
  const first = article([host('photo', 'main', [photo('a')])]);
  const quoted = article([host('photo', 'quote', [photo('q')])]);
  const video = article([host('video', 'main', [photo('v')])]);
  const api = apiFor([first, quoted, video]);

  assert.equal(neighbourPost(first, 1, { root: {}, api }), null);
});

test('neighbourPost stops quietly at the ends and for an unknown article', () => {
  const only = article([host('photo', 'main', [photo('a')])]);
  const api = apiFor([only]);

  assert.equal(neighbourPost(only, -1, { root: {}, api }), null);
  assert.equal(neighbourPost(only, 1, { root: {}, api }), null);
  assert.equal(neighbourPost(article(), 1, { root: {}, api }), null);
  assert.equal(neighbourPost(null, 1, { root: {}, api }), null);
});

test('neighbourPost needs a document to look through', () => {
  const only = article([host('photo', 'main', [photo('a')])]);

  assert.equal(neighbourPost(only, 1, { root: null, api: apiFor([only]) }), null);
});

test('postNeighbours answers both directions in one pass', () => {
  const first = article([host('photo', 'main', [photo('a')])]);
  const textOnly = article();
  const middle = article([host('photo', 'main', [photo('m')])]);
  const last = article([host('photo', 'main', [photo('z')])]);
  const api = apiFor([first, textOnly, middle, textOnly, last]);

  const around = postNeighbours(middle, { root: {}, api });
  assert.equal(around.prev.article, first);
  assert.equal(around.next.article, last);
});

test('postNeighbours reports missing ends and unknown posts', () => {
  const only = article([host('photo', 'main', [photo('a')])]);
  const api = apiFor([only]);

  assert.deepEqual(postNeighbours(only, { root: {}, api }), { prev: null, next: null });
  assert.deepEqual(postNeighbours(article(), { root: {}, api }), { prev: null, next: null });
  assert.deepEqual(postNeighbours(null, { root: {}, api }), { prev: null, next: null });
});

test('scrollToPost centres the post cell with a smooth scroll', () => {
  const calls = [];
  const cell = { scrollIntoView: (options) => calls.push(options) };
  const article = {};
  const api = { getPostCell: (node) => (node === article ? cell : null) };

  assert.equal(scrollToPost(article, { api }), true);
  assert.deepEqual(calls, [{ behavior: 'smooth', block: 'center', inline: 'nearest' }]);
});

test('scrollToPost falls back to the article and honours reduced motion', () => {
  const article = { scrollIntoView: (options) => (article.options = options) };
  const api = { getPostCell: () => null };

  assert.equal(scrollToPost(article, { api, smooth: false }), true);
  assert.deepEqual(article.options, { behavior: 'auto', block: 'center', inline: 'nearest' });
});

test('scrollToPost needs an article with a scrollable target', () => {
  assert.equal(scrollToPost(null, { api: { getPostCell: () => null } }), false);
  assert.equal(scrollToPost({}, { api: { getPostCell: () => null } }), false);
});
