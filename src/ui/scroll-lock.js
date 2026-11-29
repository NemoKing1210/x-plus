/**
 * Page scroll lock shared by modal overlays. Locks are counted so nested
 * overlays release in order; the scroll position is put back on unlock.
 *
 * The lock only hides the viewport's overflow (on `html`, see base.css). It
 * must not take the body out of flow or hide its overflow: X's timeline is
 * virtualised against the document's height, and a `position: fixed` body (or
 * an `overflow: hidden` body under the locked root) collapsed it from ten
 * thousand pixels to one screen, so X dropped its cells and fetched the feed
 * again — closing the gallery "refreshed" the timeline. Hiding the viewport's
 * overflow leaves the document as tall as it was, keeps the scroll offset and
 * stops the user from scrolling it; only programmatic scrolling still works.
 */

const LOCK_CLASS = 'xp-scroll-lock';

let depth = 0;
let savedY = 0;

export function lockPageScroll() {
  depth += 1;
  if (depth > 1) return;
  const html = document.documentElement;
  if (!document.body) return;
  savedY = window.scrollY || html.scrollTop || 0;
  html.classList.add(LOCK_CLASS);
}

export function unlockPageScroll() {
  depth = Math.max(0, depth - 1);
  if (depth > 0) return;
  const html = document.documentElement;
  if (!document.body || !html.classList.contains(LOCK_CLASS)) return;
  html.classList.remove(LOCK_CLASS);
  // Hiding the overflow does not move the page, but put it back if something did.
  if ((window.scrollY || 0) !== savedY) window.scrollTo(0, savedY);
}

/**
 * While a lock is held, make the current offset the one the release keeps.
 * An overlay that scrolls the page on purpose — the gallery following the post
 * reached with ↑ / ↓ — must not be pulled back to where it was opened.
 */
export function keepPageScroll() {
  if (!depth) return;
  savedY = window.scrollY || document.documentElement?.scrollTop || 0;
}
