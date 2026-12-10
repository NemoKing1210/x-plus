/**
 * X sets theme via color-scheme / background on <html>, and sometimes
 * `data-color-mode` / class tokens. Mirror into data-xp-theme for our UI (see THEME_ATTR).
 *
 * Themes: light | dim (#15202b) | dark / lights-out (#000).
 */

import { THEME_ATTR } from './constants.js';

/** @typedef {'light' | 'dim' | 'dark'} XpTheme */

function luminanceFromRgb(r, g, b) {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function parseBgRgb(bg) {
  if (!bg || bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)') return null;
  const rgb = bg.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (!rgb) return null;
  return {
    r: Number(rgb[1]),
    g: Number(rgb[2]),
    b: Number(rgb[3]),
  };
}

function parseBgLuminance(bg) {
  const rgb = parseBgRgb(bg);
  if (!rgb) return null;
  return luminanceFromRgb(rgb.r, rgb.g, rgb.b);
}

/**
 * Classify a page background into X’s three themes.
 * Dim (~#15202b) sits between near-black lights-out and light.
 * @returns {XpTheme | null}
 */
function themeFromBackground(bg) {
  const rgb = parseBgRgb(bg);
  if (!rgb) return null;
  const lum = luminanceFromRgb(rgb.r, rgb.g, rgb.b);
  if (lum > 0.55) return 'light';
  // Near-black lights out
  if (lum < 0.04) return 'dark';
  // Dim blue-gray band (typical #15202b ≈ lum 0.11)
  if (lum >= 0.04 && lum <= 0.28) {
    // Prefer dim when blue channel is competitive (X dim is cool navy)
    if (rgb.b >= rgb.r - 5) return 'dim';
    return 'dark';
  }
  return 'dark';
}

function explicitThemeToken(raw) {
  if (!raw) return null;
  const v = String(raw).toLowerCase().trim();
  if (v === 'light' || v === 'dim' || v === 'dark') return v;
  if (v === 'lights-out' || v === 'lightsout' || v === 'black') return 'dark';
  return null;
}

/** @returns {XpTheme} */
export function detectPageTheme() {
  const root = document.documentElement;
  const body = document.body;

  const explicit =
    explicitThemeToken(root.getAttribute('data-color-mode')) ||
    explicitThemeToken(root.getAttribute('data-theme')) ||
    explicitThemeToken(body?.getAttribute?.('data-color-mode')) ||
    explicitThemeToken(body?.getAttribute?.('data-theme'));
  if (explicit) return explicit;

  const classBlob = `${root.className || ''} ${body?.className || ''}`.toLowerCase();
  if (/\bdim\b/.test(classBlob)) return 'dim';
  if (/\blights?-?out\b/.test(classBlob)) return 'dark';

  for (const el of [body, root]) {
    if (!el) continue;
    const fromBg = themeFromBackground(getComputedStyle(el).backgroundColor);
    if (fromBg) return fromBg;
  }

  const scheme = getComputedStyle(root).colorScheme || '';
  if (/\blight\b/i.test(scheme) && !/\bdark\b/i.test(scheme)) return 'light';
  if (/\bdark\b/i.test(scheme) && !/\blight\b/i.test(scheme)) return 'dark';

  if (window.matchMedia?.('(prefers-color-scheme: light)')?.matches) return 'light';
  return 'dark';
}

/** @param {XpTheme} [theme] */
export function applyPageTheme(theme = detectPageTheme()) {
  return commit(theme);
}

/**
 * Force the palette X Plus uses (Appearance → Theme). While a theme is forced
 * X's own flips are ignored; `null` restores following X. `data-xp-theme` is
 * still the single source of truth, so `tokens.css`, the boot veil and the
 * screenshot background all see the effective theme.
 * @param {XpTheme | null} theme
 */
export function setForcedTheme(theme) {
  forcedTheme = normalizeTheme(theme);
  return commit(detectPageTheme());
}

/** @returns {XpTheme | null} */
export function getForcedTheme() {
  return forcedTheme;
}

/* ------------------------------------------------------------------ */
/* Effective theme state                                               */
/* ------------------------------------------------------------------ */

let forcedTheme = null;
let lastTheme = null;
let themeListener = null;

/** @returns {XpTheme | null} */
function normalizeTheme(theme) {
  return theme === 'light' || theme === 'dim' || theme === 'dark' ? theme : null;
}

/** Apply the effective theme and notify the observer only when it changed. */
function commit(theme) {
  const next = forcedTheme || normalizeTheme(theme) || 'dark';
  const root = document.documentElement;
  if (root && root.getAttribute(THEME_ATTR) !== next) {
    root.setAttribute(THEME_ATTR, next);
  }
  const changed = next !== lastTheme;
  lastTheme = next;
  if (changed) themeListener?.(next);
  return next;
}

/**
 * Whether a batch only rewrote our own `--xp-*` custom properties. The script
 * writes dock widths and Shorts geometry onto `<html>`; without this filter
 * every such write would run a full computed-style theme detection.
 */
function onlyOurStyle(records) {
  for (const record of records) {
    if (record.attributeName !== 'style') return false;
    const strip = (value) =>
      (value || '')
        .split(';')
        .map((part) => part.trim())
        .filter((part) => part && !part.startsWith('--xp-'))
        .join(';');
    if (strip(record.oldValue) !== strip(record.target.getAttribute('style'))) return false;
  }
  return records.length > 0;
}

/** Watch X theme flips on <html>/<body>. */
export function observePageTheme(onChange) {
  const initial = applyPageTheme();
  themeListener = typeof onChange === 'function' ? onChange : null;
  onChange?.(initial);

  // X mutates class/style on <html> and <body> in bursts (and our own theme
  // attribute would re-trigger a synchronous detection): coalesce into a frame.
  let scheduled = 0;
  const run = () => {
    if (scheduled) return;
    scheduled = requestAnimationFrame(() => {
      scheduled = 0;
      // commit() (inside applyPageTheme) emits only when the effective theme
      // actually changed, so a forced theme ignores X's flips entirely.
      applyPageTheme();
    });
  };

  const observer = new MutationObserver((records) => {
    // Our own `--xp-*` writes are not a theme change.
    if (onlyOurStyle(records)) return;
    run();
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeOldValue: true,
    attributeFilter: ['class', 'style', 'data-color-mode', 'data-theme'],
  });
  if (document.body) {
    observer.observe(document.body, {
      attributes: true,
      attributeOldValue: true,
      attributeFilter: ['class', 'style', 'data-color-mode', 'data-theme'],
    });
  }

  const mql = window.matchMedia?.('(prefers-color-scheme: dark)');
  mql?.addEventListener?.('change', run);

  return () => {
    if (scheduled) cancelAnimationFrame(scheduled);
    observer.disconnect();
    mql?.removeEventListener?.('change', run);
    if (themeListener === onChange) themeListener = null;
  };
}

