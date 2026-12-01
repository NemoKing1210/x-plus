import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAppearance, clearAppearance } from '../src/features/appearance/engine.js';
import { getForcedTheme, observePageTheme } from '../src/core/theme.js';
import { GLASS_ATTR, REDUCE_MOTION_ATTR, SKIN_ATTR, STYLE_ID } from '../src/features/appearance/config.js';

/**
 * Minimal document: one `<html>`, a head that accepts our generated style and
 * a computed-style probe. Nothing from a real page is needed here — the point
 * is the apply / clear contract and what lands in the stylesheet.
 */
function withDom(run) {
  const saved = {
    document: globalThis.document,
    window: globalThis.window,
    getComputedStyle: globalThis.getComputedStyle,
    MutationObserver: globalThis.MutationObserver,
  };
  const attrs = new Map();
  const nodes = new Map();
  let reads = 0;
  let readsWhileDisabled = 0;

  const root = {
    getAttribute: (name) => (attrs.has(name) ? attrs.get(name) : null),
    setAttribute: (name, value) => attrs.set(name, value),
    removeAttribute: (name) => attrs.delete(name),
  };
  globalThis.document = {
    documentElement: root,
    body: null,
    head: {
      appendChild(node) {
        nodes.set(node.id, node);
        node.connected = true;
      },
    },
    getElementById: (id) => nodes.get(id) || null,
    createElement: () => ({
      id: '',
      textContent: '',
      disabled: false,
      connected: false,
      remove() {
        nodes.delete(this.id);
      },
    }),
  };
  globalThis.window = {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };
  globalThis.MutationObserver = class {
    observe() {}
    disconnect() {}
  };
  globalThis.getComputedStyle = () => {
    reads += 1;
    if (nodes.get(STYLE_ID)?.disabled) readsWhileDisabled += 1;
    return {
      backgroundColor: 'rgb(0, 0, 0)',
      colorScheme: '',
      // Fall back to THEME_BASE: no live variables in the mock.
      getPropertyValue: () => '',
    };
  };

  try {
    return run({ attrs, nodes, stats: () => ({ reads, readsWhileDisabled }) });
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
}

test('an enabled appearance always skins the page', () => {
  withDom(({ attrs, nodes }) => {
    // `siteSkin` is not a setting any more: even an old stored `false` does not
    // keep the palette off X.
    assert.equal(applyAppearance({ siteSkin: false }), true);
    assert.equal(attrs.get('data-xp-theme'), 'dark', 'auto follows the page');
    assert.ok(nodes.has(STYLE_ID));
    assert.match(nodes.get(STYLE_ID)?.textContent || '', /html\[data-xp-skin\]/);
    assert.equal(attrs.get(SKIN_ATTR), 'on');
    clearAppearance();
  });
});

test('a forced theme, accent, custom background and font reach the page', () => {
  withDom(({ attrs, nodes }) => {
    applyAppearance({
      theme: 'light',
      accent: '#ffd400',
      background: 'custom',
      backgroundCustom: '#101820',
      font: 'serif',
      glass: true,
      reduceMotion: true,
    });

    assert.equal(attrs.get('data-xp-theme'), 'light', 'forced over the dark page');
    const css = nodes.get(STYLE_ID)?.textContent || '';
    for (const fragment of [
      '--xp-accent: #ffd400 !important;',
      '--xp-surface: #101820 !important;',
      '--xp-font: Georgia',
      '--x-bg-primary: #101820 !important;',
      'html[data-xp-skin] {\n  background-color: #101820 !important;',
      'html[data-xp-skin] body {',
    ]) {
      assert.ok(css.includes(fragment), fragment);
    }
    assert.equal(attrs.get(SKIN_ATTR), 'on');
    assert.equal(attrs.get(GLASS_ATTR), 'on');
    assert.equal(attrs.get(REDUCE_MOTION_ATTR), 'on');

    clearAppearance();
  });
});

test('the palette is read with our own overrides disabled', () => {
  withDom(({ stats }) => {
    // First pass creates the sheet; the second one must read the theme's own
    // values, not the ones we wrote, so it disables the sheet for the read.
    applyAppearance({ accent: '#7856ff', background: 'tint' });
    applyAppearance({ accent: '#f91880', background: 'tint' });
    const { reads, readsWhileDisabled } = stats();
    assert.ok(reads > 0);
    assert.ok(readsWhileDisabled > 0, 'the generated sheet was disabled while reading');
    clearAppearance();
  });
});

test('a theme flip does not let the theme bus undo the theme being applied', () => {
  withDom(() => {
    // The theme bus fires synchronously from inside setForcedTheme, so the
    // listener that re-applies the appearance used to run a whole second apply
    // with the previous settings and win over the call that triggered it.
    const dispose = observePageTheme(() => applyAppearance({ theme: 'light' }));
    try {
      applyAppearance({ theme: 'light' });
      applyAppearance({ theme: 'dark', accent: '#ffd400' });
      assert.equal(getForcedTheme(), 'dark', 'the applied choice survives its own theme event');
    } finally {
      dispose();
      clearAppearance();
    }
  });
});

test('clearing removes the stylesheet, the attributes and the forced theme', () => {
  withDom(({ attrs, nodes }) => {
    applyAppearance({
      theme: 'light',
      accent: '#00ba7c',
      background: 'custom',
      backgroundCustom: '#f5f3ff',
      glass: true,
      reduceMotion: true,
    });
    assert.ok(nodes.has(STYLE_ID));

    clearAppearance();
    assert.equal(nodes.has(STYLE_ID), false);
    for (const name of [SKIN_ATTR, GLASS_ATTR, REDUCE_MOTION_ATTR]) {
      assert.equal(attrs.has(name), false, name);
    }
    assert.equal(attrs.get('data-xp-theme'), 'dark', 'back to the page theme');

    // The same applies to turning the feature off through its own switch.
    applyAppearance({ enabled: false, theme: 'light', accent: '#00ba7c' });
    assert.equal(nodes.has(STYLE_ID), false);
    assert.equal(attrs.get('data-xp-theme'), 'dark');
  });
});
