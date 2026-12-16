import { dom } from '../../core/compat/index.js';

/**
 * Post photos are served from `pbs.twimg.com/media/…`; avatars, banners and
 * link-card images are not, so this marker separates them inside a media host
 * the compat layer already resolved.
 */
export const PHOTO_IMG = 'img[src*="pbs.twimg.com/media/"]';

/** A blur warning is revealed/removed rarely; walking every ancestor's computed style is expensive. */
const BLUR_TTL_MS = 1000;
const blurCheckedAt = new WeakMap();

/**
 * Sensitive-content photos stay behind X's own warning: a blurred ancestor
 * means the photo must not be shown in the gallery.
 */
export function isBlurred(img, host) {
  // Unit tests run without a layout engine.
  if (typeof getComputedStyle !== 'function') return false;
  const now = performance.now();
  const cached = blurCheckedAt.get(img);
  // The walk stops at `host`: the same image checked against another host is a
  // different answer, so the cache only answers for the host it was built for.
  if (cached && cached.host === host && now - cached.at < BLUR_TTL_MS) return cached.blurred;
  // A linked photo is reported as its own host, and the blur sits on a wrapper
  // above it: keep walking to the post around the photo in that case.
  const stop = host === img ? img.closest?.('article') || host : host;
  let blurred = false;
  for (let node = img; node && node !== stop?.parentElement; node = node.parentElement) {
    if (/blur/.test(getComputedStyle(node).filter)) {
      blurred = true;
      break;
    }
  }
  blurCheckedAt.set(img, { at: now, blurred, host });
  return blurred;
}

/**
 * The photo a click landed on inside a media host. A host usually holds one
 * photo, but a modern photo grid packs several into one media block, so the
 * click has to pick one: the image itself or the wrapper around it.
 * @returns {HTMLImageElement | null}
 */
export function photoAt(host, target) {
  const images = photosOf(host);
  if (images.length <= 1) return images[0] || null;
  return (
    images.find(
      (img) => img === target || img.contains?.(target) || img.parentElement?.contains?.(target),
    ) || images[0]
  );
}

/**
 * Post photos inside a media host. A host is normally a block that holds the
 * images, but the modern build falls back to reporting the `<img>` itself when
 * a photo lost its engagement wrapper (a linked or promoted photo), so the
 * host may be the photo.
 * @returns {HTMLImageElement[]}
 */
export function photosOf(host) {
  if (!host) return [];
  const own = host.matches?.(PHOTO_IMG) ? [host] : [];
  const nested = [...(host.querySelectorAll?.(PHOTO_IMG) || [])].filter(
    (img) => !own.includes(img),
  );
  return [...own, ...nested];
}

/**
 * Images of the post photos under `root`, each once. Quotes count: their photos
 * are post photos too.
 * @returns {HTMLImageElement[]}
 */
export function feedPhotoImages(root = document, api = dom) {
  const images = new Set();
  for (const article of api.getArticles(root)) {
    for (const host of api.getMediaHosts(article)) {
      if (host.kind !== 'photo') continue;
      for (const img of photosOf(host.el)) images.add(img);
    }
  }
  return [...images];
}

/**
 * Photos of the post itself in display order, for the gallery's post
 * navigation: video hosts, quoted posts and photos behind a sensitive-content
 * warning are left out.
 * @returns {HTMLImageElement[]}
 */
export function articlePhotoImages(article, api = dom) {
  if (!article) return [];
  const images = [];
  for (const host of api.getMediaHosts(article)) {
    if (host.kind !== 'photo' || host.owner !== 'main') continue;
    for (const img of photosOf(host.el)) {
      if (!isBlurred(img, host.el)) images.push(img);
    }
  }
  return images;
}
