/**
 * Small color toolkit for the appearance feature.
 *
 * Everything here is pure and works on `#rrggbb` strings: parsing, mixing,
 * luminance, contrast and picking readable text. The schema only stores hex
 * colors, so no CSS color syntax has to be understood at runtime.
 */

const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
const BLACK = '#000000';
const WHITE = '#ffffff';

const clampByte = (value) => Math.max(0, Math.min(255, Math.round(Number(value) || 0)));

/** `#rgb` / `#rrggbb` / bare hex → `#rrggbb`; anything else → `fallback`. */
export function normalizeHex(value, fallback = BLACK) {
  const text = String(value ?? '').trim();
  const match = text.match(HEX_RE);
  if (!match) return fallback;
  const hex = match[1].toLowerCase();
  return hex.length === 3
    ? `#${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`
    : `#${hex}`;
}

/** `#rrggbb` → `{ r, g, b }`, or null. */
export function parseHex(value) {
  const hex = normalizeHex(value, '');
  if (!hex) return null;
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
  };
}

/** `{ r, g, b }` → `#rrggbb`. */
export function toHex({ r, g, b }) {
  const part = (byte) => clampByte(byte).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

/** Mix `amount` of `to` into `from` (0 = from, 1 = to). */
export function mixHex(from, to, amount) {
  const a = parseHex(from) ?? parseHex(BLACK);
  const b = parseHex(to) ?? parseHex(BLACK);
  const t = Math.max(0, Math.min(1, Number(amount) || 0));
  return toHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  });
}

/** `#rrggbb` → `rgba(r, g, b, alpha)`. */
export function rgba(color, alpha) {
  const rgb = parseHex(color) ?? parseHex(BLACK);
  const a = Math.max(0, Math.min(1, Number(alpha) || 0));
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${a})`;
}

/** WCAG relative luminance (0 black … 1 white). */
export function relativeLuminance(color) {
  const rgb = parseHex(color);
  if (!rgb) return 0;
  const channel = (value) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

/** WCAG contrast ratio between two opaque colors (1 … 21). */
export function contrastRatio(a, b) {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const light = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (light + 0.05) / (dark + 0.05);
}

/** Whether a surface should be treated as light. */
export function isLight(color) {
  return relativeLuminance(color) > 0.45;
}

/**
 * Readable text on `background`. Candidates are a preference order: the first
 * one that reaches `minimum` wins (so the UI keeps its theme's text color and
 * only falls back to pure black / white when it has to); otherwise the highest
 * contrast wins.
 */
export function bestTextColor(
  background,
  candidates = ['#0f1419', '#e7e9ea', '#000000', '#ffffff'],
  minimum = 4.5,
) {
  let best = candidates[0] || WHITE;
  let score = contrastRatio(best, background);
  for (const candidate of candidates) {
    const next = contrastRatio(candidate, background);
    if (next >= minimum) return candidate;
    if (next > score) {
      best = candidate;
      score = next;
    }
  }
  return best;
}

/**
 * `color` when it reads on `background`, otherwise the closest darker / lighter
 * variant that reaches `minimum` — the smallest step wins, so muted text stays
 * muted instead of jumping to pure white. Falls back to plain readable text
 * when no mix helps (for example an accent close to the surface luminance that
 * cannot reach 3:1 without losing its hue entirely).
 */
export function ensureContrast(color, background, minimum = 3) {
  if (contrastRatio(color, background) >= minimum) return color;
  let best = color;
  let score = contrastRatio(color, background);
  for (const step of [0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1]) {
    let candidate = color;
    let next = score;
    for (const target of [BLACK, WHITE]) {
      const mixed = mixHex(color, target, step);
      const ratio = contrastRatio(mixed, background);
      if (ratio > next) {
        candidate = mixed;
        next = ratio;
      }
    }
    if (next >= minimum) return candidate;
    if (next > score) {
      best = candidate;
      score = next;
    }
  }
  return score >= minimum ? best : bestTextColor(background);
}
