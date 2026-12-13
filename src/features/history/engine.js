import { dom } from '../../core/compat/index.js';
import { UI_ATTR } from '../../core/constants.js';
import { onRecords } from '../../core/scan.js';
import { updateFeatureSettings } from '../../core/settings.js';
import { getLocale } from '../../i18n/index.js';
import { createCellMarks } from '../filter/cell-marks.js';
import { readPost } from '../filter/facts.js';
import { createHistoryBar } from './bar.js';
import {
  compileState,
  isActive,
  isHistoryPage,
  linkTimestamp,
  matchesFacts,
  normalizeState,
  stateSignature,
} from './filter.js';

/**
 * The History filter on `x.com/i/history` and `/i/history/likes`.
 *
 * The card is page chrome: it sits between the sticky page header and the
 * route content. The filter itself works like the post filter — the whole
 * timeline cell is hidden through one generated stylesheet, and added posts
 * are read synchronously inside the mutation callback (before paint) with a
 * small time budget.
 *
 * Nothing is observed while no filter is set: opening the page costs the card
 * alone, not a fact pass over every post.
 */

const STYLE_ID = 'xp-history-style';
const MARK_ATTR = 'data-xp-history-hidden';
const BUDGET_MS = 8;
const HIDE_CSS = `[${MARK_ATTR}]{display:none!important}`;

/** Latest normalized settings section. */
let cfg = null;
/** Compiled filter of the current signature; `null` when nothing is hidden. */
let compiled = null;
let signature = null;
let bar = null;
let unsubscribe = null;
let frame = 0;
let needsFullPass = false;
let stats = { total: 0, shown: 0 };
const dirty = new Set();
const marked = createCellMarks(MARK_ATTR);

function ensureStyle() {
  let style = document.getElementById(STYLE_ID);
  if (!style) {
    style = document.createElement('style');
    style.id = STYLE_ID;
    (document.head || document.documentElement).appendChild(style);
  }
  return style;
}

function setHideCss(on) {
  const style = ensureStyle();
  const css = on ? HIDE_CSS : '';
  if (style.textContent !== css) style.textContent = css;
}

function clearMarks() {
  for (const node of document.querySelectorAll(`[${MARK_ATTR}]`)) {
    node.removeAttribute(MARK_ATTR);
  }
  marked.reset();
}

/** All posts of the primary column (the History list lives there, not in the sidebar). */
function articles() {
  const root = dom.getPrimaryColumn(document) || document;
  return dom.getArticles(root);
}

/**
 * Recompute one post. A quote's or a repost wrapper's article maps to the post
 * that owns it, so a quote's facts never hide the outer post. The date comes
 * from the status id, because the modern page renders no `<time>` element; an
 * unreadable post is left visible.
 */
function process(article) {
  const post = dom.getPostRoot(article) || article;
  if (!post?.isConnected) return;
  const cell = dom.getPostCell(post) || post;
  const facts = readPost(post, null);
  if (!facts) {
    marked.release(post);
    marked.prune(cell);
    return;
  }
  const link = dom.getTimeLink(post);
  facts.timestamp = linkTimestamp(link);
  // `matchesFacts` answers "this post passes the filter"; a post that fails is
  // the one to hide.
  if (!matchesFacts(facts, compiled)) {
    marked.claim(post, cell);
  } else {
    marked.release(post);
    // X recycles cells: drop claims of posts that no longer live inside it.
    marked.prune(cell);
  }
}

/** Count unique cells, not articles: a thread cell can hold more than one post. */
function refreshStats() {
  if (!compiled) {
    stats = { total: 0, shown: 0 };
  } else {
    const seen = new Set();
    let total = 0;
    let hidden = 0;
    for (const article of articles()) {
      const cell = dom.getPostCell(article) || article;
      if (seen.has(cell)) continue;
      seen.add(cell);
      total += 1;
      if (cell.hasAttribute(MARK_ATTR)) hidden += 1;
    }
    stats = { total, shown: total - hidden };
  }
  updateBar();
}

function flush() {
  frame = 0;
  const started = performance.now();
  for (const article of dirty) {
    dirty.delete(article);
    process(article);
    if (performance.now() - started > BUDGET_MS) break;
  }
  if (dirty.size) frame = requestAnimationFrame(flush);
  else refreshStats();
}

function queueAll() {
  for (const article of articles()) dirty.add(article);
  if (!frame) flush();
}

function onMutations(records) {
  let removed = false;
  for (const record of records) {
    const target = record.target?.nodeType === 1 ? record.target : record.target?.parentElement;
    // Changes inside our own card are not post changes (the bar is our UI).
    if (target?.closest?.(`[${UI_ATTR}]`)) continue;
    if (record.removedNodes.length) removed = true;
    for (const node of record.addedNodes) {
      if (node.nodeType !== 1) continue;
      if (node.closest?.(`[${UI_ATTR}]`)) continue;
      const owner = dom.getPostRoot(node);
      if (owner) {
        dirty.add(owner);
        continue;
      }
      for (const article of dom.getArticles(node)) {
        if (!article.closest(`[${UI_ATTR}]`)) dirty.add(article);
      }
    }
  }
  if (removed) marked.pruneDetached();
  // Same task as the mutation, before paint: nothing flashes.
  if (dirty.size && !frame) flush();
}

function setObserving(on) {
  if (on && !unsubscribe) {
    unsubscribe = onRecords(onMutations);
  } else if (!on && unsubscribe) {
    unsubscribe();
    unsubscribe = null;
    dirty.clear();
    if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }
}

function stopFiltering() {
  setObserving(false);
  clearMarks();
  setHideCss(false);
  compiled = null;
  signature = null;
  stats = { total: 0, shown: 0 };
}

function updateBar() {
  bar?.update(normalizeState(cfg), stats);
}

/** Insert the card after the page header, and recreate it when the UI language changed. */
function ensureMounted() {
  if (!cfg?.enabled || !isHistoryPage()) return;
  if (bar && (!bar.root.isConnected || bar.locale !== getLocale())) {
    bar.destroy();
    bar = null;
  }
  const slot = dom.getPageLeadSlot(document);
  const row = slot?.row;
  if (!row) return;
  if (!bar) {
    bar = createHistoryBar({ state: normalizeState(cfg), stats, onChange: commit });
  }
  // The anchor can go stale when X re-renders the header; append rather than
  // calling insertBefore with a node that is no longer a child of the row.
  const anchor = slot.before?.parentElement === row ? slot.before : null;
  const inPlace =
    bar.root.parentElement === row &&
    (anchor === bar.root || bar.root.nextElementSibling === anchor);
  if (!inPlace) row.insertBefore(bar.root, anchor);
  updateBar();
}

/** The bar edited a value: persist it; `apply` then repaints from the saved state. */
function commit(patch) {
  updateFeatureSettings('history', patch);
}

function teardown() {
  if (!bar && !compiled && !unsubscribe && !document.getElementById(STYLE_ID)) return;
  stopFiltering();
  if (bar) {
    bar.destroy();
    bar = null;
  }
  document.getElementById(STYLE_ID)?.remove();
}

/** Settings apply: route gate, mount and (re)compile. */
export function sync(next) {
  cfg = next && typeof next === 'object' ? next : null;
  if (!cfg?.enabled || !isHistoryPage()) {
    teardown();
    return;
  }
  ensureMounted();
  const state = normalizeState(cfg);
  if (!isActive(state)) {
    if (compiled || unsubscribe) stopFiltering();
    updateBar();
    return;
  }
  const nextSignature = stateSignature(state);
  if (nextSignature === signature && compiled) {
    // Only UI state (collapsed) changed: the list is already filtered.
    updateBar();
    return;
  }
  signature = nextSignature;
  compiled = compileState(state);
  setHideCss(true);
  setObserving(true);
  needsFullPass = false;
  queueAll();
}

/** DOM scan: the card may have been dropped by an X re-render; the list may be new. */
export function scan() {
  if (!cfg?.enabled || !isHistoryPage()) {
    teardown();
    return;
  }
  ensureMounted();
  if (!compiled) {
    updateBar();
    return;
  }
  if (needsFullPass) {
    needsFullPass = false;
    queueAll();
  }
}

/** SPA navigation: a new route may leave or enter the History pages. */
export function navigate() {
  if (!cfg?.enabled || !isHistoryPage()) {
    teardown();
    return;
  }
  needsFullPass = true;
}
