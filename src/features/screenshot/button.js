import { dom } from '../../core/compat/index.js';
import { isLoading, setButtonLabel } from '../../ui/action-button.js';
import { el, silencePointerEvents } from '../../utils/dom.js';
import {
  ensureToolbar,
  findHeaderActionsSlot,
  mountHeaderButton,
} from '../translate/placement.js';
import { ATTR, cfg, ss } from './config.js';
import { copyPost } from './copy.js';
import { openCaptureMenu } from './menu.js';
import { isOursOrNested } from './nesting.js';

/**
 * The screenshot control: one camera button in every post's header actions
 * row, placed after Translate when that feature is on. Mounting is idempotent
 * and runs from the shared debounced scan, so X re-renders repair themselves.
 */

function createButton() {
  const btn = el('button', 'xp-btn xp-btn--header xp-shot-btn');
  btn.type = 'button';
  btn.setAttribute(ATTR.button, '1');
  setButtonLabel(btn, ss('button'), { glyph: 'camera' });
  return btn;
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

function placeButton(article, btn) {
  const slot = findHeaderActionsSlot(article);
  if (!slot) {
    // No header actions row (yet): X's modern layout sometimes mounts it after
    // the post, and some post kinds have none at all. Keep the control usable
    // under the post; a later scan moves it into the header once it appears.
    btn.classList.remove('xp-btn--header');
    btn.removeAttribute('data-xp-header');
    const orphan = btn.closest('.xp-header-action');
    const bar = ensureToolbar(article);
    if (orphan) orphan.replaceWith(btn);
    if (btn.parentElement !== bar) bar.appendChild(btn);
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
  let btn = article.querySelector(`[${ATTR.button}]`);
  if (!btn) btn = createButton();
  // Rescans also run after a locale change: refresh the label, keeping a
  // capture that is still in flight in its loading state.
  setButtonLabel(btn, ss('button'), { glyph: 'camera', loading: isLoading(btn) });
  if (!placeButton(article, btn)) return;
  bindButton(btn, article);
}

export function scanButtons() {
  if (!cfg().enabled) return;
  for (const article of dom.getArticles(document)) {
    if (isOursOrNested(article, dom.getPostArticle)) continue;
    ensureButton(article);
  }
}

export function removeAllButtons() {
  document.querySelectorAll(`[${ATTR.action}]`).forEach((wrap) => wrap.remove());
  document.querySelectorAll(`[${ATTR.button}]`).forEach((btn) => btn.remove());
}
