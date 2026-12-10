import { UI_ATTR } from '../../core/constants.js';
import { dom } from '../../core/compat/index.js';
import { isLoading, setButtonLabel } from '../../ui/action-button.js';
import { el, silencePointerEvents } from '../../utils/dom.js';
import {
  ensureToolbar,
  findHeaderActionsSlot,
  getToolbar,
  mountHeaderButton,
} from '../translate/placement.js';
import { ATTR, cfg, ss } from './config.js';
import { copyPost } from './copy.js';
import { findExistingButton } from './lookup.js';
import { openCaptureMenu } from './menu.js';
import { isOursOrNested } from './nesting.js';

/**
 * The screenshot control: one camera button in every post's header actions
 * row, placed after Translate when that feature is on, with a toolbar under
 * the text as the fallback. Mounting is idempotent and runs from the shared
 * debounced scan, so X re-renders repair themselves.
 */

/**
 * The fallback toolbar hangs off the post's text root, exactly like Translate's
 * (`ensureToolbar` is written for text roots). Passing the article made it
 * adopt Translate's in-post toolbar, move it out of the post, and let Translate
 * replace it — a fresh toolbar and camera button on every scan.
 */
function fallbackAnchor(article) {
  return dom.getPostText(article) || article;
}

/**
 * One control per post. Older builds stacked a camera button into a new
 * fallback toolbar on every scan; drop those copies and the toolbars left
 * behind after the post.
 */
function removeDuplicates(article, keep) {
  const scopes = [article, keep.parentElement];
  for (const scope of scopes) {
    for (const extra of scope?.querySelectorAll?.(`[${ATTR.button}]`) || []) {
      if (extra !== keep) extra.remove();
    }
  }
  // A repost nests the post in a wrapper article: a fallback toolbar mounted
  // before X moved the post there sits beside the wrapper, not inside it.
  const wrapper = dom.getPostArticle(article.parentElement);
  const parent = wrapper && wrapper !== article ? wrapper.parentElement : article.parentElement;
  if (!parent) return;
  for (const node of [...parent.children]) {
    if (node.contains(article) || node.contains(keep)) continue;
    if (!node.hasAttribute?.(UI_ATTR)) continue;
    if (node.querySelector?.(`[${ATTR.button}]`)) node.remove();
  }
}

function createButton() {
  const btn = el('button', 'xp-btn xp-btn--header xp-shot-btn');
  btn.type = 'button';
  btn.setAttribute(ATTR.button, '1');
  setButtonLabel(btn, ss('button'), { glyph: 'camera' });
  return btn;
}

/**
 * Fallback toolbars are shared with Translate, whose own capture handler
 * stops the click before it reaches any button inside the bar. A capture
 * listener on the bar still runs (propagation only stops on the way down), so
 * the fallback control is handled there; the map keeps its post current.
 * @type {WeakMap<Element, Element>}
 */
const fallbackArticles = new WeakMap();
const boundFallbackToolbars = new WeakSet();

function bindFallbackToolbar(bar) {
  if (boundFallbackToolbars.has(bar)) return;
  boundFallbackToolbars.add(bar);
  bar.addEventListener(
    'click',
    (event) => {
      const btn = event.target.closest?.(`[${ATTR.button}]`);
      const article = fallbackArticles.get(bar);
      if (!btn || !article || !bar.contains(btn)) return;
      event.preventDefault();
      event.stopPropagation();
      if (isLoading(btn)) return;
      if (cfg().menu) openCaptureMenu(article, btn);
      else copyPost(article, btn);
    },
    true,
  );
}

function bindButton(btn, article) {
  if (btn.dataset.xpBound === '1') return;
  btn.dataset.xpBound = '1';
  silencePointerEvents(btn);
  btn.addEventListener(
    'click',
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (isLoading(btn)) return;
      if (cfg().menu) openCaptureMenu(article, btn);
      else copyPost(article, btn);
    },
    true,
  );
}

function placeButton(article, anchor, btn) {
  const slot = findHeaderActionsSlot(article);
  if (!slot) {
    // No header actions row (yet): X's modern layout sometimes mounts it after
    // the post, and some post kinds have none at all. Keep the control usable
    // under the text; a later scan moves it into the header once it appears.
    btn.classList.remove('xp-btn--header');
    btn.removeAttribute('data-xp-header');
    const orphan = btn.closest('.xp-header-action');
    const bar = ensureToolbar(anchor);
    if (orphan) orphan.replaceWith(btn);
    if (btn.parentElement !== bar) bar.appendChild(btn);
    fallbackArticles.set(bar, article);
    bindFallbackToolbar(bar);
    return true;
  }

  mountHeaderButton(slot, btn, false);
  const wrap = btn.closest('.xp-header-action');
  if (!wrap) return false;
  wrap.setAttribute(ATTR.action, '1');

  // Keep the control next to Translate. Translate mounts into the same row;
  // putting ours after its wrapper matches "next to the Translate button"
  // whichever feature applied first.
  const translateWrap = [...slot.row.querySelectorAll('.xp-header-action')].find(
    (node) => node !== wrap && node.querySelector('[data-xp-btn]'),
  );
  if (translateWrap && translateWrap.nextElementSibling !== wrap) {
    translateWrap.insertAdjacentElement('afterend', wrap);
  }
  return true;
}

function ensureButton(article) {
  const anchor = fallbackAnchor(article);
  const selector = `[${ATTR.button}]`;
  const existing = findExistingButton(article, anchor, getToolbar, selector);
  // Already mounted in a header row: a full re-place would resolve the slot
  // (ancestor walk + style reads), drop duplicates and move the row on every
  // scan. Keep the cheap repair path instead; Translate may mount later, so
  // still make sure our wrapper follows its button.
  const mountedWrap = existing?.isConnected ? existing.closest('.xp-header-action') : null;
  if (mountedWrap) {
    setButtonLabel(existing, ss('button'), { glyph: 'camera', loading: isLoading(existing) });
    const row = mountedWrap.parentElement;
    const translateWrap = row
      ? [...row.querySelectorAll('.xp-header-action')].find(
          (node) => node !== mountedWrap && node.querySelector('[data-xp-btn]'),
        )
      : null;
    if (translateWrap && translateWrap.nextElementSibling !== mountedWrap) {
      translateWrap.insertAdjacentElement('afterend', mountedWrap);
    }
    bindButton(existing, article);
    return;
  }
  const btn = existing || createButton();
  removeDuplicates(article, btn);
  // Rescans also run after a locale change: refresh the label, keeping a
  // capture that is still in flight in its loading state.
  setButtonLabel(btn, ss('button'), { glyph: 'camera', loading: isLoading(btn) });
  if (!placeButton(article, anchor, btn)) return;
  bindButton(btn, article);
}

export function scanButtons() {
  if (!cfg().enabled) return;
  for (const article of dom.getArticles(document)) {
    if (isOursOrNested(article, dom.getPostRoot)) continue;
    ensureButton(article);
  }
}

export function removeAllButtons() {
  document.querySelectorAll(`[${ATTR.action}]`).forEach((wrap) => wrap.remove());
  document.querySelectorAll(`[${ATTR.button}]`).forEach((btn) => btn.remove());
}
