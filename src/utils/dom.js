import { OWN_SELECTOR, UI_ATTR } from '../core/constants.js';

/**
 * Create an element. `className` may be empty; `text` becomes textContent.
 * Every element made through `el()` is flagged as our own UI so DOM scans
 * never react to it.
 */
export function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  node.setAttribute(UI_ATTR, '');
  return node;
}

/** True for nodes that are (or live inside) our own UI or an enhanced post. */
export function isOwnNode(node) {
  const element = node?.nodeType === 1 ? node : node?.parentElement;
  return Boolean(element?.closest?.(OWN_SELECTOR));
}

/**
 * Whether a node is actually on screen. X keeps closed menus, dialogs and
 * composers in the DOM, so "the element exists" is not "it is open".
 */
export function isVisible(node) {
  if (!node?.getClientRects) return false;
  return node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden';
}

/**
 * Debounce `fn`. With `maxWait > 0` the call is also forced once `maxWait`
 * has passed since the first call of the current burst, even if calls keep
 * arriving: the shared DOM scan needs that bound, because X's timeline can
 * mutate faster than the debounce and postpone every rescan indefinitely.
 */
export function debounce(fn, wait, maxWait = 0) {
  let timer = 0;
  let firstAt = -1;
  let lastArgs = null;
  let lastThis = null;

  const run = () => {
    timer = 0;
    firstAt = -1;
    const args = lastArgs;
    const context = lastThis;
    lastArgs = null;
    lastThis = null;
    fn.apply(context, args);
  };

  const debounced = function debounced(...args) {
    lastArgs = args;
    lastThis = this;
    const now = Date.now();
    if (firstAt < 0) firstAt = now;
    clearTimeout(timer);
    let delay = wait;
    if (maxWait > 0) {
      const remaining = Math.max(0, firstAt + maxWait - now);
      if (remaining < delay) delay = remaining;
    }
    timer = setTimeout(run, delay);
  };

  debounced.cancel = () => {
    clearTimeout(timer);
    timer = 0;
    firstAt = -1;
    lastArgs = null;
    lastThis = null;
  };
  return debounced;
}

/** Iterate arrays and array-likes (NodeList, mutation lists) alike. */
export function each(list, visit) {
  for (let i = 0; i < list.length; i += 1) visit(list[i], i);
}

const FOCUSABLE_SELECTOR =
  'a[href], area[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

/**
 * Keep Tab / Shift+Tab inside `container`. Returns a function that removes the
 * listener. The container itself should be focusable (`tabIndex = -1`) so that
 * focus starts inside the modal.
 */
export function trapFocus(container) {
  const onKey = (event) => {
    if (event.key !== 'Tab') return;
    const items = [...container.querySelectorAll(FOCUSABLE_SELECTOR)].filter(
      (node) => !node.hidden && node.getClientRects().length > 0,
    );
    if (!items.length) {
      event.preventDefault();
      container.focus?.();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    const outside = !container.contains(active) || active === container;
    if (event.shiftKey) {
      if (outside || active === first) {
        event.preventDefault();
        last.focus();
      }
    } else if (outside || active === last) {
      event.preventDefault();
      first.focus();
    }
  };
  container.addEventListener('keydown', onKey);
  return () => container.removeEventListener('keydown', onKey);
}

/** `fn` once the DOM is ready to be touched. */
export function whenReady(fn) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', fn, { once: true });
  } else {
    fn();
  }
}

/**
 * Stop X's post-open handlers without killing our own click: swallow the
 * pointer sequence on the element in the capture phase.
 */
const QUIET_POINTER_EVENTS = [
  'auxclick',
  'mousedown',
  'mouseup',
  'pointerdown',
  'pointerup',
  'touchstart',
  'touchend',
];

export function silencePointerEvents(target) {
  const quiet = (event) => event.stopPropagation();
  for (const type of QUIET_POINTER_EVENTS) {
    target.addEventListener(type, quiet, true);
  }
}
