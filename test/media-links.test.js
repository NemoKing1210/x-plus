import test from 'node:test';
import assert from 'node:assert/strict';
import { linkOf, PHOTO_PERMALINK } from '../src/features/media/links.js';

const PAGE = 'https://x.com/brand/status/9100';

/** An <img> whose nearest anchor is `href` (null: no anchor around it). */
function image(href) {
  return {
    closest: (selector) => (selector === 'a[href]' && href != null ? { getAttribute: () => href } : null),
  };
}

test('linkOf reports an outbound http(s) link and its host', () => {
  assert.deepEqual(linkOf(image('https://example.com/product?ref=1'), PAGE), {
    href: 'https://example.com/product?ref=1',
    host: 'example.com',
  });
  assert.deepEqual(linkOf(image('http://example.com/'), PAGE), {
    href: 'http://example.com/',
    host: 'example.com',
  });
});

test('linkOf resolves a relative href against the page', () => {
  assert.deepEqual(linkOf(image('/brand/status/9100/photo/1'), PAGE), null, 'photo permalinks are X’s own');
  assert.deepEqual(linkOf(image('shop/item'), 'https://example.com/posts/1'), {
    href: 'https://example.com/posts/shop/item',
    host: 'example.com',
  });
});

test('linkOf ignores X photo pages and X hostnames', () => {
  assert.ok(PHOTO_PERMALINK.test('/nasa/status/123/photo/2'));
  assert.equal(linkOf(image('https://x.com/nasa/status/123/photo/2'), PAGE), null);
  assert.equal(linkOf(image('https://twitter.com/nasa'), PAGE), null);
});

test('linkOf ignores photos without an anchor and non-http schemes', () => {
  assert.equal(linkOf(image(null), PAGE), null);
  assert.equal(linkOf(image('javascript:alert(1)'), PAGE), null);
  assert.equal(linkOf(image('mailto:hi@example.com'), PAGE), null);
});

test('linkOf survives a malformed href and a missing element', () => {
  assert.equal(linkOf(image('http://[bad'), PAGE), null);
  assert.equal(linkOf(null, PAGE), null);
});
