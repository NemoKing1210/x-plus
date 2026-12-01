/**
 * Applies Appearance to the page.
 *
 * Everything lives in one generated `<style>` plus three attributes on
 * `<html>`, so applying is idempotent and cleaning up (disable / Cancel) is a
 * single path. The palette is derived from the theme's own `--xp-*` values,
 * which are read from the document so a palette change in `tokens.css` keeps
 * working; the generated sheet disables itself for that read so it never
 * reads back its own overrides.
 */

import { getThemeTokens } from '../../core/compat/index.js';
import { normalizeHex } from '../../utils/color.js';
import { setForcedTheme } from '../../core/theme.js';
import {
  BACKGROUND_MODES,
  DEFAULT_ACCENT,
  FONT_MODES,
  GLASS_ATTR,
  REDUCE_MOTION_ATTR,
  SKIN_ATTR,
  STYLE_ID,
  THEMES,
  resolveFont,
} from './config.js';
import { basePalette, buildAppearanceCss, derivePalette } from './palette.js';

/** Palette roles and the CSS variable each is read from. */
const LIVE_VARS = {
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

function styleNode() {
  return document.getElementById(STYLE_ID);
}

/** A style element we own, created on first use. */
function ensureStyle() {
  let node = styleNode();
  if (!node) {
    node = document.createElement('style');
    node.id = STYLE_ID;
    (document.head || document.documentElement)?.appendChild(node);
  }
  return node;
}

/**
 * The theme's own palette, read from the document. The generated sheet is
 * disabled for the read: otherwise every value would come back as the
 * override we wrote last time (a tinted surface would keep tinting itself).
 */
function readBase(theme) {
  const root = document.documentElement;
  if (!root || typeof getComputedStyle !== 'function') return basePalette(theme);
  const node = styleNode();
  const wasDisabled = node?.disabled === true;
  if (node) node.disabled = true;
  try {
    const style = getComputedStyle(root);
    const live = {};
    for (const [role, property] of Object.entries(LIVE_VARS)) {
      const value = style.getPropertyValue(property).trim();
      if (value) live[role] = value;
    }
    return basePalette(theme, live);
  } catch {
    return basePalette(theme);
  } finally {
    if (node) node.disabled = wasDisabled;
  }
}

function setFlag(root, name, on) {
  if (!root) return;
  if (on) root.setAttribute(name, 'on');
  else root.removeAttribute(name);
}

/** Remove every trace of Appearance (feature off, or nothing to style). */
export function clearAppearance() {
  if (typeof document === 'undefined') return;
  styleNode()?.remove();
  const root = document.documentElement;
  setFlag(root, SKIN_ATTR, false);
  setFlag(root, GLASS_ATTR, false);
  setFlag(root, REDUCE_MOTION_ATTR, false);
  setForcedTheme(null);
}

/**
 * Guard against re-entry: `setForcedTheme` emits `theme` synchronously, and the
 * theme listener re-applies the appearance. Without the guard that nested call
 * runs the whole apply again — reading the palette and rewriting the sheet —
 * and can overwrite the settings that triggered it.
 */
let applying = false;

/**
 * @param {object} section  the `appearance` settings section
 * @returns {boolean} whether anything is applied
 */
export function applyAppearance(section = {}) {
  if (typeof document === 'undefined') return false;
  if (applying) return true;
  applying = true;
  try {
    return applyAppearanceNow(section);
  } finally {
    applying = false;
  }
}

function applyAppearanceNow(section) {
  if (section?.enabled === false) {
    clearAppearance();
    return false;
  }

  const themeChoice = THEMES.includes(section?.theme) ? section.theme : 'auto';
  const theme = setForcedTheme(themeChoice === 'auto' ? null : themeChoice);
  const base = readBase(theme);
  const accent = normalizeHex(section?.accent, base.accent || DEFAULT_ACCENT);
  const background = BACKGROUND_MODES.includes(section?.background) ? section.background : 'theme';
  const backgroundCustom = normalizeHex(section?.backgroundCustom, base.surface);
  const fontMode = FONT_MODES.includes(section?.font) ? section.font : 'default';
  const font = fontMode === 'default' ? '' : resolveFont(fontMode, section?.fontCustom);
  const siteSkin = true; // Appearance enabled means X itself gets the palette.
  const siteFont = section?.siteFont === true;
  const glass = section?.glass === true;
  const reduceMotion = section?.reduceMotion === true;

  const palette = derivePalette({ theme, base, accent, background, backgroundCustom });
  const css = buildAppearanceCss(palette, {
    accentChanged: accent !== normalizeHex(base.accent, DEFAULT_ACCENT),
    background,
    font,
    siteSkin,
    siteFont,
    forcedTheme: themeChoice !== 'auto',
    siteTokens: getThemeTokens(),
  });

  const root = document.documentElement;
  setFlag(root, SKIN_ATTR, siteSkin);
  setFlag(root, GLASS_ATTR, glass);
  setFlag(root, REDUCE_MOTION_ATTR, reduceMotion);

  if (!css) {
    styleNode()?.remove();
  } else {
    const node = ensureStyle();
    if (node.textContent !== css) node.textContent = css;
  }
  return true;
}
