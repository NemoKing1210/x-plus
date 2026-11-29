/**
 * Appearance palette: turns the user's theme / accent / background / font
 * choices into CSS custom properties.
 *
 * Pure and unit-tested. `THEME_BASE` mirrors the `--xp-*` values in
 * `src/styles/tokens.css`; the engine reads the live values from the document
 * on top of it, so a change to a theme palette keeps working. Everything is
 * derived from the actual surface color, which keeps text readable on custom
 * backgrounds.
 */

import {
  bestTextColor,
  ensureContrast,
  isLight,
  mixHex,
  normalizeHex,
  rgba,
} from '../../utils/color.js';
import { DEFAULT_ACCENT, resolveFont } from './config.js';

const DARK_TEXT = '#0f1419';
const LIGHT_TEXT = '#e7e9ea';

export const THEME_BASE = {
  light: {
    accent: DEFAULT_ACCENT,
    accentHover: '#1a8cd8',
    accentSoft: 'rgba(29, 155, 240, 0.1)',
    accentRing: 'rgba(29, 155, 240, 0.22)',
    fg: DARK_TEXT,
    fgMuted: '#536471',
    surface: '#ffffff',
    elevated: '#f7f9f9',
    border: '#eff3f4',
    hover: 'rgba(15, 20, 25, 0.1)',
    inset: 'rgba(15, 20, 25, 0.03)',
    shadow: '0 0 15px rgba(101, 119, 134, 0.2), 0 0 3px 1px rgba(101, 119, 134, 0.15)',
    backdrop: 'rgba(0, 0, 0, 0.6)',
    scrollThumb: 'rgba(15, 20, 25, 0.22)',
    scrollThumbHover: 'rgba(15, 20, 25, 0.42)',
    inputBg: '#ffffff',
    inputBorder: '#cfd9de',
    optionBg: '#ffffff',
    toggleOff: '#cfd9de',
    chromeFg: DARK_TEXT,
  },
  dim: {
    accent: DEFAULT_ACCENT,
    accentHover: '#1a8cd8',
    accentSoft: 'rgba(29, 155, 240, 0.16)',
    accentRing: 'rgba(29, 155, 240, 0.3)',
    fg: '#f7f9f9',
    fgMuted: '#8b98a5',
    surface: '#15202b',
    elevated: '#1e2732',
    border: '#38444d',
    hover: 'rgba(247, 249, 249, 0.1)',
    inset: 'rgba(255, 255, 255, 0.03)',
    shadow: '0 0 15px rgba(0, 0, 0, 0.4), 0 0 3px 1px rgba(0, 0, 0, 0.25)',
    backdrop: 'rgba(0, 0, 0, 0.72)',
    scrollThumb: 'rgba(247, 249, 249, 0.2)',
    scrollThumbHover: 'rgba(247, 249, 249, 0.38)',
    inputBg: '#15202b',
    inputBorder: '#38444d',
    optionBg: '#1e2732',
    toggleOff: '#38444d',
    chromeFg: '#f7f9f9',
  },
  dark: {
    accent: DEFAULT_ACCENT,
    accentHover: '#1a8cd8',
    accentSoft: 'rgba(29, 155, 240, 0.16)',
    accentRing: 'rgba(29, 155, 240, 0.3)',
    fg: LIGHT_TEXT,
    fgMuted: '#71767b',
    surface: '#000000',
    elevated: '#16181c',
    border: '#2f3336',
    hover: 'rgba(231, 233, 234, 0.1)',
    inset: 'rgba(255, 255, 255, 0.03)',
    shadow: '0 0 15px rgba(255, 255, 255, 0.08), 0 0 3px 1px rgba(255, 255, 255, 0.05)',
    backdrop: 'rgba(0, 0, 0, 0.78)',
    scrollThumb: 'rgba(231, 233, 234, 0.2)',
    scrollThumbHover: 'rgba(231, 233, 234, 0.38)',
    inputBg: '#000000',
    inputBorder: '#333639',
    optionBg: '#16181c',
    toggleOff: '#333639',
    chromeFg: LIGHT_TEXT,
  },
};

/** Base palette of a theme, optionally overlaid with live `--xp-*` values. */
export function basePalette(theme, live = {}) {
  const base = THEME_BASE[theme] || THEME_BASE.dark;
  const out = { ...base };
  for (const [key, value] of Object.entries(live)) {
    if (typeof value === 'string' && value.trim()) out[key] = value.trim();
  }
  return out;
}

/**
 * @param {object} options
 * @param {'light'|'dim'|'dark'} options.theme
 * @param {object} options.base                       base palette (see basePalette)
 * @param {string} options.accent
 * @param {'theme'|'tint'|'custom'} options.background
 * @param {string} options.backgroundCustom
 */
export function derivePalette({ theme = 'dark', base, accent, background = 'theme', backgroundCustom } = {}) {
  const fallback = THEME_BASE[theme] || THEME_BASE.dark;
  const source = { ...fallback, ...(base || {}) };
  const accentColor = normalizeHex(accent, source.accent || DEFAULT_ACCENT);
  const customSurface = background === 'tint' || background === 'custom';

  let surface = source.surface;
  if (background === 'tint') {
    surface = mixHex(source.surface, accentColor, isLight(source.surface) ? 0.06 : 0.08);
  } else if (background === 'custom') {
    surface = normalizeHex(backgroundCustom, source.surface);
  }

  const lightSurface = isLight(surface);
  const fg = customSurface ? bestTextColor(surface) : source.fg;
  const fgMuted = customSurface ? ensureContrast(source.fgMuted, surface, 3) : source.fgMuted;
  const elevated = customSurface
    ? mixHex(surface, fg, lightSurface ? 0.04 : 0.08)
    : source.elevated;
  const border = customSurface
    ? mixHex(surface, fg, lightSurface ? 0.1 : 0.18)
    : source.border;
  const inputBorder = customSurface
    ? mixHex(surface, fg, lightSurface ? 0.25 : 0.3)
    : source.inputBorder;
  const dangerBgs = rgba('#f4212e', lightSurface ? 0.1 : 0.12);
  const dangerBorder = rgba('#f4212e', lightSurface ? 0.4 : 0.45);

  return {
    theme,
    background,
    surface,
    fg,
    fgMuted,
    elevated,
    border,
    hover: customSurface ? rgba(fg, 0.1) : source.hover,
    inset: customSurface ? rgba(fg, 0.03) : source.inset,
    shadow: customSurface
      ? lightSurface
        ? THEME_BASE.light.shadow
        : THEME_BASE.dark.shadow
      : source.shadow,
    backdrop: customSurface
      ? lightSurface
        ? THEME_BASE.light.backdrop
        : THEME_BASE.dark.backdrop
      : source.backdrop,
    scrollThumb: customSurface ? rgba(fg, 0.22) : source.scrollThumb,
    scrollThumbHover: customSurface ? rgba(fg, 0.42) : source.scrollThumbHover,
    inputBg: customSurface ? surface : source.inputBg,
    inputBorder,
    optionBg: customSurface ? elevated : source.optionBg,
    toggleOff: customSurface ? border : source.toggleOff,
    chromeFg: customSurface ? fg : source.chromeFg,
    dangerBg: customSurface ? dangerBgs : null,
    dangerBorder: customSurface ? dangerBorder : null,
    accent: accentColor,
    accentInk: ensureContrast(accentColor, surface, 3),
    accentHover: mixHex(accentColor, '#000000', 0.08),
    accentSoft: rgba(accentColor, lightSurface ? 0.1 : 0.16),
    accentRing: rgba(accentColor, lightSurface ? 0.22 : 0.3),
    onAccent: bestTextColor(accentColor, ['#ffffff', DARK_TEXT, '#000000'], 3),
    warnInk: lightSurface ? '#ca8a04' : '#ffd400',
    link: ensureContrast(accentColor, surface, 3),
  };
}

const decl = (name, value) => `  ${name}: ${value} !important;`;

/** The `--xp-*` declarations that follow from the user's choices. */
function xpDeclarations(palette, { accentChanged, background }) {
  const lines = [];
  const customSurface = background !== 'theme';
  if (accentChanged || customSurface) {
    lines.push(
      decl('--xp-accent', palette.accent),
      decl('--xp-accent-ink', palette.accentInk),
      decl('--xp-accent-hover', palette.accentHover),
      decl('--xp-accent-soft', palette.accentSoft),
      decl('--xp-accent-ring', palette.accentRing),
      decl('--xp-on-accent', palette.onAccent),
      decl('--xp-link', palette.link),
      decl('--xp-warn-ink', palette.warnInk),
    );
  }
  if (customSurface) {
    lines.push(
      decl('--xp-fg', palette.fg),
      decl('--xp-fg-muted', palette.fgMuted),
      decl('--xp-surface', palette.surface),
      decl('--xp-elevated', palette.elevated),
      decl('--xp-border', palette.border),
      decl('--xp-hover', palette.hover),
      decl('--xp-inset', palette.inset),
      decl('--xp-shadow', palette.shadow),
      decl('--xp-backdrop', palette.backdrop),
      decl('--xp-scroll-thumb', palette.scrollThumb),
      decl('--xp-scroll-thumb-hover', palette.scrollThumbHover),
      decl('--xp-input-bg', palette.inputBg),
      decl('--xp-input-border', palette.inputBorder),
      decl('--xp-option-bg', palette.optionBg),
      decl('--xp-toggle-off', palette.toggleOff),
      decl('--xp-chrome-fg', palette.chromeFg),
    );
    if (palette.dangerBg) lines.push(decl('--xp-danger-bg', palette.dangerBg));
    if (palette.dangerBorder) lines.push(decl('--xp-danger-border', palette.dangerBorder));
  }
  return lines;
}

/**
 * Build the one generated stylesheet.
 *
 * @param {ReturnType<typeof derivePalette>} palette
 * @param {object} options
 * @param {boolean} options.accentChanged     accent differs from the theme's own
 * @param {'theme'|'tint'|'custom'} options.background
 * @param {string} options.font               resolved font-family stack ('' = keep)
 * @param {boolean} options.siteSkin
 * @param {boolean} options.siteFont
 * @param {boolean} options.forcedTheme
 * @param {Record<string, string>} options.siteTokens  token role → CSS property
 */
export function buildAppearanceCss(palette, options = {}) {
  const {
    accentChanged = false,
    background = 'theme',
    font = '',
    siteSkin = false,
    siteFont = false,
    forcedTheme = false,
    siteTokens = {},
  } = options;

  const blocks = [];
  const xp = [];
  if (font) xp.push(decl('--xp-font', font));
  xp.push(...xpDeclarations(palette, { accentChanged, background }));
  if (xp.length) blocks.push(`html {\n${xp.join('\n')}\n}`);

  if (siteSkin) {
    const tokenDecls = [];
    if (siteTokens && Object.keys(siteTokens).length) {
      const values = {
        bgPrimary: palette.surface,
        bgSecondary: palette.elevated,
        bgTertiary: mixHex(palette.elevated, palette.fg, 0.04),
        bgInputs: palette.inputBg,
        bgModal: palette.surface,
        bgSheets: palette.elevated,
        fgPrimary: palette.fg,
        fgSecondary: palette.fgMuted,
        fgTertiary: mixHex(palette.fgMuted, palette.surface, 0.25),
        fgBrand: palette.accent,
        fgOnBrand: palette.onAccent,
        btnBrand: palette.accent,
        btnBrandHover: palette.accentHover,
        btnBrandPressed: mixHex(palette.accent, '#000000', 0.16),
        borderNormal: palette.border,
        borderDivider: palette.border,
      };
      for (const [role, property] of Object.entries(siteTokens)) {
        if (role === 'fontSans') continue;
        const value = values[role];
        if (property && value) tokenDecls.push(decl(property, value));
      }
    }
    if (siteFont && font) {
      const fontToken = siteTokens?.fontSans;
      if (fontToken) tokenDecls.push(decl(fontToken, font));
    }
    if (forcedTheme || background !== 'theme') {
      tokenDecls.push(decl('color-scheme', isLight(palette.surface) ? 'light' : 'dark'));
    }
    // The document itself is the scroller and X paints the canvas on `:root`
    // (`background-color: #000` in its dark theme), while `body` is only as
    // tall as the first viewport: a body-only paint leaves everything below
    // the fold in X's own colour. Paint the root as well.
    blocks.push(
      `html[data-xp-skin] {\n${[decl('background-color', palette.surface), ...tokenDecls].join('\n')}\n}`,
    );

    const body = [
      decl('background-color', palette.surface),
      decl('color', palette.fg),
    ];
    if (siteFont && font) body.push(decl('font-family', font));
    blocks.push(`html[data-xp-skin] body {\n${body.join('\n')}\n}`);
  }

  return blocks.join('\n\n');
}

/** Convenience: resolve the font stack from a settings section. */
export function paletteFont(section) {
  return resolveFont(section?.font, section?.fontCustom);
}
