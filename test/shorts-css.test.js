import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CSS = readFileSync(fileURLToPath(new URL('../src/styles/shorts.css', import.meta.url)), 'utf8');

test('shorts styles the marked post surface, never the article of the page', () => {
  // On the modern build the card X rounds and colours is the cell's inner
  // <div>; the <article> inside it is narrower. Scaling or fading the article
  // grows the content inside a card that stays put (and blurs only the text).
  // The engine marks the surface via `dom.getPostSurface`.
  assert.match(CSS, /\[data-xp-shorts-surface\]/);
  assert.doesNotMatch(CSS, /article:not\(article article\)/);
  assert.doesNotMatch(CSS, /\[data-xp-shorts='[a-z]+'\] article\b/);
});

test('the grown post is let out of the wrappers X clips the feed with', () => {
  // X clips the timeline in `overflow: hidden` wrappers as wide as the column,
  // and the card scales about its middle, so half the growth is cut off at the
  // sides. The engine marks those wrappers and sets --xp-shorts-bleed from the
  // overhang; the rule must widen the clip on BOTH axes (`overflow-clip-margin`
  // is only honoured when neither axis is `hidden`), and must not re-introduce
  // clipping on a scroller.
  const rule = CSS.match(/html\[data-xp-shorts-on\] \[data-xp-shorts-unclip\] \{([^}]*)\}/s)?.[1] ?? '';
  assert.match(rule, /overflow:\s*clip\s*!important/);
  assert.match(rule, /overflow-clip-margin:\s*var\(--xp-shorts-bleed,\s*0px\)\s*!important/);
  assert.doesNotMatch(rule, /overflow-(x|y):\s*(?:hidden|auto|scroll)/);
});

test('the post transition never animates filter', () => {
  // Animating `filter: blur()` re-rasterises the whole post every frame while
  // the feed scrolls; that was the main source of stutter while stepping.
  // The blur must switch at once instead (see docs/ARCHITECTURE.md).
  const base = CSS.match(/\[data-xp-shorts-on\] \[data-xp-shorts-surface\] \{([^}]*)\}/s)?.[1] ?? '';
  assert.match(base, /transition:/);
  assert.doesNotMatch(base, /filter/);
  // The three promoted posts do not reserve a filtered layer either.
  assert.doesNotMatch(CSS, /will-change:[^;]*filter/);
});
