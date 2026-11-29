import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPageTheme, observePageTheme, setForcedTheme } from '../src/core/theme.js';

function withDom({ background = 'rgb(0, 0, 0)', attributes = {} } = {}, run) {
  const saved = {
    document: globalThis.document,
    window: globalThis.window,
    getComputedStyle: globalThis.getComputedStyle,
    MutationObserver: globalThis.MutationObserver,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
  };
  const attrs = new Map(Object.entries(attributes));
  const root = {
    className: '',
    style: {},
    getAttribute: (name) => (attrs.has(name) ? attrs.get(name) : null),
    setAttribute: (name, value) => attrs.set(name, value),
  };
  globalThis.document = { documentElement: root, body: null };
  globalThis.window = {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };
  globalThis.getComputedStyle = () => ({ backgroundColor: background, colorScheme: '' });
  globalThis.MutationObserver = class {
    observe() {}
    disconnect() {}
  };
  globalThis.requestAnimationFrame = (fn) => {
    fn();
    return 1;
  };
  globalThis.cancelAnimationFrame = () => {};
  try {
    return run(root, attrs);
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
}

test('a forced theme overrides X until it is cleared', () => {
  withDom({ background: 'rgb(0, 0, 0)' }, (root, attrs) => {
    assert.equal(applyPageTheme(), 'dark');
    assert.equal(attrs.get('data-xp-theme'), 'dark');

    assert.equal(setForcedTheme('light'), 'light');
    assert.equal(attrs.get('data-xp-theme'), 'light');
    // X flipping back to dark is ignored while light is forced.
    assert.equal(applyPageTheme('dark'), 'light');
    assert.equal(attrs.get('data-xp-theme'), 'light');

    assert.equal(setForcedTheme(null), 'dark', 'back to the real page theme');
    assert.equal(attrs.get('data-xp-theme'), 'dark');
    assert.equal(getComputedStyle(root).backgroundColor, 'rgb(0, 0, 0)');
  });
});

test('an explicit X theme attribute wins over the background', () => {
  withDom({ background: 'rgb(0, 0, 0)', attributes: { 'data-color-mode': 'light' } }, (root, attrs) => {
    assert.equal(applyPageTheme(), 'light');
    assert.equal(attrs.get('data-xp-theme'), 'light');
    assert.equal(setForcedTheme('dim'), 'dim');
    assert.equal(setForcedTheme(null), 'light');
  });
});

test('the observer fires only when the effective theme changes', () => {
  withDom({ background: 'rgb(255, 255, 255)' }, () => {
    const seen = [];
    const stop = observePageTheme((theme) => seen.push(theme));
    assert.deepEqual(seen, ['light']);

    setForcedTheme('dark');
    assert.deepEqual(seen, ['light', 'dark']);
    setForcedTheme('dark');
    assert.deepEqual(seen, ['light', 'dark'], 'same theme is not announced twice');

    setForcedTheme(null);
    assert.deepEqual(seen, ['light', 'dark', 'light']);
    stop();
  });
});

test('an unknown theme falls back to dark', () => {
  withDom({ background: 'rgba(0, 0, 0, 0)' }, (root, attrs) => {
    assert.equal(applyPageTheme(), 'dark');
    assert.equal(attrs.get('data-xp-theme'), 'dark');
    assert.equal(setForcedTheme('purple'), 'dark', 'invalid force value is ignored');
  });
});
