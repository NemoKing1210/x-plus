import test from 'node:test';
import assert from 'node:assert/strict';
import {
  absolutizeFontUrls,
  ensureCaptureFonts,
  FONT_STYLE_ATTR,
  fontFaceRules,
  unreadableSheetHrefs,
} from '../src/features/screenshot/fonts.js';

/**
 * X keeps its `@font-face` rules in a cross-origin stylesheet. The capture
 * renderer can only read same-origin rules, so it silently fell back to system
 * fonts and re-flowed the post under the fixed capture height. These tests pin
 * the rule parsing, URL resolution during the mirror, and the injected style.
 */

const X_CSS = [
  '@font-face{font-family:TwitterChirp;src:url(https://abs.twimg.com/fonts/subset/Chirp-Regular.latin.woff2)format("woff2");font-weight:400;unicode-range:U+??}',
  '@font-face{font-family:TwitterChirp;src:url(https://abs.twimg.com/fonts/subset/Chirp-Bold.latin.woff2)format("woff2");font-weight:700}',
  'html{color-scheme:dark}.foo{font-family:TwitterChirp, sans-serif}',
].join('');

test('fontFaceRules extracts every @font-face block and nothing else', () => {
  const rules = fontFaceRules(X_CSS);
  assert.equal(rules.length, 2);
  assert.match(rules[0], /Chirp-Regular\.latin\.woff2/);
  assert.match(rules[1], /Chirp-Bold\.latin\.woff2/);
  assert.deepEqual(fontFaceRules('html{color:red}'), []);
  assert.deepEqual(fontFaceRules(''), []);
  assert.deepEqual(fontFaceRules(null), []);
});

test('fontFaceRules copes with pretty-printed CSS', () => {
  const css = `@font-face {
    font-family: TwitterChirp;
    src: url("Chirp.woff2") format("woff2");
  }`;
  const [rule] = fontFaceRules(css);
  assert.match(rule, /font-family: TwitterChirp/);
});

test('absolutizeFontUrls resolves relative sources against the stylesheet', () => {
  const rule =
    '@font-face{font-family:TwitterChirp;src:url(Chirp.woff2)format("woff2")}';
  assert.equal(
    absolutizeFontUrls(rule, 'https://abs.twimg.com/fonts/styles.css'),
    '@font-face{font-family:TwitterChirp;src:url(https://abs.twimg.com/fonts/Chirp.woff2)format("woff2")}',
  );
  const rootRelative = 'src:url(/fonts/Chirp.woff2)';
  assert.equal(
    absolutizeFontUrls(rootRelative, 'https://abs.twimg.com/a/b.css'),
    'src:url(https://abs.twimg.com/fonts/Chirp.woff2)',
  );
});

test('absolutizeFontUrls leaves absolute, data and protocol-relative URLs alone', () => {
  const absolute = 'src:url(https://abs.twimg.com/fonts/Chirp.woff2)';
  const data = 'src:url(data:font/woff2;base64,AAAA)';
  const protocol = 'src:url(//abs.twimg.com/fonts/Chirp.woff2)';
  const base = 'https://abs.twimg.com/styles.css';
  assert.equal(absolutizeFontUrls(absolute, base), absolute);
  assert.equal(absolutizeFontUrls(data, base), data);
  assert.equal(absolutizeFontUrls(protocol, base), protocol);
  assert.equal(absolutizeFontUrls(absolute, ''), absolute);
});

test('unreadableSheetHrefs keeps cross-origin sheets only, once each', () => {
  const readable = { href: 'https://x.com/app.css', cssRules: [{ type: 3 }] };
  const crossOrigin = {
    href: 'https://abs.twimg.com/styles.css',
    get cssRules() {
      throw new DOMException('blocked', 'SecurityError');
    },
  };
  const duplicate = {
    href: 'https://abs.twimg.com/styles.css',
    get cssRules() {
      throw new DOMException('blocked', 'SecurityError');
    },
  };
  const inline = {
    get href() {
      return null;
    },
  };
  assert.deepEqual(unreadableSheetHrefs([readable, crossOrigin, duplicate, inline]), [
    'https://abs.twimg.com/styles.css',
  ]);
  assert.deepEqual(unreadableSheetHrefs([]), []);
  assert.deepEqual(unreadableSheetHrefs(null), []);
});

/** Minimal document against which the mirror can run. */
function fakeDocument(cssText, href = 'https://abs.twimg.com/styles.css') {
  const appended = [];
  return {
    appended,
    styleSheets: [
      {
        href,
        get cssRules() {
          throw new Error('SecurityError');
        },
      },
    ],
    querySelector: () => null,
    createElement: (tagName) => ({
      tagName,
      attrs: {},
      textContent: '',
      setAttribute(name, value) {
        this.attrs[name] = value;
      },
    }),
    head: {
      appendChild: (node) => appended.push(node),
    },
  };
}

test('ensureCaptureFonts mirrors cross-origin font faces into a same-origin style', async (t) => {
  const rule =
    '@font-face{font-family:TwitterChirp;src:url(Chirp.woff2)format("woff2");font-weight:400}';
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    text: async () => `${rule}\n${rule}`,
  }));
  const doc = fakeDocument();

  await ensureCaptureFonts(doc);

  assert.equal(doc.appended.length, 1);
  const style = doc.appended[0];
  assert.equal(style.tagName, 'style');
  assert.equal(style.attrs['data-xp-ui'], '');
  assert.equal(style.attrs[FONT_STYLE_ATTR], '1');
  // Fetched once and deduplicated; relative font URLs now point at the CDN.
  assert.equal(style.textContent, absolutizeFontUrls(rule, 'https://abs.twimg.com/styles.css'));
});

test('ensureCaptureFonts stays quiet and injects nothing when the fetch fails', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('offline');
  });
  const doc = fakeDocument();

  await assert.doesNotReject(ensureCaptureFonts(doc));
  assert.deepEqual(doc.appended, []);
});
