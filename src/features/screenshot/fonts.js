/**
 * Font mirroring for post captures.
 *
 * `modern-screenshot` renders a serialized SVG, and an SVG document can only
 * use fonts embedded in its own stylesheet. The library reads `@font-face`
 * rules from the page's stylesheets, but X serves its CSS from
 * `abs.twimg.com` cross-origin and the browser hides those rules
 * (`SecurityError`). The clone then falls back to system fonts, re-flows every
 * line at different positions under the fixed capture height and no longer
 * looks like the post: text is clipped at the bottom or padded with empty
 * space.
 *
 * Mirroring the rules into a same-origin `<style>` lets the renderer find and
 * embed the real fonts (Chirp) as data URLs. The mirrored stylesheet is inert
 * — it declares the same faces with the same sources — and is added once per
 * page, with the downloaded CSS kept for the session. This module has no DOM
 * imports at module scope: the rule parsing is unit-tested in Node
 * (`test/screenshot-fonts.test.js`).
 */

import { UI_ATTR } from '../../core/constants.js';
import { logInfo } from '../../core/debug.js';

/** Marks the mirrored stylesheet (also keeps DOM scans away from it). */
export const FONT_STYLE_ATTR = 'data-xp-fonts';

/** A slow stylesheet must not stall a capture. */
const FONT_FETCH_TIMEOUT_MS = 4_000;

/** `@font-face` blocks are flat (no nested braces), so a non-greedy match is enough. */
const FONT_FACE_RE = /@font-face\s*\{[^}]*\}/gi;
const URL_RE = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
/** Already absolute (`https:`, `data:`), protocol-relative or a fragment. */
const ABSOLUTE_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i;

/**
 * Every `@font-face` block in a stylesheet text, in source order.
 * @param {unknown} cssText
 * @returns {string[]}
 */
export function fontFaceRules(cssText) {
  return String(cssText ?? '').match(FONT_FACE_RE) ?? [];
}

/**
 * Resolve relative `url()` values against the stylesheet they came from, so a
 * rule mirrored into an inline `<style>` still points at the real font files.
 * Absolute, `data:` and protocol-relative URLs are left untouched.
 * @param {string} rule
 * @param {string} [base] stylesheet URL
 * @returns {string}
 */
export function absolutizeFontUrls(rule, base) {
  const text = String(rule ?? '');
  if (!base) return text;
  return text.replace(URL_RE, (match, quote, value) => {
    if (ABSOLUTE_RE.test(value)) return match;
    try {
      return `url(${quote}${new URL(value, base).href}${quote})`;
    } catch {
      return match;
    }
  });
}

/**
 * Hrefs of stylesheets whose rules the page cannot read, i.e. the cross-origin
 * ones whose `@font-face` rules the capture would otherwise miss. Same-origin
 * sheets are already visible to the renderer and are skipped.
 * @param {ArrayLike<{ href?: string | null, cssRules?: unknown }>} sheets
 * @returns {string[]}
 */
export function unreadableSheetHrefs(sheets) {
  const hrefs = [];
  for (const sheet of sheets || []) {
    if (!sheet?.href) continue;
    try {
      // Reading this property is what throws for a cross-origin stylesheet.
      void sheet.cssRules;
    } catch {
      hrefs.push(sheet.href);
    }
  }
  return [...new Set(hrefs)];
}

/** Fetch a stylesheet without letting a stalled request hold the capture. */
async function fetchText(url) {
  if (typeof fetch !== 'function') return '';
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), FONT_FETCH_TIMEOUT_MS) : 0;
  try {
    const response = await fetch(url, controller ? { signal: controller.signal } : undefined);
    return response.ok ? await response.text() : '';
  } catch {
    return '';
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Download the unreadable stylesheets and inject their font faces once. */
async function mirrorFontFaces(doc) {
  const hrefs = unreadableSheetHrefs(doc.styleSheets);
  if (!hrefs.length) return false;

  const texts = await Promise.all(hrefs.map((href) => fetchText(href)));
  const rules = [];
  const seen = new Set();
  texts.forEach((text, index) => {
    for (const rule of fontFaceRules(text)) {
      const resolved = absolutizeFontUrls(rule, hrefs[index]);
      if (seen.has(resolved)) continue;
      seen.add(resolved);
      rules.push(resolved);
    }
  });
  if (!rules.length) return false;

  const style = doc.createElement('style');
  style.setAttribute(UI_ATTR, '');
  style.setAttribute(FONT_STYLE_ATTR, '1');
  style.textContent = rules.join('\n');
  (doc.head || doc.documentElement).appendChild(style);
  logInfo('screenshot', `mirrored ${rules.length} font faces for the capture`);
  return true;
}

let fontsReady = false;
let fontsLoading = null;

/**
 * Make the page's webfonts readable to the capture renderer. Resolves when the
 * mirror is in place; never rejects and never blocks a capture for long. A
 * failed attempt is retried on the next capture.
 * @param {Document} [doc]
 * @returns {Promise<void>}
 */
export function ensureCaptureFonts(doc = document) {
  if (fontsReady && doc.querySelector(`style[${FONT_STYLE_ATTR}]`)) {
    return Promise.resolve();
  }
  if (fontsLoading) return fontsLoading;
  fontsLoading = mirrorFontFaces(doc)
    .catch(() => false)
    .then((ready) => {
      fontsReady = ready;
    })
    .finally(() => {
      fontsLoading = null;
    });
  return fontsLoading;
}
