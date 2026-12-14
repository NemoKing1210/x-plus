import { Codes, logWarn } from '../../core/debug.js';
import { dom, getGeneration } from '../../core/compat/index.js';
import { UI_ATTR } from '../../core/constants.js';
import { getFeatureSettings } from '../../core/settings.js';
import { onRecords } from '../../core/scan.js';
import { POSTS_PEEK_ATTR, postsCss } from './posts.js';
import { pageMayNeedRefresh } from './page-refresh.js';
import { ruleApplies } from './rule-applies.js';
import { RULES, findStickyFeedHeaders, ruleId } from './rules.js';
import {
  CENTER_CSS,
  FEED_TABS_STATIC_CSS,
  LEFT_NAV,
  MENU_CENTER_CSS,
  MENU_HIDE_CSS,
  MENU_LEFT_CSS,
  PEEK_ATTR,
  PRIMARY_COLUMN,
  SIDEBAR,
  SIDEBAR_HIDE_CSS,
  SIDEBAR_RIGHT_CSS,
  STICKY_ATTR,
  contentWidthCss,
} from './layout-css.js';

/**
 * Applies the enabled rules: one generated stylesheet hides everything. Rules
 * that can be written in CSS (`css`) need nothing else. Rules that need JS to
 * locate their targets mark the matches with `data-xp-hide~="<rule id>"`:
 *
 *  - per-post rules (`inArticle`) run only for posts that were added or changed,
 *    synchronously inside the MutationObserver callback, i.e. before the browser
 *    paints, so nothing flashes and nothing rescans the whole page;
 *  - page-level rules (`find`: menu, sidebar, composer, …) run in a throttled pass
 *    that cannot be starved by a steady stream of mutations.
 *
 * Toggling a rule only rewrites the stylesheet and re-checks the posts on screen.
 */

const STYLE_ID = 'xp-interface-style';
const MARK_ATTR = 'data-xp-hide';
const HIDE = '{display:none!important}';
const PEEK_STYLE_ID = 'xp-interface-peek-style';
/** Most time one observer callback may spend on posts before it yields to the next frame. */
const BUDGET_MS = 8;
/** Minimum gap between two page-level passes. */
const PAGE_INTERVAL_MS = 120;

const isSwitchedOn = (cfg, rule) =>
  rule.view ? cfg.postView?.[rule.view] === true : cfg.enabled && cfg[rule.group]?.[rule.key] === true;

/** A rule is on when its switch is on AND its target exists on this DOM generation. */
const isRuleOn = (cfg, rule) => isSwitchedOn(cfg, rule) && ruleApplies(rule, getGeneration());

function ensureStyle() {
  let style = document.getElementById(STYLE_ID);
  if (!style) {
    style = document.createElement('style');
    style.id = STYLE_ID;
    (document.head || document.documentElement).appendChild(style);
  }
  return style;
}

/**
 * Selectors that hide a rule: its own CSS, or the marker its JS finder sets.
 * Empty strings are dropped: an empty selector would become `:not(…)` and hide the whole page.
 */
const selectorsOf = (rule) =>
  (rule.css ? [].concat(rule.css) : [`[${MARK_ATTR}~="${ruleId(rule)}"]`]).filter(Boolean);

/** Rewrite the stylesheet for the current settings. */
export function applyRuleStyles() {
  const cfg = getFeatureSettings('interface');
  // `:not([data-xp-peek])` lets the settings preview reveal a hidden element.
  const rules = RULES.filter((rule) => isRuleOn(cfg, rule))
    .flatMap(selectorsOf)
    .map((selector) => `${selector}:not([${PEEK_ATTR}])${HIDE}`)
    .join('\n');
  const css = [rules, contentWidthCss(cfg.contentWidth, { sidebar: !(cfg.enabled && cfg.sidebarHide) }), cfg.menuLeft ? MENU_LEFT_CSS : '',
    cfg.menuCenter ? MENU_CENTER_CSS : '',
    cfg.enabled && cfg.feedTabsStatic ? FEED_TABS_STATIC_CSS : '',
    cfg.enabled && cfg.sidebarHide ? SIDEBAR_HIDE_CSS : '',
    cfg.enabled && cfg.menuHide ? MENU_HIDE_CSS : '',
    cfg.sidebarRight || cfg.centerContent ? SIDEBAR_RIGHT_CSS : '',
    cfg.centerContent ? CENTER_CSS : '',
    postsCss(cfg.postView)].filter(Boolean).join('\n');
  // Settings apply often, but the sheet usually did not change (a theme flip, the
  // locale, a switch of another feature): skip the re-parse and style recalc.
  const style = ensureStyle();
  if (style.textContent !== css) style.textContent = css;
}

/* ------------------------------------------------------------------ */
/* Settings preview ("peek")                                           */
/* ------------------------------------------------------------------ */

const PEEK_HIGHLIGHT_CSS = `[${PEEK_ATTR}]{outline:2px solid var(--xp-accent,#1d9bf0)!important;outline-offset:3px;border-radius:6px;box-shadow:0 0 0 6px rgba(29,155,240,.25),0 0 24px 6px rgba(29,155,240,.35)!important;animation:xp-peek-pulse 1.1s ease-in-out infinite alternate}
@keyframes xp-peek-pulse{from{outline-color:rgba(29,155,240,.5)}to{outline-color:var(--xp-accent,#1d9bf0)}}
@media (prefers-reduced-motion:reduce){[${PEEK_ATTR}]{animation:none!important}}`;

/** Layout option → CSS it adds when switched on (`value` is the draft value). */
const LAYOUT_PEEK = {
  // The preview shows the saved right-column state: the sidebar only gets a
  // track in the generated width rules when it is visible.
  contentWidth: (value) => {
    const saved = getFeatureSettings('interface');
    return contentWidthCss(value, { sidebar: !(saved.enabled && saved.sidebarHide) });
  },
  menuLeft: () => MENU_LEFT_CSS,
  menuCenter: () => MENU_CENTER_CSS,
  feedTabsStatic: () => FEED_TABS_STATIC_CSS,
  sidebarHide: () => SIDEBAR_HIDE_CSS,
  menuHide: () => MENU_HIDE_CSS,
  sidebarRight: () => SIDEBAR_RIGHT_CSS,
  centerContent: () => [SIDEBAR_RIGHT_CSS, CENTER_CSS].join('\n'),
};

function peekStyle() {
  let style = document.getElementById(PEEK_STYLE_ID);
  if (!style) {
    style = document.createElement('style');
    style.id = PEEK_STYLE_ID;
    (document.head || document.documentElement).appendChild(style);
  }
  return style;
}

const isOnScreen = (node) => {
  const rect = node.getBoundingClientRect();
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.bottom > 0 &&
    rect.right > 0 &&
    rect.top < window.innerHeight &&
    rect.left < window.innerWidth
  );
};

/**
 * `node` itself, or its first descendant that has a size: X's left menu
 * `<header>` is a zero-size box whose fixed-position children are drawn.
 */
function visibleBox(node) {
  const queue = [node];
  while (queue.length) {
    const current = queue.shift();
    const rect = current.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return current;
    queue.push(...current.children);
  }
  return node;
}

/** Every element `rule` would hide right now (works whether or not the rule is on). */
function ruleTargets(rule) {
  if (rule.css) {
    const selector = [].concat(rule.css).filter(Boolean).join(',');
    return selector ? [...document.querySelectorAll(selector)] : [];
  }
  if (rule.inArticle) {
    return dom.getArticles(document).flatMap((article) => rule.inArticle(article, new Map()));
  }
  return rule.find ? rule.find(document) : [];
}

/** Stop any running preview and restore the page. */
export function endPeek() {
  document.querySelectorAll(`[${PEEK_ATTR}]`).forEach((node) => node.removeAttribute(PEEK_ATTR));
  document.getElementById(PEEK_STYLE_ID)?.remove();
  document.documentElement.removeAttribute(POSTS_PEEK_ATTR);
}

/**
 * Preview the draft post appearance on the page.
 * @returns {number} how many posts are visible on screen
 */
export function peekPosts(postView) {
  endPeek();
  document.documentElement.setAttribute(POSTS_PEEK_ATTR, '');
  peekStyle().textContent = postsCss(postView, true);
  const primary = dom.getPrimaryColumn(document);
  return primary ? dom.getArticles(primary).filter(isOnScreen).length : 0;
}

/**
 * Highlight what a rule hides: elements it targets are un-hidden (if they
 * were) and outlined. Works whether or not the rule is currently enabled.
 * @returns {number} how many of the targets are visible on screen
 */
export function peekRule(ruleKey) {
  endPeek();
  const rule = RULES.find((candidate) => ruleId(candidate) === ruleKey);
  if (!rule) return 0;
  let targets = [];
  try {
    targets = ruleTargets(rule);
  } catch (error) {
    logWarn(Codes.DECLUTTER_RULE, `peek "${ruleKey}" failed`, { error });
  }
  peekStyle().textContent = PEEK_HIGHLIGHT_CSS;
  targets.forEach((node) => node.setAttribute(PEEK_ATTR, ''));
  return targets.filter(isOnScreen).length;
}

/** Run `querySelectorAll` only when the compat fragment exists on this build. */
const selectAll = (selector) => (selector ? [...document.querySelectorAll(selector)] : []);

/** Layout option → the page elements it moves or resizes (outlined while previewing). */
const LAYOUT_TARGETS = {
  contentWidth: () => selectAll(PRIMARY_COLUMN),
  centerContent: () => selectAll(PRIMARY_COLUMN),
  menuLeft: () => selectAll(LEFT_NAV),
  menuCenter: () => selectAll(LEFT_NAV),
  menuHide: () => selectAll(LEFT_NAV),
  sidebarRight: () => selectAll(SIDEBAR),
  sidebarHide: () => selectAll(SIDEBAR),
  feedTabsStatic: () => selectAll(`[${STICKY_ATTR}]`),
};

/**
 * Temporarily apply one layout option (with its draft `value`) to the page
 * and outline the elements it affects.
 * @returns {number} how many of those elements are visible on screen
 */
export function peekLayout(key, value) {
  endPeek();
  if (key === 'feedTabsStatic') markSticky();
  const css = LAYOUT_PEEK[key]?.(value) ?? '';
  const targets = [...(LAYOUT_TARGETS[key]?.() ?? [])];
  // Un-hide the target itself, but outline the box that is actually drawn.
  const boxes = targets.map((node) => {
    node.setAttribute(PEEK_ATTR, '');
    const box = visibleBox(node);
    box.setAttribute(PEEK_ATTR, '');
    return box;
  });
  if (css || targets.length) peekStyle().textContent = `${css}
${PEEK_HIGHLIGHT_CSS}`;
  return boxes.filter(isOnScreen).length;
}

/* ------------------------------------------------------------------ */
/* Marking                                                             */
/* ------------------------------------------------------------------ */

let articleRules = [];
let pageRules = [];
let stickyNeeded = false;
let unsubscribe = null;
/** Posts that appeared or changed and still wait for their rules. */
const dirty = new Set();
let frame = 0;
let pageQueued = false;
let lastPage = 0;
/** article → what we marked for it (node → rule ids), so stale marks can be taken back. */
const applied = new WeakMap();
/** rule id → nodes marked by the previous page pass (timeline cells are reused by X). */
const pageApplied = new Map();

function addToken(node, id) {
  const current = node.getAttribute(MARK_ATTR) || '';
  if (current.split(' ').includes(id)) return;
  node.setAttribute(MARK_ATTR, `${current} ${id}`.trim());
}

function removeToken(node, id) {
  const tokens = (node.getAttribute(MARK_ATTR) || '').split(' ').filter((token) => token && token !== id);
  if (tokens.length) node.setAttribute(MARK_ATTR, tokens.join(' '));
  else node.removeAttribute(MARK_ATTR);
}

/** Recompute the marks of one post; X reuses DOM nodes, so marks that no longer apply are removed. */
function processArticle(article) {
  if (!article.isConnected) return;
  // A repost wrapper (or a quote) belongs to the post that owns its content.
  const post = dom.getPostRoot(article) || article;
  const memo = new Map();
  const fresh = new Map();
  for (const rule of articleRules) {
    const id = ruleId(rule);
    try {
      for (const node of rule.inArticle(post, memo)) {
        const ids = fresh.get(node);
        if (ids) ids.add(id);
        else fresh.set(node, new Set([id]));
      }
    } catch (error) {
      logWarn(Codes.DECLUTTER_RULE, `rule "${id}" failed`, { error });
    }
  }
  const previous = applied.get(post);
  if (previous) {
    for (const [node, ids] of previous) {
      const keep = fresh.get(node);
      for (const id of ids) if (!keep?.has(id)) removeToken(node, id);
    }
  }
  for (const [node, ids] of fresh) for (const id of ids) addToken(node, id);
  if (fresh.size) applied.set(post, fresh);
  else applied.delete(post);
}

/** Process queued posts; whatever does not fit the time budget moves to the next frame. */
function flush() {
  frame = 0;
  const started = performance.now();
  for (const article of dirty) {
    dirty.delete(article);
    processArticle(article);
    if (performance.now() - started > BUDGET_MS) break;
  }
  if (dirty.size) frame = requestAnimationFrame(flush);
}

/** Remember which wrappers float (they stop being `sticky` once un-stuck by us). */
function markSticky() {
  try {
    for (const node of findStickyFeedHeaders(document)) {
      if (!node.hasAttribute(STICKY_ATTR)) node.setAttribute(STICKY_ATTR, '');
    }
  } catch (error) {
    logWarn(Codes.DECLUTTER_RULE, 'sticky feed header lookup failed', { error });
  }
}

/** Page-level rules (menu, sidebar, composer, …) and the sticky feed header. */
function runPage() {
  lastPage = performance.now();
  if (stickyNeeded) markSticky();
  for (const rule of pageRules) {
    const id = ruleId(rule);
    let nodes;
    try {
      nodes = rule.find(document);
    } catch (error) {
      logWarn(Codes.DECLUTTER_RULE, `rule "${id}" failed`, { error });
      continue;
    }
    const fresh = new Set(nodes);
    // X reuses timeline cells: take back marks whose target no longer holds.
    const previous = pageApplied.get(id);
    if (previous) for (const node of previous) if (!fresh.has(node)) removeToken(node, id);
    for (const node of fresh) addToken(node, id);
    pageApplied.set(id, fresh);
  }
}

/** Throttled, not debounced: a page that never stops mutating still gets its pass. */
function schedulePage() {
  if (pageQueued || (!pageRules.length && !stickyNeeded)) return;
  pageQueued = true;
  const run = () => {
    pageQueued = false;
    runPage();
  };
  const wait = PAGE_INTERVAL_MS - (performance.now() - lastPage);
  if (wait > 0) setTimeout(run, wait);
  else requestAnimationFrame(run);
}

function onMutations(records) {
  let page = false;
  for (const record of records) {
    // Our own chrome: X never owns it and it never affects page-level rules.
    const target = record.target?.nodeType === 1 ? record.target : record.target?.parentElement;
    if (target?.closest?.(`[${UI_ATTR}]`)) continue;
    // A cell that is emptied out (X recycles timeline cells) may hold a page-level mark.
    // Removals inside a post only invalidate that post, not the page-wide finders.
    if (pageMayNeedRefresh(record, (node) => dom.getPostArticle(node))) page = true;
    for (const node of record.addedNodes) {
      if (node.nodeType !== 1) continue;
      // Inside our own UI: ignore. Inside a post: re-check that post.
      if (node.closest?.(`[${UI_ATTR}]`)) continue;
      const owner = dom.getPostArticle(node);
      if (owner) {
        if (articleRules.length) dirty.add(owner);
        continue;
      }
      page = true;
      if (articleRules.length) for (const article of dom.getArticles(node)) dirty.add(article);
    }
  }
  // Same task as the mutation, before the browser paints: nothing flashes.
  if (dirty.size && !frame) flush();
  if (page) schedulePage();
}

function setObserving(on) {
  if (on && !unsubscribe) {
    unsubscribe = onRecords(onMutations);
  } else if (!on && unsubscribe) {
    unsubscribe();
    unsubscribe = null;
    dirty.clear();
  }
}

/** Rule sets from the previous sync, so a value-only settings change skips the full pass. */
let lastRuleKey = '';

/** Forget marks of rules that are no longer enabled (a disabled rule never clears them itself). */
function dropDisabledPageMarks() {
  const active = new Set(pageRules.map(ruleId));
  for (const [id, nodes] of pageApplied) {
    if (active.has(id)) continue;
    for (const node of nodes) removeToken(node, id);
    pageApplied.delete(id);
  }
}

/**
 * Settings changed (or first start): recompute which rules are on, start / stop watching the
 * page and check everything that is on screen once.
 */
export function syncRules() {
  const cfg = getFeatureSettings('interface');
  const enabled = RULES.filter((rule) => isRuleOn(cfg, rule));
  articleRules = enabled.filter((rule) => rule.inArticle);
  pageRules = enabled.filter((rule) => rule.find);
  stickyNeeded = Boolean(cfg.enabled && cfg.feedTabsStatic);
  // A setting that only changes CSS values (content width, post appearance) has
  // already been written by `applyRuleStyles`; re-checking every post and page
  // target would repeat the same finders for nothing.
  const nextKey = `${articleRules.map(ruleId).join(',')}|${pageRules.map(ruleId).join(',')}|${stickyNeeded}`;
  const rulesChanged = nextKey !== lastRuleKey;
  lastRuleKey = nextKey;
  setObserving(articleRules.length > 0 || pageRules.length > 0 || stickyNeeded);
  dropDisabledPageMarks();
  if (!rulesChanged) return;
  if (articleRules.length) {
    for (const article of dom.getArticles(document)) dirty.add(article);
    if (!frame) flush();
  }
  runPage();
}

/** The URL changed: page-level targets (tabs, "Discover more", …) may have appeared or gone. */
export function refreshPage() {
  schedulePage();
}
