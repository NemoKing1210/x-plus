import { SHORTS_CELL_ATTR, SHORTS_FOCUS_ATTR, SHORTS_SETTLED_ATTR, UI_ATTR } from '../../core/constants.js';
import { getLocale, resolveTargetLang } from '../../i18n/index.js';
import { silencePointerEvents } from '../../utils/dom.js';
import { hasTranslatablePlainText } from '../../utils/linked-text.js';
import { isAutoTranslateAllowedForHandle } from './allowlist.js';
import { hasTranslation, prefetchTranslation, translateText } from './api.js';
import { resolvePostAuthorHandle } from './author.js';
import {
  applyIdleButton,
  applyNoticeShownButton,
  applyShownButton,
  beginTranslateUi,
  isLoading,
  isShown,
  setButtonLabel,
} from './button.js';
import {
  ATTR,
  AUTO_TRANSLATE_MAX_INFLIGHT,
  AUTO_TRANSLATE_RETRY_MS,
  cfg,
  isAutoMode,
  tr,
} from './config.js';
import {
  extractPostForTranslate,
  postHasTranslatableContent,
} from './content.js';
import {
  clearDisplay,
  forgetTranslation,
  prunePeekBadges,
  setTranslatingBlur,
  showResult,
  syncToolbarVisibility,
} from './display.js';
import { getLanguageSkipReason, isAccountBlocked } from './filters.js';
import { shouldSkipForNativeAutoTranslate } from './native.js';
import {
  findHeaderActionsSlot,
  findPostTextRoots,
  getToolbar,
  getTranslateButton,
  placeToolbar,
  placeTranslateButton,
  setToolbarBinder,
} from './placement.js';
import { Codes, logWarn } from '../../core/debug.js';

/**
 * Per-post orchestration: decide whether a post gets a Translate button,
 * handle clicks, run translations (manual or automatic while scrolling) and
 * keep everything consistent as X re-renders the feed.
 */

/** @type {IntersectionObserver | null} */
let visibilityObserver = null;
let autoInflight = 0;
/** @type {HTMLElement[]} */
const autoQueue = [];
/**
 * Posts currently intersecting the viewport. The automatic passes only look at
 * these: X keeps a long tail of posts in the DOM, and re-checking all of them on
 * every scan was a full-document pass for posts the user cannot see.
 * @type {Set<HTMLElement>}
 */
const visiblePosts = new Set();
/**
 * Text root that a header button / toolbar currently acts on. X can replace
 * the text node and leave our chrome in the enclosing article, so the element
 * captured when the listener was bound may already be detached.
 * @type {WeakMap<Element, HTMLElement>}
 */
const ownerOf = new WeakMap();

/** Locale the mounted buttons were labelled in, and whether a relabel is due. */
let labelsLocale = '';
let labelsDirty = true;

/* ------------------------------------------------------------------ */
/* Event wiring                                                        */
/* ------------------------------------------------------------------ */

/**
 * Does this text node currently show one of our translations?
 *
 * In replace / split / hover mode the state lives in attributes on the node
 * itself. In panel mode the result sits in the toolbar, so check that the box
 * is actually open. `contentSig` alone is not enough: it is also set before the
 * panel opens, and it survives X dropping the toolbar (the post would then
 * claim a translation that is not on screen).
 */
function postShowsTranslation(postEl) {
  if (postEl.hasAttribute(ATTR.originalHtml) || postEl.hasAttribute(ATTR.translatedHtml)) {
    return true;
  }
  const box = getToolbar(postEl)?.querySelector(`[${ATTR.result}]`);
  return Boolean(box && box.classList.contains('is-open'));
}

/**
 * A button can outlive the text it translated (X re-renders the text root or
 * its content): it must not keep claiming a translation the text does not show,
 * or the auto pass would treat the post as done and leave the original in place.
 */
function resetStaleButton(postEl, btn) {
  if (!btn || isLoading(btn)) return;
  if (btn.dataset.xpState !== 'shown') return;
  if (postShowsTranslation(postEl)) return;
  applyIdleButton(btn, postEl);
}

/**
 * One delegated capture handler on the toolbar:
 *  - pointer events: stopPropagation only (so the post doesn't open)
 *  - click: handle Retry, then stopPropagation
 *
 * Do NOT use stopImmediatePropagation on the toolbar — it blocks the button handler.
 */
function bindToolbar(bar, postEl) {
  // Always point the (possibly recycled) toolbar at the current text root.
  ownerOf.set(bar, postEl);
  if (bar.dataset.xpBound === '1') return;
  bar.dataset.xpBound = '1';
  silencePointerEvents(bar);

  bar.addEventListener(
    'click',
    (event) => {
      event.stopPropagation();

      // Let translation-panel links navigate; only block post-open bubbling.
      const anchor = event.target.closest?.('a[href]');
      if (anchor && bar.contains(anchor)) return;

      event.preventDefault();

      const retry = event.target.closest?.('[data-xp-retry]');
      if (retry && bar.contains(retry)) {
        const current = ownerOf.get(bar) || postEl;
        const translateBtn = getTranslateButton(current);
        if (translateBtn) {
          current.removeAttribute(ATTR.autoDone);
          current.removeAttribute(ATTR.autoRetry);
          runTranslate(current, translateBtn);
        }
      }
    },
    true,
  );
}

setToolbarBinder(bindToolbar);

function bindTranslateButton(btn, postEl) {
  // Re-point a recycled button at the text root that is on screen now.
  ownerOf.set(btn, postEl);
  if (btn.dataset.xpBound === '1') return;
  btn.dataset.xpBound = '1';
  silencePointerEvents(btn);

  btn.addEventListener(
    'click',
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      onTranslateClick(ownerOf.get(btn) || postEl, btn);
    },
    true,
  );
}

function ensureButton(postEl) {
  const bar = getToolbar(postEl);
  if (bar) bindToolbar(bar, postEl);
  let btn = getTranslateButton(postEl);
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'xp-btn';
    btn.setAttribute(ATTR.button, '1');
    btn.setAttribute(UI_ATTR, '');
    setButtonLabel(btn, tr('btnTranslate'));
  }
  placeTranslateButton(postEl, btn);
  bindTranslateButton(btn, postEl);
  resetStaleButton(postEl, btn);
  syncToolbarVisibility(postEl);
  return btn;
}

/* ------------------------------------------------------------------ */
/* Translate / toggle                                                  */
/* ------------------------------------------------------------------ */

async function runTranslate(postEl, btn) {
  const { text, links } = extractPostForTranslate(postEl);
  if (!hasTranslatablePlainText(text)) {
    setTranslatingBlur(postEl, false);
    teardownPostUi(postEl);
    return;
  }

  const targetLang = resolveTargetLang(cfg().targetLang, getLocale());
  clearDisplay(postEl);
  beginTranslateUi(postEl, btn);
  // X re-renders conversation pages while a request is in flight. Painting the
  // answer onto text that has since changed — or onto a text node X replaced —
  // would show a translation of something else, or leave the original behind a
  // "Show original" button. Drop the run and translate what is on screen now.
  const signature = postEl.textContent.length;

  /** @param {boolean} requeue */
  const abandon = (requeue) => {
    setTranslatingBlur(postEl, false);
    if (!btn?.isConnected) return;
    const current = ownerOf.get(btn);
    applyIdleButton(btn, current?.isConnected ? current : postEl);
    if (requeue && current?.isConnected && isAutoMode()) enqueueAutoTranslate(current);
  };

  try {
    const result = await translateText(text, targetLang);
    if (!postEl.isConnected || postEl.textContent.length !== signature) {
      abandon(true);
      return;
    }
    setTranslatingBlur(postEl, false);
    const langSkip = getLanguageSkipReason(result.detectedSourceLang);
    if (langSkip) {
      showResult(postEl, {
        translated: langSkip === 'blocked' ? tr('langSkippedBlocked') : tr('langSkippedNotAllowed'),
        detected: result.detectedSourceLang,
        fromCache: result.fromCache,
        panelOnly: true,
      });
      applyNoticeShownButton(btn, postEl);
    } else if (
      result.detectedSourceLang &&
      result.detectedSourceLang.toLowerCase() === targetLang.toLowerCase() &&
      result.text.trim() === text.trim()
    ) {
      // Already in the target language — stay quiet, no panel.
      clearDisplay(postEl);
      applyIdleButton(btn, postEl);
    } else {
      showResult(postEl, {
        translated: result.text,
        detected: result.detectedSourceLang,
        fromCache: result.fromCache,
        links,
      });
      applyShownButton(btn, postEl);
    }
    postEl.removeAttribute(ATTR.autoRetry);
    postEl.setAttribute(ATTR.autoDone, '1');
  } catch (error) {
    if (!postEl.isConnected || postEl.textContent.length !== signature) {
      abandon(true);
      return;
    }
    setTranslatingBlur(postEl, false);
    if (error?.message !== 'missing-config') {
      logWarn(Codes.TRANSLATE_FAILED, 'translation failed', { error });
    }
    if (error?.message === 'missing-config') {
      showResult(postEl, { error: tr('errProviderConfig') });
    } else if (cfg().hideErrors) {
      clearDisplay(postEl);
    } else {
      showResult(postEl, { error: tr('errNetwork') });
    }
    applyIdleButton(btn, postEl);
    // A failure is not a verdict: keep the post eligible for the automatic
    // pass, but back off so a dead provider is not retried on every scan.
    postEl.removeAttribute(ATTR.autoDone);
    if (isAutoMode()) {
      postEl.setAttribute(ATTR.autoRetry, String(Date.now() + AUTO_TRANSLATE_RETRY_MS));
    }
  }
}

function onTranslateClick(postEl, btn) {
  if (isLoading(btn)) return;
  if (isShown(btn)) {
    clearDisplay(postEl);
    applyIdleButton(btn, postEl);
    postEl.setAttribute(ATTR.autoDone, '1');
    return;
  }
  postEl.removeAttribute(ATTR.autoDone);
  postEl.removeAttribute(ATTR.autoRetry);
  runTranslate(postEl, btn);
}

/* ------------------------------------------------------------------ */
/* Automatic translation while scrolling                               */
/* ------------------------------------------------------------------ */

function shouldAutoTranslatePost(postEl) {
  if (!isAutoMode()) return false;
  // Posts we enhanced already carry the verdict (set during the full pass and
  // refreshed on every settings change). This keeps the per-scan auto pass from
  // re-running the handle / native-bar heuristics for every post on the page.
  if (postEl.getAttribute(ATTR.post) === '1') {
    return postEl.getAttribute(ATTR.autoEligible) === '1';
  }
  if (shouldSkipForNativeAutoTranslate(postEl)) return false;
  const handle = resolvePostAuthorHandle(postEl);
  if (isAccountBlocked(handle)) return false;
  return isAutoTranslateAllowedForHandle(handle);
}

/**
 * Shorts mode with "only the current post": automatic translation waits for
 * the post in the middle (after it has stayed there for a moment), so posts
 * that are merely flown past do not cost API requests.
 */
function blockedByShorts(postEl) {
  if (!document.documentElement.hasAttribute(SHORTS_FOCUS_ATTR)) return false;
  const active = postEl.closest(`[${SHORTS_CELL_ATTR}="active"]`);
  if (!active) return true;
  if (active.hasAttribute(SHORTS_SETTLED_ATTR)) return false;
  // Not settled yet: only a translation that is already at hand (fetched ahead) may show,
  // so arriving at the post swaps the text at once and nothing is requested for a post flown past.
  return !translationReady(postEl);
}

/** What to send for a post, or null when there is nothing to translate. */
function translateRequest(postEl) {
  const { text } = extractPostForTranslate(postEl);
  if (!hasTranslatablePlainText(text)) return null;
  return { text, targetLang: resolveTargetLang(cfg().targetLang, getLocale()) };
}

function translationReady(postEl) {
  const request = translateRequest(postEl);
  return Boolean(request) && hasTranslation(request.text, request.targetLang);
}

/**
 * Shorts mode reports the post after the current one: fetch its translation in
 * the background but show nothing; it is used when the user gets there.
 */
export function prefetchInCell(cell) {
  if (!cfg().enabled || !isAutoMode()) return;
  cell.querySelectorAll(`[${ATTR.post}]`).forEach((postEl) => {
    if (!shouldAutoTranslatePost(postEl) || postEl.getAttribute(ATTR.autoDone) === '1') return;
    const request = translateRequest(postEl);
    if (request) prefetchTranslation(request.text, request.targetLang);
  });
}

/** Shorts mode reports a new current post: translate it (when automatic mode is on). */
export function translateInCell(cell) {
  if (!cfg().enabled || !isAutoMode()) return;
  cell.querySelectorAll(`[${ATTR.post}]`).forEach((postEl) => {
    if (shouldAutoTranslatePost(postEl)) enqueueAutoTranslate(postEl);
  });
}

function stopAutoTranslate() {
  autoQueue.length = 0;
  visiblePosts.clear();
  // Do not reset `autoInflight`: requests already in flight still settle, and
  // zeroing the counter would let a re-enabled mode exceed the concurrency cap.
  if (visibilityObserver) {
    visibilityObserver.disconnect();
    visibilityObserver = null;
  }
  document.querySelectorAll(`[${ATTR.observed}]`).forEach((el) => {
    el.removeAttribute(ATTR.observed);
  });
  // Queued marks must go too: a post left flagged `autoQueued` would be skipped
  // by every later pass and never translate once the mode is back on.
  document.querySelectorAll(`[${ATTR.autoQueued}]`).forEach((el) => {
    el.removeAttribute(ATTR.autoQueued);
  });
  document.querySelectorAll(`[${ATTR.autoRetry}]`).forEach((el) => {
    el.removeAttribute(ATTR.autoRetry);
  });
}

function pumpAutoQueue() {
  while (autoInflight < AUTO_TRANSLATE_MAX_INFLIGHT && autoQueue.length) {
    const postEl = autoQueue.shift();
    if (!postEl || !document.contains(postEl)) continue;
    postEl.removeAttribute(ATTR.autoQueued);
    if (!shouldAutoTranslatePost(postEl) || blockedByShorts(postEl)) continue;
    if (postEl.getAttribute(ATTR.autoDone) === '1') continue;

    const btn = getTranslateButton(postEl);
    if (!btn) continue;
    resetStaleButton(postEl, btn);
    if (isLoading(btn) || isShown(btn)) {
      if (isShown(btn)) postEl.setAttribute(ATTR.autoDone, '1');
      continue;
    }

    autoInflight += 1;
    Promise.resolve(runTranslate(postEl, btn))
      .catch(() => {})
      .finally(() => {
        autoInflight = Math.max(0, autoInflight - 1);
        pumpAutoQueue();
      });
  }
}

function enqueueAutoTranslate(postEl) {
  // Cheap DOM flags first: most posts on the page are already done or queued.
  if (postEl.getAttribute(ATTR.autoDone) === '1') return;
  if (postEl.getAttribute(ATTR.autoQueued) === '1') return;
  // A post that just failed waits for its backoff to expire.
  if (Number(postEl.getAttribute(ATTR.autoRetry) || 0) > Date.now()) return;
  if (!shouldAutoTranslatePost(postEl) || blockedByShorts(postEl)) return;
  const btn = getTranslateButton(postEl);
  if (!btn) return;
  resetStaleButton(postEl, btn);
  if (isLoading(btn) || isShown(btn)) {
    if (isShown(btn)) postEl.setAttribute(ATTR.autoDone, '1');
    return;
  }
  postEl.setAttribute(ATTR.autoQueued, '1');
  autoQueue.push(postEl);
  pumpAutoQueue();
}

function ensureVisibilityObserver() {
  if (visibilityObserver) return visibilityObserver;
  visibilityObserver = new IntersectionObserver(
    (entries) => {
      if (!isAutoMode()) return;
      for (const entry of entries) {
        if (!(entry.target instanceof HTMLElement)) continue;
        // Any visible pixel is enough.
        if (!entry.isIntersecting) {
          visiblePosts.delete(entry.target);
          continue;
        }
        visiblePosts.add(entry.target);
        enqueueAutoTranslate(entry.target);
      }
    },
    { root: null, rootMargin: '0px', threshold: 0 },
  );
  return visibilityObserver;
}

function observeForAuto(postEl) {
  // Already observed: skip the (much more expensive) eligibility checks.
  if (postEl.getAttribute(ATTR.observed) === '1') return;
  if (!shouldAutoTranslatePost(postEl)) return;
  const observer = ensureVisibilityObserver();
  postEl.setAttribute(ATTR.observed, '1');
  observer.observe(postEl);
}

/* ------------------------------------------------------------------ */
/* Per-post lifecycle                                                  */
/* ------------------------------------------------------------------ */

function teardownPostUi(el) {
  clearDisplay(el);
  const btn = getTranslateButton(el);
  const headerWrap = btn?.closest?.('.xp-header-action');
  getToolbar(el)?.remove();
  if (headerWrap) headerWrap.remove();
  else if (btn?.getAttribute?.('data-xp-header') === '1') btn.remove();
  el.removeAttribute(ATTR.post);
  el.removeAttribute(ATTR.observed);
  el.removeAttribute(ATTR.autoDone);
  el.removeAttribute(ATTR.autoQueued);
  el.removeAttribute(ATTR.autoEligible);
  el.removeAttribute(ATTR.autoRetry);
  el.removeAttribute(ATTR.contentSig);
  el.removeAttribute(ATTR.skip);
  el.removeAttribute(ATTR.skipSig);
  visiblePosts.delete(el);
  try {
    visibilityObserver?.unobserve(el);
  } catch {
    /* ignore */
  }
}

/** X replaced the text under a translation (edit / "show more"): the stored copy is stale. */
function contentIsStale(el) {
  const signature = el.getAttribute(ATTR.contentSig);
  if (signature == null) return false;
  // Hover-peek temporarily swaps the text; that is our own doing, not X's.
  if (el.classList.contains('xp-text--peeking') || el.classList.contains('xp-text--split')) return false;
  return String(el.textContent.length) !== signature;
}

/** Remember a post that has nothing to translate (or is blocked) for later scans. */
function markSkipped(el) {
  el.setAttribute(ATTR.skip, '1');
  el.setAttribute(ATTR.skipSig, String(el.textContent.length));
}

function enhancePost(el, recheck = false) {
  // The last scan found nothing to do here. X can still load the text later, so
  // re-check only when the content length changed (a cheap textContent read
  // instead of a clone plus three selector walks on every pass).
  if (!recheck && el.getAttribute(ATTR.skip) === '1') {
    const sig = el.getAttribute(ATTR.skipSig);
    if (sig != null && String(el.textContent.length) === sig) return;
  }
  el.removeAttribute(ATTR.skip);
  el.removeAttribute(ATTR.skipSig);

  const stale = !recheck && contentIsStale(el);
  if (stale) {
    forgetTranslation(el);
    el.removeAttribute(ATTR.autoDone);
    el.removeAttribute(ATTR.autoQueued);
  }

  if (el.hasAttribute(ATTR.post) && !recheck && !stale) {
    // Fast path: the post is already ours. Only repair chrome that X removed;
    // running the header / native-bar heuristics on every scan is what made the
    // full pass expensive.
    const bar = getToolbar(el);
    if (bar) bindToolbar(bar, el);

    const btn = getTranslateButton(el, bar);
    if (!btn) {
      ensureButton(el);
    } else {
      bindTranslateButton(btn, el);
      const inHeader = btn.closest?.('.xp-header-action');
      const inToolbar = btn.closest?.(`[${ATTR.toolbar}]`);
      // The toolbar is only a fallback: move the button into the header row as
      // soon as X mounts one, instead of treating the fallback as final.
      const needsPlacing = !btn.isConnected || (!inHeader && !inToolbar);
      if (needsPlacing || (inToolbar && findHeaderActionsSlot(el))) placeTranslateButton(el, btn);
      resetStaleButton(el, btn);
    }
    observeForAuto(el);
    return;
  }

  const handle = resolvePostAuthorHandle(el);
  if (isAccountBlocked(handle) || shouldSkipForNativeAutoTranslate(el)) {
    teardownPostUi(el);
    markSkipped(el);
    return;
  }

  if (!postHasTranslatableContent(el)) {
    teardownPostUi(el);
    markSkipped(el);
    return;
  }

  if (isAutoTranslateAllowedForHandle(handle)) el.setAttribute(ATTR.autoEligible, '1');
  else el.removeAttribute(ATTR.autoEligible);

  if (el.hasAttribute(ATTR.post)) {
    // Settings changed (recheck): re-place chrome if X re-rendered it.
    const bar = getToolbar(el);
    if (bar) {
      placeToolbar(el, bar);
      bindToolbar(bar, el);
    }
    const btn = getTranslateButton(el);
    if (btn) {
      placeTranslateButton(el, btn);
      bindTranslateButton(btn, el);
      resetStaleButton(el, btn);
    } else {
      ensureButton(el);
    }
    observeForAuto(el);
    return;
  }

  el.setAttribute(ATTR.post, '1');
  ensureButton(el);
  observeForAuto(el);
}

/** Remove every piece of translate chrome (feature switched off). */
export function teardownAllPosts() {
  stopAutoTranslate();
  document.querySelectorAll(`[${ATTR.post}]`).forEach(teardownPostUi);
  document.querySelectorAll(`[${ATTR.toolbar}]`).forEach((n) => n.remove());
  // Only our own wrappers: another feature may share the header row.
  document.querySelectorAll('.xp-header-action').forEach((n) => {
    if (n.querySelector(`[${ATTR.button}]`) || !n.firstElementChild) n.remove();
  });
}

/**
 * Idempotent pass over the page; called after every scan and settings change.
 * `recheck` re-runs the eligibility checks for posts that are already enhanced
 * (needed when the blocklist / native-bar option changes, not on every scan).
 */
export function scanPosts(recheck = false) {
  if (!cfg().enabled) {
    teardownAllPosts();
    return;
  }
  if (!isAutoMode() && (visibilityObserver || autoQueue.length)) stopAutoTranslate();

  findPostTextRoots().forEach((el) => enhancePost(el, recheck));
  prunePeekBadges();

  // Re-queue allowlisted posts that are on screen after settings / DOM rescans.
  // Posts off screen are left to the IntersectionObserver: X keeps a long tail
  // of posts in the DOM, and walking all of them on every scan is wasted work.
  if (isAutoMode()) {
    for (const el of visiblePosts) {
      if (!el.isConnected) {
        visiblePosts.delete(el);
        continue;
      }
      if (el.getAttribute(ATTR.autoEligible) !== '1') continue;
      if (el.getAttribute(ATTR.autoDone) === '1' || el.getAttribute(ATTR.autoQueued) === '1') continue;
      enqueueAutoTranslate(el);
    }
  }

  // Re-label buttons only when a label can actually have changed: the locale
  // (button text) or a settings apply (display mode / reveal mode). Doing a
  // full-document relabel pass on every scan was pure churn.
  if (recheck) labelsDirty = true;
  const locale = getLocale();
  if (locale !== labelsLocale) {
    labelsLocale = locale;
    labelsDirty = true;
  }
  if (labelsDirty) {
    labelsDirty = false;
    document.querySelectorAll(`[${ATTR.post}]`).forEach((postEl) => {
      const btn = getTranslateButton(postEl);
      if (!btn || isLoading(btn)) return;
      if (isShown(btn)) applyShownButton(btn, postEl);
      else applyIdleButton(btn, postEl);
    });
  }
}
