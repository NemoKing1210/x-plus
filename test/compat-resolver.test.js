import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, kindOf } from '../src/core/compat/kinds.js';
import { createReport } from '../src/core/compat/report.js';
import { createResolver, dedupeElements } from '../src/core/compat/resolve.js';

const node = (id) => ({ nodeType: 1, id, contains: () => false });
const profile = (id, api) => ({ id, detect: () => false, api, css: {} });

test('kindOf throws on unknown capability', () => {
  assert.throws(() => kindOf('nope'), /unknown capability/);
});

test('page-list unions profiles and removes nested duplicates', () => {
  const a = node('a');
  const b = node('b');
  a.contains = (x) => x === b;
  const modern = profile('modern', { getArticles: () => [a, b] });
  const legacy = profile('legacy', { getArticles: () => [b] });
  const resolver = createResolver({ profiles: [modern, legacy], report: createReport() });
  resolver.setActive('modern');
  assert.deepEqual(resolver.resolve('getArticles', [{}]), [a]);
});

test('element-single uses the owner profile and accepts a null answer', () => {
  const article = node('article');
  const modern = profile('modern', { getArticles: () => [article], getPostText: () => null });
  const legacy = profile('legacy', { getPostText: () => node('false-positive') });
  const resolver = createResolver({ profiles: [modern, legacy], report: createReport() });
  resolver.setActive('modern');
  resolver.resolve('getArticles', [{}]);
  assert.equal(resolver.resolve('getPostText', [article]), null);
});

test('predicate false on an owned element never falls back', () => {
  const article = node('article');
  const modern = profile('modern', { getArticles: () => [article], isPromotedArticle: () => false });
  const legacy = profile('legacy', { isPromotedArticle: () => true });
  const resolver = createResolver({ profiles: [modern, legacy], report: createReport() });
  resolver.setActive('modern');
  resolver.resolve('getArticles', [{}]);
  assert.equal(resolver.resolve('isPromotedArticle', [article]), false);
});

test('element-list keeps the owner’s empty answer', () => {
  const article = node('article');
  const modern = profile('modern', { getArticles: () => [article], getMediaHosts: () => [] });
  const legacy = profile('legacy', { getMediaHosts: () => [{ el: node('media') }] });
  const resolver = createResolver({ profiles: [modern, legacy], report: createReport() });
  resolver.setActive('modern');
  resolver.resolve('getArticles', [{}]);
  assert.deepEqual(resolver.resolve('getMediaHosts', [article]), []);
});

test('element-list returns the owner’s list and never unions it with another profile', () => {
  const article = node('article');
  const own = { el: node('media-own') };
  const foreign = { el: node('media-foreign') };
  const modern = profile('modern', { getArticles: () => [article], getMediaHosts: () => [own] });
  const legacy = profile('legacy', { getMediaHosts: () => [foreign] });
  const resolver = createResolver({ profiles: [modern, legacy], report: createReport() });
  resolver.setActive('modern');
  resolver.resolve('getArticles', [{}]);
  assert.deepEqual(resolver.resolve('getMediaHosts', [article]), [own]);
});

test('a definitive negative answer is queried again on the next call', () => {
  const article = node('article');
  let text = null;
  const modern = profile('modern', {
    getArticles: () => [article],
    getPostText: () => text,
    getMediaHosts: () => (text ? [{ el: node('late-media') }] : []),
  });
  const resolver = createResolver({ profiles: [modern], report: createReport() });
  resolver.setActive('modern');
  resolver.resolve('getArticles', [{}]);

  assert.equal(resolver.resolve('getPostText', [article]), null);
  assert.deepEqual(resolver.resolve('getMediaHosts', [article]), []);

  text = node('late-text');
  assert.equal(resolver.resolve('getPostText', [article]).id, 'late-text');
  assert.equal(resolver.resolve('getMediaHosts', [article]).length, 1);
});

test('a false answer on an owned element is not cached either', () => {
  const article = node('article');
  let badge = false;
  const modern = profile('modern', { getArticles: () => [article], getVerifiedBadge: () => badge });
  const resolver = createResolver({ profiles: [modern], report: createReport() });
  resolver.setActive('modern');
  resolver.resolve('getArticles', [{}]);

  assert.equal(resolver.resolve('getVerifiedBadge', [article]), false);
  badge = node('late-badge');
  assert.equal(resolver.resolve('getVerifiedBadge', [article]).id, 'late-badge');
});

test('undefined falls back, but an exception in one profile does not block', () => {
  const modern = profile('modern', { getNav: () => undefined });
  const legacy = profile('legacy', { getNav: () => { throw new Error('boom'); } });
  const report = createReport();
  const resolver = createResolver({ profiles: [modern, legacy], report });
  resolver.setActive('modern');
  assert.equal(resolver.resolve('getNav', [{}]), null);
  assert.equal(report.snapshot().errors.length, 1);
});

test('page-single records a miss once', () => {
  const modern = profile('modern', { getNav: () => null });
  const legacy = profile('legacy', { getNav: () => null });
  const report = createReport();
  const resolver = createResolver({ profiles: [modern, legacy], report });
  resolver.setActive('modern');
  resolver.resolve('getNav', [{}]);
  resolver.resolve('getNav', [{}]);
  assert.deepEqual(report.snapshot().misses, ['getNav']);
});

test('predicate undefined on an owned element falls back, false is final', () => {
  const article = node('article');
  const modern = profile('modern', { getArticles: () => [article], isPromotedArticle: () => undefined });
  const legacy = profile('legacy', { isPromotedArticle: () => true });
  const resolver = createResolver({ profiles: [modern, legacy], report: createReport() });
  resolver.setActive('modern');
  resolver.resolve('getArticles', [{}]);
  assert.equal(resolver.resolve('isPromotedArticle', [article]), true);
});

test('a disconnected element is not treated as owned', () => {
  const stale = node('stale');
  stale.isConnected = false;
  const fresh = node('fresh');
  const modern = profile('modern', { getArticles: () => [stale], getPostText: () => null });
  const legacy = profile('legacy', { getPostText: () => fresh });
  const resolver = createResolver({ profiles: [modern, legacy], report: createReport() });
  resolver.setActive('modern');
  resolver.resolve('getArticles', [{}]);
  assert.equal(resolver.resolve('getPostText', [stale]).id, 'fresh');
});

test('the resolver reports misses to the logger', () => {
  const seen = [];
  const logger = { miss: (key) => seen.push(key) };
  const resolver = createResolver({
    profiles: [profile('modern', { getNav: () => null }), profile('legacy', { getNav: () => null })],
    report: createReport(),
    logger,
  });
  resolver.setActive('modern');
  resolver.resolve('getNav', [{}]);
  resolver.resolve('getNav', [{}]);
  assert.deepEqual(seen, ['getNav']);
});

test('a missing capability is not applicable, not an error', () => {
  const report = createReport();
  const modern = profile('modern', {});
  const legacy = profile('legacy', { getNav: () => node('nav') });
  const resolver = createResolver({ profiles: [modern, legacy], report });
  resolver.setActive('modern');
  assert.equal(resolver.resolve('getNav', [{}]).id, 'nav');
  assert.equal(report.snapshot().errors.length, 0);
});

test('element capabilities are cached until owners are cleared', () => {
  const article = node('article');
  let calls = 0;
  const modern = profile('modern', {
    getArticles: () => [article],
    getPostText: () => { calls += 1; return node('text'); },
  });
  const resolver = createResolver({ profiles: [modern], report: createReport() });
  resolver.setActive('modern');
  resolver.resolve('getArticles', [{}]);
  const first = resolver.resolve('getPostText', [article]);
  assert.equal(resolver.resolve('getPostText', [article]), first);
  assert.equal(calls, 1);
  resolver.clearOwners();
  resolver.resolve('getPostText', [article]);
  assert.equal(calls, 2);
});

test('dedupeElements removes descendants', () => {
  const a = node('a');
  const b = node('b');
  a.contains = (x) => x === b;
  assert.deepEqual(dedupeElements([a, b, a]), [a]);
});

test('a cached answer is resolved again when its element was replaced', () => {
  const article = node('article');
  let calls = 0;
  const modern = profile('modern', {
    getArticles: () => [article],
    getPostText: () => {
      calls += 1;
      const text = node(`text-${calls}`);
      text.isConnected = true;
      return text;
    },
  });
  const resolver = createResolver({ profiles: [modern], report: createReport() });
  resolver.setActive('modern');
  resolver.resolve('getArticles', [{}]);
  const first = resolver.resolve('getPostText', [article]);
  first.isConnected = false;
  const second = resolver.resolve('getPostText', [article]);
  assert.notEqual(second, first);
  assert.equal(calls, 2);
});

test('a cached slot is resolved again when its anchor left the row', () => {
  const article = node('article');
  let calls = 0;
  const modern = profile('modern', {
    getArticles: () => [article],
    getHeaderActionsSlot: () => {
      calls += 1;
      const slot = { row: node(`row-${calls}`), before: node(`before-${calls}`) };
      slot.before.parentElement = slot.row;
      return slot;
    },
  });
  const resolver = createResolver({ profiles: [modern], report: createReport() });
  resolver.setActive('modern');
  resolver.resolve('getArticles', [{}]);
  const first = resolver.resolve('getHeaderActionsSlot', [article]);
  first.before.parentElement = null;
  const second = resolver.resolve('getHeaderActionsSlot', [article]);
  assert.notEqual(second, first);
  assert.equal(calls, 2);
});

test('page answers are resolved once per scan epoch', () => {
  let epoch = 1;
  let calls = 0;
  const root = {};
  const resolver = createResolver({
    profiles: [
      profile('modern', {
        getNav: () => {
          calls += 1;
          return node('nav');
        },
      }),
    ],
    report: createReport(),
    epoch: () => epoch,
  });
  resolver.setActive('modern');
  assert.equal(resolver.resolve('getNav', [root]).id, 'nav');
  assert.equal(resolver.resolve('getNav', [root]).id, 'nav');
  assert.equal(calls, 1, 'the second call inside one scan is memoized');

  // A later scan must see a page that changed in the meantime.
  epoch = 2;
  resolver.resolve('getNav', [root]);
  assert.equal(calls, 2);
});

test('page-list answers are resolved once per scan epoch', () => {
  let epoch = 1;
  let calls = 0;
  const root = {};
  const resolver = createResolver({
    profiles: [
      profile('modern', {
        getArticles: () => {
          calls += 1;
          return [node('article')];
        },
      }),
    ],
    report: createReport(),
    epoch: () => epoch,
  });
  resolver.setActive('modern');
  resolver.resolve('getArticles', [root]);
  resolver.resolve('getArticles', [root]);
  assert.equal(calls, 1);
  epoch = 2;
  resolver.resolve('getArticles', [root]);
  assert.equal(calls, 2);
});

test('a negative element answer is reused inside one scan but not across scans', () => {
  const article = node('article');
  let epoch = 1;
  let calls = 0;
  let text = null;
  const resolver = createResolver({
    profiles: [
      profile('modern', {
        getArticles: () => [article],
        getPostText: () => {
          calls += 1;
          return text;
        },
      }),
    ],
    report: createReport(),
    epoch: () => epoch,
  });
  resolver.setActive('modern');
  resolver.resolve('getArticles', [{}]);

  assert.equal(resolver.resolve('getPostText', [article]), null);
  assert.equal(resolver.resolve('getPostText', [article]), null);
  assert.equal(calls, 1, 'both callers in the same scan share the miss');

  // X can mount the target later: the next scan must ask again.
  epoch = 2;
  text = node('late-text');
  assert.equal(resolver.resolve('getPostText', [article]).id, 'late-text');
  assert.equal(calls, 2);
});

test('outside a scan (epoch 0) answers are never memoized', () => {
  let calls = 0;
  const resolver = createResolver({
    profiles: [
      profile('modern', {
        getNav: () => {
          calls += 1;
          return node('nav');
        },
      }),
    ],
    report: createReport(),
    epoch: () => 0,
  });
  resolver.setActive('modern');
  resolver.resolve('getNav', [{}]);
  resolver.resolve('getNav', [{}]);
  assert.equal(calls, 2);
});

test('a single profile’s page list is not deduped; a union still is', () => {
  const a = node('a');
  const b = node('b');
  a.contains = (x) => x === b;

  const alone = createResolver({
    profiles: [profile('modern', { getArticles: () => [a, b] }), profile('legacy', {})],
    report: createReport(),
  });
  alone.setActive('modern');
  // One querySelectorAll cannot return a node twice (or a nested duplicate),
  // so the quadratic pass is skipped.
  assert.deepEqual(alone.resolve('getArticles', [{}]), [a, b]);

  const union = createResolver({
    profiles: [profile('modern', { getArticles: () => [a, b] }), profile('legacy', { getArticles: () => [b] })],
    report: createReport(),
  });
  union.setActive('modern');
  assert.deepEqual(union.resolve('getArticles', [{}]), [a]);
});

test('the report snapshot does not depend on its receiver', () => {
  const report = createReport();
  report.generation = 'modern';
  report.active = 'modern';
  const { snapshot } = report;
  assert.equal(snapshot().generation, 'modern');
  assert.equal(snapshot().active, 'modern');
});
