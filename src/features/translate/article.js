import { dom } from '../../core/compat/index.js';
import { UI_ATTR } from '../../core/constants.js';
import { Codes, logWarn } from '../../core/debug.js';
import { scanNow } from '../../core/scan.js';
import { getLocale, resolveTargetLang } from '../../i18n/index.js';
import { fmt } from '../../utils/format.js';
import { handleFromHref } from '../../utils/handle.js';
import {
  hasTranslatablePlainText,
  linkToken,
  restoreLinkedHtml,
} from '../../utils/linked-text.js';
import { isAutoTranslateAllowedForHandle } from './allowlist.js';
import { translateText } from './api.js';
import { setButtonLabel } from './button.js';
import { cfg, isAutoMode, isReplaceMode, replaceRevealMode, tr } from './config.js';
import { getLanguageSkipReason, isAccountBlocked } from './filters.js';
import { findArticleHeaderSlot, mountHeaderButton } from './placement.js';

/**
 * X Articles (long-form posts) translated block by block.
 *
 * Two renderings of an article exist and both are supported:
 *   - signed-out web: Tailwind markup, body in `.x-article-body` (p / h3 / li …)
 *   - signed-in web:  draft-js, body in `twitterArticleRichTextView` (`data-block`)
 *
 * A toolbar with one Translate button is inserted above the body. Every block
 * (title included) is translated on its own — lines, links, bold / italic
 * lines and emoji survive — and shown the same way posts are: under the
 * original, or in place of it.
 */

const BLOCK_SELECTOR =
  'p, h1, h2, h3, h4, li, blockquote, figcaption, [data-block="true"]';

const BAR_ATTR = 'data-xp-article-bar';
const ORIGINAL_ATTR = 'data-xp-art-original';
const TRANSLATED_ATTR = 'data-xp-art-translated';
/** Parallel block requests (public endpoints throttle bursts). */
const CONCURRENCY = 2;
/** Attempts per block; a throttled / flaky request is retried after a growing pause. */
const MAX_ATTEMPTS = 3;
/** Blocks shorter than this are poor language-detection samples. */
const DETECT_MIN_CHARS = 25;

/**
 * @typedef {object} Line
 * @property {string} text   - text with link placeholders
 * @property {number[]} ids  - link ids used by this line
 * @property {boolean} bold  - the whole line is bold
 * @property {boolean} italic
 *
 * @typedef {object} Extracted
 * @property {Line[]} lines
 * @property {object[]} links
 * @property {string} plain  - text without placeholders (language-detection sample)
 */

/* ------------------------------------------------------------------ */
/* Extraction                                                          */
/* ------------------------------------------------------------------ */

/** @returns {Extracted | null} */
function extractBlock(block) {
  const newLine = () => ({ text: '', ids: [], chars: 0, boldChars: 0, italicChars: 0 });
  const lines = [newLine()];
  const links = [];
  const current = () => lines[lines.length - 1];

  const add = (text, bold, italic) => {
    const line = current();
    line.text += text;
    const n = text.replace(/\s/g, '').length;
    line.chars += n;
    if (bold) line.boldChars += n;
    if (italic) line.italicChars += n;
  };

  const walk = (node, bold, italic) => {
    for (const child of node.childNodes) {
      if (child.nodeType === 3) {
        add(String(child.nodeValue).replace(/ /g, ' ').replace(/﻿/g, ''), bold, italic);
        continue;
      }
      if (child.nodeType !== 1 || child.hasAttribute(UI_ATTR)) continue;
      const tag = child.tagName;
      if (tag === 'STYLE' || tag === 'SCRIPT') continue;
      if (tag === 'BR') {
        lines.push(newLine());
        continue;
      }
      if (tag === 'IMG') {
        const alt = String(child.getAttribute('alt') || '').trim();
        if (alt) add(alt, bold, italic);
        continue;
      }
      if (tag === 'A' && child.hasAttribute('href')) {
        const id = links.length;
        const label = String(child.textContent || '').replace(/ /g, ' ').trim();
        links.push({
          href: child.getAttribute('href') || '',
          text: label,
          target: child.getAttribute('target') || '',
          rel: child.getAttribute('rel') || '',
        });
        current().ids.push(id);
        add(linkToken(id), bold, italic);
        current().chars += Math.max(0, label.length - 1);
        if (bold) current().boldChars += Math.max(0, label.length - 1);
        if (italic) current().italicChars += Math.max(0, label.length - 1);
        continue;
      }
      walk(child, bold || tag === 'B' || tag === 'STRONG', italic || tag === 'I' || tag === 'EM');
    }
  };
  walk(block, false, false);

  const kept = lines
    .map((line) => ({ ...line, text: line.text.replace(/[ \t]+/g, ' ').trim() }))
    .filter((line) => hasTranslatablePlainText(line.text));
  if (!kept.length) return null;

  const result = kept.map((line) => ({
    text: line.text,
    ids: line.ids,
    bold: line.chars > 0 && line.boldChars >= line.chars,
    italic: line.chars > 0 && line.italicChars >= line.chars,
  }));
  const plain = result
    .map((line) => line.text.replace(/\s*\d+\s*/g, ''))
    .join(' ')
    .trim();
  return { lines: result, links, plain };
}

function renderTranslation(extracted, translated) {
  const { lines, links } = extracted;
  const parts = String(translated).split(/\r?\n/).map((part) => part.trim());
  if (parts.length !== lines.length) {
    // Line structure was lost in translation: render as plain multi-line text.
    return restoreLinkedHtml(translated, links, { multiline: true });
  }
  return lines
    .map((line, i) => {
      let html = restoreLinkedHtml(parts[i], links, { multiline: false, only: line.ids });
      if (line.italic) html = `<em>${html}</em>`;
      if (line.bold) html = `<strong style="font-weight:700">${html}</strong>`;
      return html;
    })
    .join('<br>');
}

/* ------------------------------------------------------------------ */
/* DOM lookup                                                          */
/* ------------------------------------------------------------------ */

/** Translatable leaf blocks of the article, title first. */
function collectBlocks(root) {
  const blocks = [];
  const title = dom.getArticleTitle(root);
  if (title) blocks.push(title);

  root.querySelectorAll(BLOCK_SELECTOR).forEach((block) => {
    if (block.closest(`[${UI_ATTR}]`)) return;
    // Embedded posts / cards inside the article are not article text.
    const embedded = block.closest('article');
    if (embedded && root.contains(embedded)) return;
    if (block.querySelector(BLOCK_SELECTOR)) return; // not a leaf
    blocks.push(block);
  });
  return blocks;
}

function articleHandle() {
  return handleFromHref(location.pathname) || null;
}

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

/**
 * @typedef {object} ArticleState
 * @property {HTMLElement} root
 * @property {HTMLElement} bar
 * @property {HTMLButtonElement} button
 * @property {HTMLElement} status    - error / notice text
 * @property {HTMLElement} progress  - "Translating… 3/12" while the button is icon-only
 * @property {number} runId
 * @property {Array<{ el: Element, box: Element | null }>} painted
 */

/** @type {Map<Element, ArticleState>} */
const states = new Map();
/** @type {IntersectionObserver | null} */
let autoObserver = null;

/** Button states. The article button is never hidden (unlike the per-post one). */
function setIdle(state) {
  setProgress(state, '');
  if (state.button.dataset.xpState !== '') state.button.dataset.xpState = '';
  state.button.hidden = false;
  setButtonLabel(state.button, tr('btnTranslate'));
}

function setShown(state) {
  setProgress(state, '');
  const swapped = isReplaceMode() && replaceRevealMode() !== 'split';
  if (state.button.dataset.xpState !== 'shown') state.button.dataset.xpState = 'shown';
  state.button.hidden = false;
  setButtonLabel(state.button, swapped ? tr('btnShowOriginal') : tr('btnHide'), {
    glyph: swapped ? 'original' : 'hide',
  });
}

/** The bar only exists visually while it holds the button or some text. */
function updateBar(state) {
  const holdsButton = state.button.parentElement === state.bar;
  const hidden = !holdsButton && state.status.hidden && state.progress.hidden;
  if (state.bar.hidden !== hidden) state.bar.hidden = hidden;
}

function setStatus(state, text, error = false) {
  const next = text || '';
  if (state.status.textContent !== next) state.status.textContent = next;
  state.status.hidden = !next;
  state.status.classList.toggle('is-error', error);
  updateBar(state);
}

function setProgress(state, text) {
  const next = text || '';
  if (state.progress.textContent !== next) state.progress.textContent = next;
  state.progress.hidden = !next;
  updateBar(state);
}

/** The tweet article that owns the page header (avatar, name, Grok, ⋮) of this article. */
function findHostArticle(root) {
  const own = dom.getPostArticle(root);
  if (own) return own;
  let scope = root;
  for (let depth = 0; depth < 8; depth += 1) {
    scope = scope.parentElement;
    if (!scope) return null;
    const host = dom
      .getArticles(scope)
      .find(
        (candidate) =>
          !root.contains(candidate) &&
          // the header precedes the article body in the document
          candidate.compareDocumentPosition(root) & Node.DOCUMENT_POSITION_FOLLOWING,
      );
    if (host) return host;
  }
  return null;
}

/**
 * Place the button where the Translate button of a post lives (header row,
 * before Grok / ⋮); fall back to the bar above the article body.
 */
function mountButton(state) {
  const { button } = state;
  const host = findHostArticle(state.root);
  const slot = host && findArticleHeaderSlot(host);
  if (slot) {
    button.classList.remove('xp-article-bar__btn');
    mountHeaderButton(slot, button);
  } else {
    button.classList.add('xp-article-bar__btn');
    button.classList.remove('xp-btn--header');
    button.removeAttribute('data-xp-header');
    const wrap = button.closest('.xp-header-action');
    if (button.parentElement !== state.bar) state.bar.prepend(button);
    wrap?.remove();
  }
  updateBar(state);
}

/* ------------------------------------------------------------------ */
/* Painting                                                            */
/* ------------------------------------------------------------------ */

function bindPeek(block) {
  if (block.dataset.xpPeekBound === '1') return;
  block.dataset.xpPeekBound = '1';
  block.addEventListener('mouseenter', () => {
    const original = block.getAttribute(ORIGINAL_ATTR);
    if (original == null || !block.hasAttribute(TRANSLATED_ATTR)) return;
    block.innerHTML = original;
    block.classList.add('xp-article-peek');
  });
  block.addEventListener('mouseleave', () => {
    const translated = block.getAttribute(TRANSLATED_ATTR);
    if (translated == null || !block.classList.contains('xp-article-peek')) return;
    block.innerHTML = translated;
    block.classList.remove('xp-article-peek');
  });
}

function paint(state, block, html) {
  if (isReplaceMode() && replaceRevealMode() !== 'split') {
    if (!block.hasAttribute(ORIGINAL_ATTR)) block.setAttribute(ORIGINAL_ATTR, block.innerHTML);
    block.setAttribute(TRANSLATED_ATTR, html);
    block.innerHTML = html;
    if (replaceRevealMode() === 'hover') bindPeek(block);
    state.painted.push({ el: block, box: null });
    return;
  }
  // Panel (and split) mode: the translation sits under the original block.
  const box = document.createElement('div');
  box.className = 'xp-article-tr';
  box.setAttribute(UI_ATTR, '');
  box.innerHTML = html;
  if (block.tagName === 'LI') block.appendChild(box);
  else block.insertAdjacentElement('afterend', box);
  state.painted.push({ el: block, box });
}

function clearPainted(state) {
  for (const { el: block, box } of state.painted) {
    box?.remove();
    const original = block.getAttribute(ORIGINAL_ATTR);
    if (original != null) {
      block.innerHTML = original;
      block.removeAttribute(ORIGINAL_ATTR);
      block.removeAttribute(TRANSLATED_ATTR);
      block.classList.remove('xp-article-peek');
    }
  }
  state.painted = [];
}

/* ------------------------------------------------------------------ */
/* Translation run                                                     */
/* ------------------------------------------------------------------ */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A failed request is worth repeating only when the failure can be transient.
 * A 4xx (bad key, unsupported language, blocked domain) will fail the same way
 * on every attempt; a network error or a 429/5xx may recover.
 */
function isRetryable(error) {
  if (!error || error.message === 'missing-config') return false;
  const status = Number(error.status);
  if (!Number.isFinite(status) || status === 0) return true;
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

async function translateBlock(extracted, targetLang) {
  const text = extracted.lines.map((line) => line.text).join('\n');
  for (let attempt = 1; ; attempt += 1) {
    try {
      const result = await translateText(text, targetLang);
      return { result, html: renderTranslation(extracted, result.text) };
    } catch (error) {
      if (!isRetryable(error) || attempt >= MAX_ATTEMPTS) throw error;
      await sleep(700 * attempt * attempt);
    }
  }
}

async function pool(items, limit, worker) {
  let next = 0;
  const lanes = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      await worker(items[index], index);
    }
  });
  await Promise.all(lanes);
}

async function run(state) {
  const runId = (state.runId += 1);
  const alive = () => state.runId === runId && state.root.isConnected;

  const blocks = collectBlocks(state.root)
    .map((el) => ({ el, extracted: extractBlock(el) }))
    .filter((block) => block.extracted);
  if (!blocks.length) return;

  const targetLang = resolveTargetLang(cfg().targetLang, getLocale());
  const total = blocks.length;
  let done = 0;
  let failed = 0;
  let missingConfig = false;

  const progress = () => {
    const label = fmt(tr('articleProgress'), { done, total });
    setButtonLabel(state.button, label, { loading: true });
    setProgress(state, label);
  };
  setStatus(state, '');
  progress();
  state.painted = [];

  // The first block doubles as the language-detection sample.
  const sample = Math.max(
    0,
    blocks.findIndex((block) => block.extracted.plain.length >= DETECT_MIN_CHARS),
  );
  const order = [sample, ...blocks.map((_, i) => i).filter((i) => i !== sample)];

  const handle = async (index) => {
    const { el: block, extracted } = blocks[index];
    try {
      const { result, html } = await translateBlock(extracted, targetLang);
      if (!alive()) return null;
      done += 1;
      progress();
      return { block, result, html };
    } catch (error) {
      if (!alive()) return null;
      failed += 1;
      done += 1;
      if (error?.message === 'missing-config') missingConfig = true;
      else logWarn(Codes.TRANSLATE_FAILED, 'article block translation failed', { error });
      progress();
      return null;
    }
  };

  const first = await handle(order[0]);
  if (!alive()) return;

  if (first) {
    const detected = first.result.detectedSourceLang;
    const skip = getLanguageSkipReason(detected);
    if (skip) {
      setStatus(state, skip === 'blocked' ? tr('langSkippedBlocked') : tr('langSkippedNotAllowed'));
      setIdle(state);
      return;
    }
    if (
      detected &&
      detected.toLowerCase() === targetLang.toLowerCase() &&
      blocks[order[0]].extracted.plain.trim() === first.result.text.trim()
    ) {
      setStatus(state, tr('articleSame'));
      setIdle(state);
      return;
    }
    paint(state, first.block, first.html);
  } else if (missingConfig) {
    setStatus(state, tr('errProviderConfig'), true);
    setIdle(state);
    return;
  }

  await pool(order.slice(1), CONCURRENCY, async (index) => {
    if (!alive()) return;
    const outcome = await handle(index);
    if (outcome && alive()) paint(state, outcome.block, outcome.html);
  });
  if (!alive()) return;

  if (failed === total) {
    if (missingConfig) setStatus(state, tr('errProviderConfig'), true);
    else if (!cfg().hideErrors) setStatus(state, tr('errNetwork'), true);
    setIdle(state);
    return;
  }
  if (failed && !cfg().hideErrors) setStatus(state, tr('errNetwork'), true);
  setShown(state);
}

/* ------------------------------------------------------------------ */
/* Toolbar                                                             */
/* ------------------------------------------------------------------ */

function onToggle(state) {
  const { button } = state;
  if (button.classList.contains('is-loading')) return;
  if (button.dataset.xpState === 'shown') {
    state.runId += 1;
    clearPainted(state);
    setStatus(state, '');
    setIdle(state);
    return;
  }
  run(state);
}

function createBar(root) {
  const bar = document.createElement('div');
  bar.className = 'xp-article-bar';
  bar.setAttribute(BAR_ATTR, '1');
  bar.setAttribute(UI_ATTR, '');

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'xp-btn xp-article-bar__btn';
  button.setAttribute(UI_ATTR, '');
  const status = document.createElement('span');
  status.className = 'xp-article-bar__status';
  status.setAttribute(UI_ATTR, '');
  status.hidden = true;
  const progress = document.createElement('span');
  progress.className = 'xp-article-bar__status';
  progress.setAttribute(UI_ATTR, '');
  progress.hidden = true;
  bar.append(button, progress, status);

  /** @type {ArticleState} */
  const state = { root, bar, button, status, progress, runId: 0, painted: [], autoDone: false };
  setButtonLabel(button, tr('btnTranslate'));
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    onToggle(state);
  });
  root.insertAdjacentElement('beforebegin', bar);
  states.set(root, state);
  mountButton(state);
  return state;
}

function observeForAuto(state) {
  if (!isAutoMode() || !isAutoTranslateAllowedForHandle(articleHandle())) return;
  if (state.autoDone) return;
  autoObserver ??= new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      autoObserver.unobserve(entry.target);
      // The mode can change while an entry is queued: do not translate a post
      // the user just switched back to manual.
      if (!isAutoMode()) continue;
      const owner = states.get(entry.target);
      if (!owner || owner.autoDone) continue;
      owner.autoDone = true;
      if (owner.button.dataset.xpState !== 'shown') run(owner);
    }
  });
  autoObserver.observe(state.root);
}

/** Auto-translate was switched off: no need to keep watching every article. */
function stopAutoObserving() {
  autoObserver?.disconnect();
}

/** Article roots whose blocks were empty recently (text can still load later). */
const EMPTY_RECHECK_MS = 4_000;
const emptyRoots = new WeakMap();
/** Roots that already got their one delayed recheck: an image-only article must not spin scans. */
const recheckedRoots = new WeakSet();
const emptyTimers = new WeakMap();

/**
 * Remember an empty article and make sure it is looked at once more: scans are
 * mutation-driven, so without a timer a text that loads quietly would leave the
 * toolbar missing until the next unrelated change.
 */
function markEmpty(root) {
  emptyRoots.set(root, performance.now());
  if (recheckedRoots.has(root) || emptyTimers.has(root)) return;
  emptyTimers.set(
    root,
    setTimeout(() => {
      emptyTimers.delete(root);
      emptyRoots.delete(root);
      recheckedRoots.add(root);
      if (root.isConnected) scanNow();
    }, EMPTY_RECHECK_MS),
  );
}

function removeState(root) {
  const state = states.get(root);
  if (!state) return;
  state.runId += 1;
  clearPainted(state);
  autoObserver?.unobserve(state.root);
  state.button.closest('.xp-header-action')?.remove();
  state.bar.remove();
  states.delete(root);
}

/** Remove every article control and any translation shown in articles. */
export function teardownArticles() {
  for (const root of [...states.keys()]) removeState(root);
}

/** Idempotent pass: add / refresh the toolbar of every article on the page. */
export function scanArticles() {
  const config = cfg();
  const handle = articleHandle();
  if (!config.enabled || !config.articles || (handle && isAccountBlocked(handle))) {
    teardownArticles();
    return;
  }

  const body = dom.getArticleBody(document);
  const roots = body ? new Set([body]) : new Set();
  for (const root of [...states.keys()]) if (!roots.has(root) || !root.isConnected) removeState(root);
  if (!isAutoMode()) stopAutoObserving();

  for (const root of roots) {
    let state = states.get(root);
    if (!state) {
      // An image-only article has no translatable blocks. Re-walking its DOM on
      // every scan is wasted work; text that loads later is picked up by the
      // recheck after a short delay.
      const emptyAt = emptyRoots.get(root);
      if (emptyAt && performance.now() - emptyAt < EMPTY_RECHECK_MS) continue;
      if (!collectBlocks(root).some((block) => extractBlock(block))) {
        markEmpty(root);
        continue;
      }
      state = createBar(root);
    } else if (!state.bar.isConnected) {
      root.insertAdjacentElement('beforebegin', state.bar);
    }
    // `mountButton` probes the header (style reads + rects): only redo it when
    // X dropped the button or our bar, or when the first scan chose the fallback.
    const mounted =
      state.button.isConnected &&
      (state.button.closest('.xp-header-action') || state.button.parentElement === state.bar);
    if (!mounted) mountButton(state);
    else updateBar(state);
    const { button } = state;
    if (!button.classList.contains('is-loading')) {
      if (button.dataset.xpState === 'shown') setShown(state);
      else setIdle(state);
    }
    observeForAuto(state);
  }
}
