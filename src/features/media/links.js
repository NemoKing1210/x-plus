/**
 * Links wrapped around post photos.
 *
 * Some posts publish a photo inside an outbound link (a promoted post, a
 * product card). The gallery needs to know two things about such a photo: the
 * destination, so the viewer can offer it, and whether the photo is "linked"
 * at all, so a click can open the gallery instead of following the link.
 *
 * X's own links are not destinations here: a normal photo sits inside a
 * permalink to X's photo page (`…/status/<id>/photo/<n>`), and a click on it
 * already opens the gallery. Only links that leave X count.
 */

/** X's photo permalink, e.g. `/user/status/123/photo/2`. */
export const PHOTO_PERMALINK = /\/status\/\d+\/photo\/\d+/;

/** Hosts that belong to X itself: a link to one is not an outbound link. */
const X_HOST = /^(?:www\.)?(?:x|twitter)\.com$/i;

function currentBase() {
  return typeof location === 'undefined' ? '' : location.href;
}

/**
 * The outbound link a photo is wrapped in, if any.
 *
 * @param {Element | null} image the photo (`img`)
 * @param {string} [base] page URL used to resolve a relative href
 * @returns {{ href: string, host: string } | null}
 */
export function linkOf(image, base = currentBase()) {
  const href = image?.closest?.('a[href]')?.getAttribute?.('href');
  if (!href) return null;
  try {
    const url = new URL(href, base || undefined);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (PHOTO_PERMALINK.test(url.pathname)) return null;
    if (X_HOST.test(url.hostname)) return null;
    return { href: url.href, host: url.host };
  } catch {
    // Relative href without a usable base, or malformed: no link to offer.
    return null;
  }
}
