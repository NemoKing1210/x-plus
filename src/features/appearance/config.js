/**
 * Appearance options: the values the settings schema and the palette builder
 * share. Pure data — `scripts/check-i18n.mjs` imports it to register the
 * generated label keys.
 */

/** Theme choices; `auto` follows the theme X is in. */
export const THEMES = ['auto', 'light', 'dim', 'dark'];

/** How the surface color is chosen. */
export const BACKGROUND_MODES = ['theme', 'tint', 'custom'];

/** Font choices; `site` matches X's own font. */
export const FONT_MODES = ['default', 'site', 'system', 'serif', 'mono', 'custom'];

export const DEFAULT_ACCENT = '#1d9bf0';

/** Curated accent swatches shown above the color picker. */
export const ACCENT_PRESETS = [
  { id: 'blue', color: '#1d9bf0' },
  { id: 'violet', color: '#7856ff' },
  { id: 'pink', color: '#f91880' },
  { id: 'red', color: '#f4212e' },
  { id: 'orange', color: '#ff7a00' },
  { id: 'yellow', color: '#ffd400' },
  { id: 'green', color: '#00ba7c' },
  { id: 'teal', color: '#00b8d4' },
  { id: 'slate', color: '#536471' },
];

/** Locally available font stacks; no font is downloaded. */
export const FONT_STACKS = {
  default:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  site: "var(--x-font-sans, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif)",
  system: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  serif: "Georgia, 'Times New Roman', Times, serif",
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
};

/** Attributes and ids used by the generated stylesheet. */
export const STYLE_ID = 'xp-appearance-style';
export const SKIN_ATTR = 'data-xp-skin';
export const GLASS_ATTR = 'data-xp-glass';
export const REDUCE_MOTION_ATTR = 'data-xp-reduce-motion';

/** A font value is a list of plain family names; declarations cannot be injected. */
const FONT_VALUE_RE = /^[a-zA-Z0-9\s,'"_-]+$/;

/** @param {string} value */
export function isValidFont(value) {
  const text = String(value ?? '').trim();
  return text.length > 0 && text.length <= 120 && FONT_VALUE_RE.test(text);
}

/** Resolve the chosen font to a CSS font-family stack. */
export function resolveFont(font, custom = '') {
  if (font === 'custom') return isValidFont(custom) ? custom.trim() : FONT_STACKS.default;
  return FONT_STACKS[font] || FONT_STACKS.default;
}
