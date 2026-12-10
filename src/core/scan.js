import { NAVIGATION_POLL_MS, POST_PAGE_ATTR, SCAN_DEBOUNCE_MS, SCAN_MAX_WAIT_MS, UI_ATTR } from './constants.js';
import { emit } from './bus.js';
import { Codes, logError } from './debug.js';
import { debounce } from '../utils/dom.js';

/**
 * Shared DOM observation. One MutationObserver feeds every consumer; added
 * nodes that are our own UI are ignored so injected chrome never causes
 * rescans of itself.
 *
 * A batch is relevant when:
 *  - X added an element outside our injected UI — this includes changes inside
 *    an enhanced post (`data-xp-post`), because X re-renders text and native
 *    translation there and the feature must reconcile it;
 *  - a node carrying our UI (or an enhanced post) was removed — X's reconciler
 *    can drop a button without adding anything, and it must be re-mounted.
 */

const subscribers = new Set();
/** Consumers that need the raw records (declutter, filtering), not a debounced rescan. */
const recordSubscribers = new Set();
let observer = null;
let navigationHooked = false;
let lastUrl = '';

/** Our injected chrome only: an enhanced post's subtree is not "ours". */
const OUR_UI = `[${UI_ATTR}]`;
const ENHANCED = '[data-xp-post]';
const ANY_MARK = `${OUR_UI}, ${ENHANCED}`;

function isOurUi(node) {
  const element = node?.nodeType === 1 ? node : node?.parentElement;
  return Boolean(element?.closest?.(OUR_UI));
}

/** A removed node can be detached, so inspect its own subtree instead of ancestors. */
function carriesMark(node) {
  if (node?.nodeType !== 1) return false;
  return Boolean(node.matches?.(ANY_MARK) || node.querySelector?.(ANY_MARK));
}

/**
 * Whether a mutation batch deserves a rescan. Exported for tests.
 * @param {MutationRecord[]} mutations
 * @returns {boolean}
 */
export function isRelevantMutation(mutations) {
  for (const mutation of mutations) {
    for (let i = 0; i < mutation.addedNodes.length; i += 1) {
      const node = mutation.addedNodes[i];
      if (node.nodeType === 1 && !isOurUi(node)) return true;
    }
    for (let i = 0; i < mutation.removedNodes.length; i += 1) {
      if (carriesMark(mutation.removedNodes[i])) return true;
    }
  }
  return false;
}

function ensureObserver() {
  if (observer) return;
  observer = new MutationObserver((mutations) => {
    // Raw-record consumers run first and for every batch: they do their own
    // filtering (a declaration rule may need a removal the scan itself ignores).
    for (const subscriber of recordSubscribers) {
      try {
        subscriber(mutations);
      } catch (error) {
        logError(Codes.SCAN_SUBSCRIBER, 'a DOM mutation subscriber failed', { error });
      }
    }
    if (!isRelevantMutation(mutations)) return;
    // Iterate the Set directly: no array copy on every mutation batch.
    for (const subscriber of subscribers) subscriber.schedule();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
}

/**
 * Subscribe to relevant DOM changes. `wait` is the per-subscriber debounce;
 * latency-sensitive consumers (portaled menus) pass a small value, and
 * `maxWait` bounds how long a steady mutation stream can postpone the call.
 * @returns {() => void} unsubscribe
 */
export function onMutation(callback, wait = SCAN_DEBOUNCE_MS, maxWait = 0) {
  const subscriber = { schedule: debounce(callback, wait, maxWait) };
  subscribers.add(subscriber);
  ensureObserver();
  return () => {
    subscriber.schedule.cancel();
    subscribers.delete(subscriber);
  };
}

/**
 * Subscribe to the raw mutation batches of the shared observer. Used by the
 * features that must react synchronously (before paint) or that filter the
 * records themselves; every other consumer should prefer `onMutation`.
 * @param {(records: MutationRecord[]) => void} callback
 * @returns {() => void} unsubscribe
 */
export function onRecords(callback) {
  recordSubscribers.add(callback);
  ensureObserver();
  return () => recordSubscribers.delete(callback);
}

/* ------------------------------------------------------------------ */
/* Scan epochs                                                         */
/* ------------------------------------------------------------------ */

let epoch = 0;
let activeEpoch = 0;

/**
 * The epoch of the scan currently running, or `0` outside a scan. The compat
 * resolver memoizes page answers and negative element answers for one epoch:
 * several features asking the same question during one scan share the work,
 * while the next scan still sees a page that changed in between.
 */
export function getScanEpoch() {
  return activeEpoch;
}

/** Run the `scan` hook as one epoch. */
function runScan(root) {
  epoch += 1;
  activeEpoch = epoch;
  try {
    emit('scan', root);
  } finally {
    activeEpoch = 0;
  }
}

/** Fire the debounced scan event on every DOM change. */
export function startScanning() {
  onMutation(() => runScan(document), SCAN_DEBOUNCE_MS, SCAN_MAX_WAIT_MS);
}

/** Request an immediate full rescan (after a settings change, navigation, …). */
export function scanNow() {
  runScan(document);
}

function patchHistory(type, notify) {
  const original = history[type];
  if (typeof original !== 'function') return;
  history[type] = function patched(...args) {
    const result = original.apply(this, args);
    // Before X renders the new route: the opened post must match its rules on
    // the first frame, not after the debounced scan.
    syncPostPage();
    notify();
    return result;
  };
}

const POST_PATH = /\/status\/\d+(?:[/?#]|$)/;

/**
 * Whether `pathname` is a single-post page. Exported for tests.
 * @param {string} [pathname]
 * @returns {boolean}
 */
export function isPostPage(pathname = typeof location === 'undefined' ? '' : location.pathname) {
  return POST_PATH.test(pathname || '');
}

/**
 * Keep `<html data-xp-post-page>` in sync with the URL. The opened post is
 * rendered outside a timeline cell — first directly under the column, then in a
 * list — so the post-appearance rules key off this marker instead of the cell.
 * Called at document-start and synchronously from the History API hooks, before
 * X renders the route, so the focus rules match the first painted frame.
 *
 * @param {Element} [root]       defaults to `<html>`
 * @param {string} [pathname]    defaults to `location.pathname`
 * @returns {boolean} whether the marker is on
 */
export function syncPostPage(root, pathname) {
  const target = root || (typeof document === 'undefined' ? null : document.documentElement);
  if (!target) return false;
  const on = isPostPage(pathname);
  const has = target.hasAttribute(POST_PAGE_ATTR);
  if (on && !has) target.setAttribute(POST_PAGE_ATTR, '');
  else if (!on && has) target.removeAttribute(POST_PAGE_ATTR);
  return on;
}

/** X is a client-side SPA: combine History API hooks, popstate and URL polling. */
export function startNavigationWatch() {
  if (navigationHooked) return;
  navigationHooked = true;
  lastUrl = location.href;
  syncPostPage();

  const check = () => {
    // Nothing can be rendered while the tab is hidden; catch up on return.
    if (document.hidden) return;
    syncPostPage();
    if (location.href === lastUrl) return;
    lastUrl = location.href;
    emit('navigate', lastUrl);
    runScan(document);
  };
  const notify = debounce(check, 80);
  const onPopState = () => {
    syncPostPage();
    notify();
  };

  window.addEventListener('popstate', onPopState, true);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) check();
  });
  patchHistory('pushState', notify);
  patchHistory('replaceState', notify);
  setInterval(check, NAVIGATION_POLL_MS);
}
