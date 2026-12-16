import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/**
 * A photo wrapped in an outbound link opens the gallery instead of following
 * the link, and the gallery's top bar carries the link in an accent button.
 * The switch `photoGalleryLinks` (on by default) turns the interception off, so
 * the branch order in `onClick` matters: the gallery must be claimed only after
 * the switch is known, and the event must be left alone otherwise.
 */

const gallery = readFileSync(new URL('../src/features/media/gallery.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles/gallery.css', import.meta.url), 'utf8');

function bodyOf(source, name) {
  const match = source.match(new RegExp(`function ${name}\\([^)]*\\) \\{([\\s\\S]*?)\\n\\}`));
  return match?.[1] ?? '';
}

test('the switch is checked before the gallery claims the click', () => {
  const onClick = bodyOf(gallery, 'onClick');
  const gate = onClick.indexOf('photoGalleryLinks');
  assert.ok(gate !== -1, 'onClick reads photoGalleryLinks');
  assert.ok(gate < onClick.indexOf('preventDefault'), 'the link gate comes before preventDefault');
  assert.match(onClick, /\.link\s*&&\s*!cfg\(\)\.photoGalleryLinks/, 'only linked photos opt out');
});

test('slides carry the outbound link of their photo', () => {
  const slide = bodyOf(gallery, 'slideOf');
  assert.match(slide, /link:\s*linkOf\(img\)/);
});

test('a photo reported as its own media host is collected', () => {
  // Without photosOf the linked post never opens: querySelectorAll(PHOTO_IMG)
  // is empty for an <img> host.
  const collect = bodyOf(gallery, 'collect');
  assert.match(collect, /photosOf\(candidate\.el\)/);
  assert.doesNotMatch(collect, /querySelectorAll\(PHOTO_IMG\)/);
});

test('the link button follows the current slide', () => {
  const show = bodyOf(gallery, 'show');
  assert.match(show, /linkButton\.hidden\s*=\s*!link/, 'hidden when the slide has no link');
  assert.match(show, /photoGalleryLinks/, 'the switch also covers the pill');
  assert.match(show, /linkButton\.href\s*=\s*link\.href/);
  assert.match(show, /linkHost\.textContent\s*=\s*link\.host/, 'the pill names the destination');
  assert.match(show, /removeAttribute\('href'\)/, 'no stale href left behind');
});

test('the link button opens in a new tab and keeps the click from the stage', () => {
  assert.match(gallery, /linkButton\.target\s*=\s*'_blank'/);
  assert.match(gallery, /linkButton\.rel\s*=\s*'noopener noreferrer'/);
  const build = gallery.slice(gallery.indexOf("const linkButton"), gallery.indexOf("const bar ="));
  assert.match(build, /stopPropagation\(\)/);
});

test('the link pill is accent-filled and hides with the hidden attribute', () => {
  const rule = css.match(/\.xp-gallery__link\s*\{([^}]*)\}/s)?.[1] ?? '';
  assert.match(rule, /background:\s*var\(--xp-accent/);
  assert.match(rule, /color:\s*var\(--xp-on-accent/);
  assert.match(css, /\.xp-gallery__link\[hidden\]\s*\{\s*display:\s*none;?\s*\}/);
});
