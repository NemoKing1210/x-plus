import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contrastRatio } from '../src/utils/color.js';
import {
  basePalette,
  buildAppearanceCss,
  derivePalette,
  THEME_BASE,
} from '../src/features/appearance/palette.js';
import {
  ACCENT_PRESETS,
  BACKGROUND_MODES,
  FONT_MODES,
  isValidFont,
  resolveFont,
  THEMES,
} from '../src/features/appearance/config.js';

const tokensCss = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');

function cssBlock(selector) {
  const start = tokensCss.indexOf(selector);
  assert.notEqual(start, -1, `missing block: ${selector}`);
  const open = tokensCss.indexOf('{', start);
  const close = tokensCss.indexOf('}', open);
  return tokensCss.slice(open + 1, close);
}

function tokenValue(body, name) {
  const match = body.match(new RegExp(`${name}:\\s*([^;]+);`));
  return match?.[1].trim();
}

test('the option lists are complete and valid', () => {
  assert.deepEqual(THEMES, ['auto', 'light', 'dim', 'dark']);
  assert.deepEqual(BACKGROUND_MODES, ['theme', 'tint', 'custom']);
  assert.deepEqual(FONT_MODES, ['default', 'site', 'system', 'serif', 'mono', 'custom']);
  assert.ok(ACCENT_PRESETS.length >= 8);
  assert.equal(new Set(ACCENT_PRESETS.map((preset) => preset.id)).size, ACCENT_PRESETS.length);
  assert.equal(new Set(ACCENT_PRESETS.map((preset) => preset.color)).size, ACCENT_PRESETS.length);
  for (const preset of ACCENT_PRESETS) assert.match(preset.color, /^#[0-9a-f]{6}$/);
});

test('THEME_BASE matches the theme tokens in tokens.css', () => {
  const map = {
    light: "html[data-xp-theme='light']",
    dim: "html[data-xp-theme='dim']",
    dark: "html[data-xp-theme='dark'],",
  };
  const names = {
    accent: '--xp-accent',
    accentHover: '--xp-accent-hover',
    accentSoft: '--xp-accent-soft',
    accentRing: '--xp-accent-ring',
    fg: '--xp-fg',
    fgMuted: '--xp-fg-muted',
    surface: '--xp-surface',
    elevated: '--xp-elevated',
    border: '--xp-border',
    hover: '--xp-hover',
    inset: '--xp-inset',
    shadow: '--xp-shadow',
    backdrop: '--xp-backdrop',
    scrollThumb: '--xp-scroll-thumb',
    scrollThumbHover: '--xp-scroll-thumb-hover',
    inputBg: '--xp-input-bg',
    inputBorder: '--xp-input-border',
    optionBg: '--xp-option-bg',
    toggleOff: '--xp-toggle-off',
    chromeFg: '--xp-chrome-fg',
  };
  for (const [theme, selector] of Object.entries(map)) {
    const body = cssBlock(selector);
    for (const [key, name] of Object.entries(names)) {
      assert.equal(THEME_BASE[theme][key], tokenValue(body, name), `${theme}.${key}`);
    }
    for (const name of ['--xp-accent-ink', '--xp-on-accent', '--xp-warn-ink']) {
      assert.ok(tokenValue(body, name), `${theme} ${name}`);
    }
  }
});

test('a default accent and theme background change nothing', () => {
  const palette = derivePalette({
    theme: 'light',
    base: THEME_BASE.light,
    accent: '#1d9bf0',
    background: 'theme',
  });
  assert.equal(palette.surface, '#ffffff');
  assert.equal(palette.fg, '#0f1419');
  assert.equal(palette.onAccent, '#ffffff');
  assert.equal(
    buildAppearanceCss(palette, {
      accentChanged: false,
      background: 'theme',
      siteSkin: false,
    }),
    '',
  );
});

test('a tinted surface keeps body and muted text readable', () => {
  for (const theme of ['light', 'dim', 'dark']) {
    const palette = derivePalette({
      theme,
      base: THEME_BASE[theme],
      accent: '#7856ff',
      background: 'tint',
    });
    assert.notEqual(palette.surface, THEME_BASE[theme].surface, theme);
    assert.ok(contrastRatio(palette.fg, palette.surface) >= 4.5, `${theme} body text`);
    assert.ok(contrastRatio(palette.fgMuted, palette.surface) >= 3, `${theme} muted text`);
  }
});

test('custom backgrounds derive readable text and surfaces', () => {
  for (const background of ['#ffffff', '#000000', '#808080', '#15202b', '#f7f9f9']) {
    const palette = derivePalette({
      theme: 'dark',
      base: THEME_BASE.dark,
      accent: '#ffd400',
      background: 'custom',
      backgroundCustom: background,
    });
    assert.equal(palette.surface, background);
    assert.ok(contrastRatio(palette.fg, background) >= 4.5, `${background} text`);
    assert.ok(contrastRatio(palette.fgMuted, background) >= 3, `${background} muted`);
    assert.ok(contrastRatio(palette.onAccent, palette.accent) >= 3, `${background} button text`);
    assert.notEqual(palette.elevated, background);
    assert.notEqual(palette.border, background);
  }
});

test('accent text stays readable and filled buttons get the right ink', () => {
  assert.equal(
    derivePalette({ theme: 'light', base: THEME_BASE.light, accent: '#1d9bf0' }).onAccent,
    '#ffffff',
  );
  assert.equal(
    derivePalette({ theme: 'light', base: THEME_BASE.light, accent: '#ffd400' }).onAccent,
    '#0f1419',
  );
  assert.equal(
    derivePalette({ theme: 'light', base: THEME_BASE.light, accent: '#f4212e' }).onAccent,
    '#ffffff',
  );
  for (const preset of ACCENT_PRESETS) {
    const palette = derivePalette({
      theme: 'light',
      base: THEME_BASE.light,
      accent: preset.color,
    });
    assert.ok(contrastRatio(palette.accentInk, palette.surface) >= 3, preset.id);
    assert.ok(contrastRatio(palette.onAccent, preset.color) >= 3, preset.id);
  }
});

test('the generated stylesheet carries only the chosen overrides', () => {
  const palette = derivePalette({
    theme: 'dark',
    base: THEME_BASE.dark,
    accent: '#ffd400',
    background: 'custom',
    backgroundCustom: '#101820',
  });
  const css = buildAppearanceCss(palette, {
    accentChanged: true,
    background: 'custom',
    font: "Georgia, 'Times New Roman', serif",
    siteSkin: true,
    siteFont: true,
    forcedTheme: true,
    siteTokens: {
      bgPrimary: '--x-bg-primary',
      bgSecondary: '--x-bg-secondary',
      fgPrimary: '--x-fg-primary',
      fgSecondary: '--x-fg-secondary',
      fgBrand: '--x-fg-brand',
      fgOnBrand: '--x-fg-on-brand',
      btnBrand: '--x-btn-brand',
      borderNormal: '--x-border-normal',
      fontSans: '--x-font-sans',
    },
  });

  for (const fragment of [
    '--xp-accent: #ffd400 !important;',
    '--xp-on-accent:',
    '--xp-surface: #101820 !important;',
    '--xp-font: Georgia',
    '--x-bg-primary: #101820 !important;',
    '--x-fg-brand: #ffd400 !important;',
    '--x-font-sans: Georgia',
    'color-scheme: dark !important;',
    'html[data-xp-skin] body {',
    'background-color: #101820 !important;',
  ]) {
    assert.ok(css.includes(fragment), fragment);
  }
  assert.doesNotMatch(css, /data-testid|xds-|\.r-[a-z0-9]/);
});

test('a legacy profile without site tokens still gets the body fallback', () => {
  const palette = derivePalette({
    theme: 'light',
    base: THEME_BASE.light,
    accent: '#7856ff',
    background: 'custom',
    backgroundCustom: '#f5f3ff',
  });
  const css = buildAppearanceCss(palette, {
    accentChanged: true,
    background: 'custom',
    siteSkin: true,
    siteTokens: {},
  });
  assert.match(css, /html\[data-xp-skin\] body/);
  assert.match(css, /html\[data-xp-skin\] \{\n  background-color: #f5f3ff !important;/);
  assert.match(css, /background-color: #f5f3ff !important/);
  assert.doesNotMatch(css, /--x-bg-primary/);
});

test('the site skin paints the document canvas, not only body', () => {
  // X paints `:root` itself and the document is the scroller, while `body`
  // is only one viewport tall — without the root paint everything below the
  // fold keeps X's own black.
  const palette = derivePalette({
    theme: 'dark',
    base: THEME_BASE.dark,
    accent: '#1d9bf0',
    background: 'custom',
    backgroundCustom: '#101820',
  });
  const css = buildAppearanceCss(palette, { background: 'custom', siteSkin: true, siteTokens: {} });
  const start = css.indexOf('html[data-xp-skin] {');
  assert.notEqual(start, -1, 'root block');
  const rootBlock = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  assert.match(rootBlock, /background-color: #101820 !important;/);

  // The same holds for a background that follows X's own theme.
  const plain = buildAppearanceCss(
    derivePalette({ theme: 'light', base: THEME_BASE.light, accent: '#1d9bf0' }),
    { background: 'theme', siteSkin: true, siteTokens: {} },
  );
  assert.match(plain, /html\[data-xp-skin\] \{\n  background-color: #ffffff !important;/);
});

test('font choices are validated and resolved without downloading a font', () => {
  assert.equal(resolveFont('system'), resolveFont('system'));
  assert.match(resolveFont('serif'), /Georgia/);
  assert.match(resolveFont('mono'), /monospace/);
  assert.match(resolveFont('site'), /var\(--x-font-sans/);
  assert.equal(resolveFont('custom', ''), resolveFont('default'));
  assert.equal(resolveFont('custom', "'My Font', sans-serif"), "'My Font', sans-serif");
  assert.equal(resolveFont('custom', 'bad; font'), resolveFont('default'));
  assert.equal(isValidFont("'Comic Sans MS', cursive"), true);
  assert.equal(isValidFont('url(evil)'), false);
  assert.equal(isValidFont('a;b'), false);
  assert.equal(isValidFont(''), false);
});
