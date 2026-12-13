import { emit } from '../../core/bus.js';
import { dom } from '../../core/compat/index.js';
import { SHORTS_CELL_ATTR, SHORTS_FOCUS_ATTR, SHORTS_SETTLED_ATTR, SHORTS_SURFACE_ATTR, SHORTS_UNCLIP_ATTR, UI_ATTR } from '../../core/constants.js';
import { isVerbose, logInfo } from '../../core/debug.js';
import { getFeatureSettings, updateFeatureSettings } from '../../core/settings.js';
import { isVisible } from '../../utils/dom.js';
import { isAutoPaused, runAutoplay, setAutoPaused, stopAutoplay } from './autoplay.js';
import { hideNav, pulseNav, syncNav } from './nav.js';
import { STEP_KEY } from './keys.js';
import { cellPosts, windowAround } from './units.js';
import { startVideos, stopVideos, syncVideos } from './videos.js';

/**
 * Shorts mode: the feed moves one post at a time (wheel, ↑ / ↓, J / K). The
 * post nearest to the middle of the screen is `active` (slightly larger), the
 * previous / next ones are `prev` / `next`, the rest `far` (all blurred, each with
 * its own opacity) — styles in styles/shorts.css.
 *
 * Posts that X joins with a thread line (a reply under its post, a self-thread)
 * are one "post" here: they are marked, scaled, centred and stepped over together.
 *
 * We never touch X's own layout: marks go on the timeline cells
 * (`data-xp-shorts`), the visual effect is applied to each cell's post surface
 * (the card X rounds and colours — the article on the legacy build, the cell's
 * inner div on the modern one, where the article is narrower than the card; X
 * positions the cells themselves with transforms), and scrolling is a plain
 * `window.scrollTo` driven by our own tween, so X's virtualization and infinite
 * scroll keep working.
 */

const ROOT_ATTR = 'data-xp-shorts-on';
const CELL_ATTR = SHORTS_CELL_ATTR;
/** How long a post must stay current before it counts as read (and may be translated), in ms. */
const SETTLE_MS = 450;

/** Pages where posts are a conversation, not a feed. */
const NOT_A_FEED = /(?:^|\/)status\/|^\/(?:messages|settings|compose|i\/(?:grok|flow))(?:\/|$)/;
/** Keys in these keep their meaning. */
const INTERACTIVE_SELECTOR =
  'input, textarea, select, video, audio, [contenteditable=""], [contenteditable="true"], [role="textbox"], [role="slider"]';

/** The thread line is a thin vertical bar at most this wide (px)... */
const LINE_MAX_WIDTH = 6;
/** ...within this distance (px) of the avatar's vertical axis. */
const LINE_AXIS_SLACK = 30;
/** How long a cell's thread-line check is reused, in ms (+ jitter, so cells do not expire together). */
const LINES_TTL = 8000;
/** A cell where no line was found is checked again sooner (X may not have drawn it yet). */
const NO_LINES_TTL = 2000;
/** Thread lines are only looked for in cells within this many screens of the viewport. */
const LINES_RANGE = 1.5;
/** Scroll-driven re-marking runs at most this often, in ms. */
const UPDATE_EVERY_MS = 100;
/** The overlay check (selector scan + computed style) is reused this long, in ms. */
const OVERLAY_TTL = 200;
/** While an overlay is open, its close is looked for this often, in ms (X may hide it in place). */
const OVERLAY_RECHECK_MS = 500;
/** While scrolling to a post the target is re-measured every this many frames. */
const REMEASURE_FRAMES = 4;
/** After arriving, the post is re-centred once if the layout moved under it (images, buttons), after this long, in ms. */
const RECENTRE_AFTER_MS = 350;
/** Moves smaller than this (px) are not worth a correction. */
const RECENTRE_MIN = 6;
/** Spare pixels on top of the growth when widening a clip wrapper (scale rounding). */
const CLIP_PAD = 4;
/**
 * How many cells around the active one are measured and marked. X keeps a long
 * tail of posts in the DOM as the feed is scrolled; measuring, marking and
 * blurring all of them on every scroll tick made the mode heavier the further
 * the user went. The active post always sits inside this window, so stepping
 * still finds its neighbours, and everything outside it is off screen.
 */
const WINDOW_CELLS = 20;

/** Duration multiplier of the transitions (scroll and grow / blur) per `speed` setting. */
const SPEED = { slow: 1.7, normal: 1, fast: 0.55, instant: 0 };
/** Base length of the grow / blur transition, in seconds. */
const FADE_SECONDS = 0.5;

const KEY_STEP = { ArrowDown: 1, ArrowUp: -1, [STEP_KEY.next]: 1, [STEP_KEY.prev]: -1 };
/** Space keeps its meaning on controls: it presses the focused one. */
const PRESSABLE_SELECTOR =
  'button, a[href], summary, [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"]';
/** Breathing room kept above / below a post that is taller than the screen. */
const TALL_MARGIN = 48;
/** A post whose edge is this close to the screen edge counts as fully seen. */
const EDGE_SLACK = 24;
/** Wheel events closer than this belong to one gesture (trackpad inertia). */
const GESTURE_GAP_MS = 120;

/**
 * One "post" of the mode: a single cell, or the cells of a thread.
 * @typedef {{ cell: Element, cells: Element[], tops: number[], rect: { top: number, bottom: number, height: number } }} Unit
 */

let active = false;
let frame = 0;
/** @type {{ id: number, until: number } | null} */
let tween = null;
/** First cell of the unit we are scrolling to; counts as active until the tween ends. */
let pinned = null;
let lastWheelAt = 0;
let lastWheelAbs = 0;
/** Whether the wheel gesture in progress is left to the browser (a post taller than the screen). */
let wheelNative = false;
let lastUpdateAt = 0;
let frameTimer = 0;
/** Cells / surfaces currently marked by us, so pruning does not query the page. */
const markedCells = new Set();
const markedSurfaces = new Set();
let recentreTimer = 0;
let recentreBudget = 0;
let lastInputAt = 0;
let overlayAt = 0;
let overlayOpenNow = false;
let overlayTimer = 0;
/** First cell of the unit whose settle timer runs / has run, that timer, and whether it fired. */
let settleTarget = null;
let settleTimer = 0;
let settleFired = false;
/** Cells carrying the settled mark, so clearing them does not query the whole document. */
const settledCells = new Set();
/**
 * Cell the measured window is built around, and its index in the cell list at
 * the last collect. X recycles cells, so a missing node falls back to the index
 * (validated against the viewport) instead of re-measuring the whole feed.
 */
let anchorCell = null;
let anchorIndex = -1;
/** Cells of the current unit, handed to the auto-scroll loop instead of a document query. */
let activeCells = [];
const linesCache = new WeakMap();
/** Wrappers currently widened for the grown post, and the margin written for them. */
let unclipNodes = [];
let unclipBleed = '';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Whether the current page is a list of posts the mode makes sense on. */
export function isFeedPage() {
  return !NOT_A_FEED.test(location.pathname);
}

/** Only overlays that are on screen count: X keeps closed menus and dialogs in the DOM. */
function overlayOpen() {
  if (document.fullscreenElement) return true;
  const now = performance.now();
  if (now - overlayAt < OVERLAY_TTL) return overlayOpenNow;
  overlayAt = now;
  overlayOpenNow = false;
  for (const node of dom.getOverlayRoots(document)) {
    if (isVisible(node)) {
      overlayOpenNow = true;
      break;
    }
  }
  return overlayOpenNow;
}

/**
 * X opens a dialog or menu by adding nodes, so a scan hides the controls. It may
 * close it in place (a style or attribute change), which adds no node and fires
 * no scan: while an overlay is open, look again until it is gone.
 */
function recheckOverlay() {
  if (overlayTimer) return;
  overlayTimer = setTimeout(() => {
    overlayTimer = 0;
    if (!active) return;
    overlayAt = 0; // drop the cached "open" answer
    schedule();
  }, OVERLAY_RECHECK_MS);
}

function clearOverlayRecheck() {
  if (!overlayTimer) return;
  clearTimeout(overlayTimer);
  overlayTimer = 0;
}

/** The sidebar / left navigation: the wheel over them scrolls natively. */
let chromeNodes = [];

/**
 * Resolve the page chrome once per sync instead of on every wheel event: the
 * wheel handler runs for the whole session, and two document queries per tick
 * were part of the scroll cost.
 */
function refreshChrome() {
  chromeNodes = [dom.getSidebarColumn(document), dom.getLeftNav(document)].filter(Boolean);
}

function inChrome(node) {
  for (const bar of chromeNodes) if (bar.contains(node)) return true;
  return false;
}

/** Our panels and buttons handle their own input (settings, nav, toasts). */
function inOwnUi(node) {
  return Boolean(node.closest?.(`[${UI_ATTR}]`));
}

/* ------------------------------------------------------------------ */
/* Posts                                                               */
/* ------------------------------------------------------------------ */

/**
 * Whether a thread line of `article` runs above / below its avatar: X draws
 * that as a thin vertical line in the avatar column. Found by shape, not by
 * class, so a renamed atomic class does not break it: a thin empty bar in the
 * avatar column that ends at the avatar (line above) or starts from it (below).
 */
function threadLinesOf(article) {
  const found = { above: false, below: false, bars: [] };
  const avatar = dom.getAuthorAvatar(article);
  const a = avatar?.getBoundingClientRect();
  if (!a?.width) return found;
  const axis = a.left + a.width / 2;

  // The avatar column: the avatar's ancestor just below the place where the
  // post's text column joins it. It holds the avatar and nothing but the
  // thread lines, so any thin empty bar in it is one.
  const column = dom.getAvatarColumn(article);
  if (!column) return found;
  for (const node of dom.getThreadLineCandidates(article)) {
    if (node.childElementCount || avatar.contains(node) || node.contains(avatar)) continue;
    const r = node.getBoundingClientRect();
    if (r.width <= 0 || r.width > LINE_MAX_WIDTH || r.height < 2) continue;
    if (Math.abs(r.left + r.width / 2 - axis) > LINE_AXIS_SLACK) continue;
    found.bars.push({ top: Math.round(r.top - a.top), bottom: Math.round(r.bottom - a.bottom), width: r.width });
    if (r.bottom <= a.top + 6) found.above = true;
    else if (r.top >= a.bottom - 6) found.below = true;
  }
  return found;
}

/**
 * Whether the cell continues a thread above it / goes on below it. Only the
 * cell's first post can carry a line above and only its last post a line
 * below: X may draw a whole thread inside one cell (a post and its reply in
 * the 2026 modern build), and that inner join must not link the cell to its
 * neighbours — otherwise the next, unrelated post is pulled into the unit.
 */
function threadLines(cell, rect) {
  const now = performance.now();
  const cached = linesCache.get(cell);
  if (cached && now < cached.until) return cached;

  const lines = { above: false, below: false, until: now + NO_LINES_TTL * (0.75 + Math.random() * 0.5) };
  // Far from the screen nothing is read (and nothing cached): it is checked once it comes near.
  const margin = window.innerHeight * LINES_RANGE;
  if (rect.bottom < -margin || rect.top > window.innerHeight + margin) return lines;
  linesCache.set(cell, lines);

  const posts = cellPosts(dom.getArticles(cell));
  if (!posts.length) return lines;
  const top = threadLinesOf(posts[0]);
  const bottom = posts.length === 1 ? top : threadLinesOf(posts[posts.length - 1]);
  lines.above = top.above;
  lines.below = bottom.below;
  if (lines.above || lines.below) lines.until = now + LINES_TTL * (0.75 + Math.random() * 0.5);
  if (verbose()) {
    logInfo('shorts', 'thread lines', {
      above: lines.above,
      below: lines.below,
      posts: posts.length,
      bars: bottom === top ? top.bars : [...top.bars, ...bottom.bars],
      column: dom.getAvatarColumn(posts[0])?.className,
    });
  }
  return lines;
}

function verbose() {
  return isVerbose();
}

/**
 * Whether `lower` continues the thread of `upper`: they are neighbours (no other
 * cell between) and the thread line runs out of one or into the other. One
 * of the two is enough, so a line that is drawn differently does not break it.
 */
function linked(upper, lower) {
  if (lower.index !== upper.index + 1) return false;
  return threadLines(upper.cell, upper.rect).below || threadLines(lower.cell, lower.rect).above;
}

/**
 * Posts of `cells[from..to]`, top to bottom; threads merged into one unit.
 * @param {Element[]} cells
 * @param {number} from
 * @param {number} to
 * @returns {Unit[]}
 */
function collectRange(cells, from, to) {
  // Every cell that takes room, so two posts with something else between them
  // ("show more replies", a suggestion) are not mistaken for neighbours.
  const boxes = [];
  for (let i = from; i <= to; i += 1) {
    const cell = cells[i];
    // Hidden posts (clean-up rules, collapsed or not yet laid out) have no box
    // to centre on; as a target they would send the scroll anywhere.
    const rect = cell.getBoundingClientRect();
    if (!rect.height) continue;
    boxes.push({ cell, rect, post: dom.getArticles(cell).length > 0 });
  }
  boxes.sort((a, b) => a.rect.top - b.rect.top);
  const singles = [];
  boxes.forEach((box, index) => {
    if (box.post) singles.push({ cell: box.cell, rect: box.rect, index });
  });

  /** @type {Unit[]} */
  const units = [];
  let run = [];
  const flush = () => {
    if (!run.length) return;
    const top = run[0].rect.top;
    const bottom = run[run.length - 1].rect.bottom;
    units.push({
      cell: run[0].cell,
      cells: run.map((entry) => entry.cell),
      tops: run.map((entry) => entry.rect.top),
      rect: { top, bottom, height: bottom - top },
    });
    run = [];
  };
  for (const entry of singles) {
    if (run.length && !linked(run[run.length - 1], entry)) flush();
    run.push(entry);
  }
  flush();
  return units;
}

/** Remember the unit the next window is built around. */
function remember(units, cells) {
  const current = pickActive(units);
  if (current) {
    anchorCell = current.cell;
    anchorIndex = cells.indexOf(current.cell);
  }
  return units;
}

/**
 * Posts of the timeline, top to bottom; threads merged into one unit.
 *
 * Only a window of cells around the active one is measured: X keeps a long
 * tail of posts in the DOM, and walking all of them on every ~10 Hz update
 * made the mode slower the longer the feed was scrolled. The window slides
 * with the active post; a native jump (scrollbar, PageDown) or a recycled
 * anchor leaves the window away from the viewport, and that one update falls
 * back to the full list.
 * @returns {Unit[]}
 */
function collect() {
  const column = dom.getPrimaryColumn(document);
  if (!column) return [];
  const cells = dom.getPostCells(column);
  if (!cells.length) return [];
  const all = () => remember(collectRange(cells, 0, cells.length - 1), cells);

  // The active cell, or (when X recycled the node) its last known index. A
  // stale index is caught by the viewport check below.
  let anchor = anchorCell ? cells.indexOf(anchorCell) : -1;
  if (anchor < 0) anchor = anchorIndex;
  if (anchor < 0 || anchor >= cells.length) return all();

  const { from, to } = windowAround(anchor, cells.length, WINDOW_CELLS);
  if (from === 0 && to === cells.length - 1) return all();
  const units = collectRange(cells, from, to);
  const current = pickActive(units);
  if (!current) return all();
  // The active post must cover the middle of the screen. When it cannot be
  // found inside the window, or only at its edge, the real one may be just
  // outside: measure everything once and re-centre the window.
  const middle = window.innerHeight / 2;
  const covered = current.rect.top <= middle && current.rect.bottom >= middle;
  const at = units.indexOf(current);
  if (!covered && (at === 0 || at === units.length - 1)) return all();

  anchorCell = current.cell;
  anchorIndex = cells.indexOf(current.cell);
  return units;
}

/** The card of a cell: cached while X keeps the node inside the same cell. */
const surfaceCache = new WeakMap();

/**
 * The element that carries the scale / blur / fade of a cell's post: the card
 * X rounds and colours (`dom.getPostSurface`), not the article inside it — on
 * the modern build the article is narrower than the card, so scaling it would
 * grow the content inside a card that stays put.
 * @param {Element} cell
 * @returns {Element | null}
 */
function surfaceOf(cell) {
  const cached = surfaceCache.get(cell);
  if (cached?.isConnected && cell.contains(cached)) return cached;
  const article = cellPosts(dom.getArticles(cell))[0];
  const surface = article ? dom.getPostSurface(article) : null;
  if (surface) surfaceCache.set(cell, surface);
  return surface;
}

/**
 * Wrappers whose clipping would cut the grown current post (read-only: called
 * with the other layout reads, before anything is written back).
 *
 * X clips the feed inside `overflow: hidden` wrappers as wide as the column, and
 * the card scales about its middle, so half of the growth hangs outside them and
 * is cut off at the sides. Each such wrapper gets an `overflow-clip-margin`
 * (styles/shorts.css) at least as wide as the overhang: the margin widens what
 * is painted and hit-tested, but not what is scrolled — `overflow: clip` makes
 * no scroll container, so no horizontal scrollbar appears, and X's tab slide
 * stays clipped except for that small bleed. Wrappers the card still fits
 * inside are left alone, so the page frame is not touched for a typical scale.
 * @param {Element | null} surface  the grown card
 * @param {number} scale            1 = not grown
 * @returns {{ nodes: Element[], bleed: number }}
 */
function measureClip(surface, scale) {
  const result = { nodes: [], bleed: 0 };
  if (!surface || !(scale > 1)) return result;
  // Layout width: the box's own rect is already scaled (and the scale is being animated).
  const half = surface.offsetWidth / 2;
  if (!(half > 0)) return result;
  const rect = surface.getBoundingClientRect();
  const middle = (rect.left + rect.right) / 2;
  const left = middle - half;
  const right = middle + half;
  const overhang = half * (scale - 1) + CLIP_PAD;
  for (let node = surface.parentElement; node && node !== document.body; node = node.parentElement) {
    const style = getComputedStyle(node);
    const x = style.overflowX;
    const y = style.overflowY;
    // A real scroller must keep scrolling: only wrappers that already clip are widened.
    if (x === 'auto' || x === 'scroll' || y === 'auto' || y === 'scroll') continue;
    if (x !== 'hidden' && x !== 'clip' && y !== 'hidden' && y !== 'clip') continue;
    const box = node.getBoundingClientRect();
    const gap = Math.min(left - box.left, box.right - right);
    if (gap >= overhang) continue; // the grown card still fits inside this one
    result.nodes.push(node);
    result.bleed = Math.max(result.bleed, Math.ceil(overhang - gap));
  }
  return result;
}

/** Put the marks and the margin on the wrappers `measureClip` found (writes only). */
function applyClip(measured) {
  for (const node of unclipNodes) {
    if (!measured.nodes.includes(node)) node.removeAttribute(SHORTS_UNCLIP_ATTR);
  }
  for (const node of measured.nodes) {
    if (!node.hasAttribute(SHORTS_UNCLIP_ATTR)) node.setAttribute(SHORTS_UNCLIP_ATTR, '');
  }
  unclipNodes = measured.nodes;
  const bleed = `${measured.bleed}px`;
  if (bleed !== unclipBleed) {
    unclipBleed = bleed;
    document.documentElement.style.setProperty('--xp-shorts-bleed', bleed);
  }
}

/** Distance from the middle of the screen; 0 while the post covers it. */
function distanceToMiddle(rect) {
  const middle = window.innerHeight / 2;
  if (rect.top <= middle && rect.bottom >= middle) return 0;
  return Math.min(Math.abs(rect.top - middle), Math.abs(rect.bottom - middle));
}

/** @param {Unit[]} units */
function pickActive(units) {
  if (pinned) {
    const unit = units.find((candidate) => candidate.cell === pinned);
    if (unit) return unit;
  }
  let best = null;
  let bestDistance = Infinity;
  for (const unit of units) {
    const distance = distanceToMiddle(unit.rect);
    if (distance < bestDistance) {
      best = unit;
      bestDistance = distance;
    }
  }
  return best;
}

function clearSettled() {
  clearTimeout(settleTimer);
  settleTimer = 0;
  settleTarget = null;
  settleFired = false;
  // Tracked in a Set instead of re-querying the document (which grows with the
  // feed) on every change of the current post.
  for (const cell of settledCells) cell.removeAttribute(SHORTS_SETTLED_ATTR);
  settledCells.clear();
}

/** Mark the cells (once each) and tell the other features. */
function settleCells(cells) {
  for (const cell of cells) {
    if (!cell.isConnected || cell.hasAttribute(SHORTS_SETTLED_ATTR)) continue;
    cell.setAttribute(SHORTS_SETTLED_ATTR, '');
    settledCells.add(cell);
    emit('shorts:settled', cell);
  }
}

/**
 * Tell the other features which post is really being read: the current one,
 * after it has stayed current for SETTLE_MS (posts flown past cost nothing).
 * @param {Unit | null} unit
 */
function trackSettled(unit, enabled) {
  if (!enabled || !unit) {
    if (settleTarget) clearSettled();
    return;
  }
  if (unit.cell === settleTarget) {
    // A reply that loaded after the post settled joins it.
    if (settleFired) settleCells(unit.cells);
    return;
  }
  clearSettled();
  settleTarget = unit.cell;
  // Right away: whatever is already prepared for this post may show now.
  for (const cell of unit.cells) emit('shorts:active', cell);
  settleTimer = setTimeout(() => {
    settleTimer = 0;
    if (!active || settleTarget !== unit.cell) return;
    settleFired = true;
    // The thread may have grown meanwhile: take the current cells.
    const units = collect();
    const at = units.findIndex((candidate) => candidate.cell === unit.cell);
    settleCells(units[at]?.cells ?? unit.cells);
    // The post after it is the likely next stop: let others prepare it (nothing is shown).
    if (getFeatureSettings('shorts').translateNext) {
      for (const cell of units[at + 1]?.cells ?? []) emit('shorts:ahead', cell);
    }
  }, SETTLE_MS);
}

/**
 * Mark the units and tell the other features. A step hands in the units it has
 * already collected, so the first frame of the tween costs no second layout
 * read; everyone else lets it collect.
 * @param {Unit[] | null} units
 */
function update(units = null) {
  frame = 0;
  if (!active) return;
  lastUpdateAt = performance.now();
  // `requestAnimationFrame` hands in a timestamp: only a real list is used.
  const list = Array.isArray(units) ? units : collect();
  const current = pickActive(list);
  activeCells = current?.cells ?? [];
  const cfg = getFeatureSettings('shorts');
  const at = list.indexOf(current);
  // Read before anything is written: the grown post may hang over a wrapper X clips.
  const clip = measureClip(current ? surfaceOf(current.cell) : null, cfg.scale / 100);

  // Place the controls before writing cell attributes: `place()` reads layout,
  // and interleaving reads after writes forces a synchronous reflow.
  const overlay = overlayOpen();
  syncNav(
    {
      visible: Boolean(current) && cfg.buttons && !overlay,
      canPrev: at > 0 || window.scrollY > 4,
      canNext: true,
      auto: !cfg.autoplay ? 'off' : isAutoPaused() ? 'paused' : 'running',
    },
    NAV_ACTIONS,
  );
  // Keep looking while an overlay is open: the close may add no node, so no scan
  // would bring the controls back (the share sheet closes this way).
  if (overlay && cfg.buttons) recheckOverlay();
  else clearOverlayRecheck();

  const seen = new Set();
  const surfaces = new Set();
  list.forEach((unit, index) => {
    const state = index === at ? 'active' : index === at - 1 ? 'prev' : index === at + 1 ? 'next' : 'far';
    // The current thread grows from its own middle, so the joins between its posts stay put.
    const origin = (unit.rect.top + unit.rect.bottom) / 2;
    unit.cells.forEach((cell, i) => {
      seen.add(cell);
      const surface = surfaceOf(cell);
      if (surface) {
        surfaces.add(surface);
        if (!surface.hasAttribute(SHORTS_SURFACE_ATTR)) surface.setAttribute(SHORTS_SURFACE_ATTR, '');
      }
      if (cell.getAttribute(CELL_ATTR) !== state) cell.setAttribute(CELL_ATTR, state);
      if (state === 'active') {
        const offset = `${Math.round(origin - unit.tops[i])}px`;
        if (cell.style.getPropertyValue('--xp-shorts-oy') !== offset) cell.style.setProperty('--xp-shorts-oy', offset);
      }
    });
  });
  // X reuses cells: drop marks from the ones that stopped being posts. Keep
  // the marked nodes in a Set instead of re-querying the whole document on
  // every ~10 Hz update.
  for (const cell of markedCells) {
    if (seen.has(cell)) continue;
    cell.removeAttribute(CELL_ATTR);
    markedCells.delete(cell);
  }
  for (const surface of markedSurfaces) {
    if (surfaces.has(surface)) continue;
    surface.removeAttribute(SHORTS_SURFACE_ATTR);
    markedSurfaces.delete(surface);
  }
  for (const cell of seen) markedCells.add(cell);
  for (const surface of surfaces) markedSurfaces.add(surface);
  applyClip(clip);
  // Only the posts the mode currently marks can play (or must be silenced);
  // walking the whole document picked up the long tail X keeps in the DOM too.
  syncVideos(seen, current?.cells ?? [], !tween);
  trackSettled(current, cfg.translateOnlyCurrent);
}

/**
 * Re-mark soon: on the next frame, but at most every UPDATE_EVERY_MS (scroll
 * events are far more frequent than the marks need). Not while we scroll
 * ourselves: the tween has marked the target already.
 */
function schedule() {
  if (frame || frameTimer || tween) return;
  const wait = UPDATE_EVERY_MS - (performance.now() - lastUpdateAt);
  if (wait > 0) {
    frameTimer = setTimeout(() => {
      frameTimer = 0;
      frame = requestAnimationFrame(() => update());
    }, wait);
  } else {
    frame = requestAnimationFrame(() => update());
  }
}

function clearMarks() {
  if (frame) cancelAnimationFrame(frame);
  clearTimeout(frameTimer);
  frame = 0;
  frameTimer = 0;
  for (const cell of markedCells) {
    cell.removeAttribute(CELL_ATTR);
    cell.style.removeProperty('--xp-shorts-oy');
  }
  markedCells.clear();
  for (const surface of markedSurfaces) surface.removeAttribute(SHORTS_SURFACE_ATTR);
  markedSurfaces.clear();
  for (const node of document.querySelectorAll(`[${SHORTS_UNCLIP_ATTR}]`)) {
    node.removeAttribute(SHORTS_UNCLIP_ATTR);
  }
  unclipNodes = [];
  unclipBleed = '';
  anchorCell = null;
  anchorIndex = -1;
  activeCells = [];
  document.documentElement.style.removeProperty('--xp-shorts-bleed');
}

/* ------------------------------------------------------------------ */
/* Scrolling                                                           */
/* ------------------------------------------------------------------ */

function maxScroll() {
  return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
}

/** Scroll offset that puts the cells in the middle (or at the top, when taller than the screen). */
function offsetFor(cells) {
  const view = window.innerHeight;
  let top = Infinity;
  let bottom = -Infinity;
  for (const cell of cells) {
    const rect = cell.getBoundingClientRect();
    top = Math.min(top, rect.top);
    bottom = Math.max(bottom, rect.bottom);
  }
  const height = bottom - top;
  if (!(height > 0)) return null;
  const start = window.scrollY + top;
  const wanted = height > view - TALL_MARGIN * 2 ? start - TALL_MARGIN : start + height / 2 - view / 2;
  return clamp(Math.round(wanted), 0, maxScroll());
}

/** A tween that outlived its time (frames stopped, e.g. background tab) no longer blocks input. */
function animating() {
  return Boolean(tween) && performance.now() < tween.until;
}

function stopTween() {
  clearTimeout(recentreTimer);
  recentreTimer = 0;
  if (tween) cancelAnimationFrame(tween.id);
  tween = null;
  pinned = null;
}

/**
 * Ease the window to `target()` (re-read every frame, so layout shifts do not derail it).
 * @param {() => number | null} target
 * @param {Element | null} cell    unit being scrolled to; stays active until the tween ends
 * @param {Unit[] | null} units    units already collected by the caller, when it has them
 */
function animateTo(target, cell = null, units = null) {
  stopTween();
  pinned = cell;
  const factor = SPEED[getFeatureSettings('shorts').speed] ?? 1;
  const from = window.scrollY;
  // Direct assignment instead of `scrollTo({ ... })` every frame: no options to
  // parse at 60 Hz, and no horizontal scroll to reset.
  const scroller = document.scrollingElement || document.documentElement;
  const jump = (top) => {
    scroller.scrollTop = top;
  };

  if (reducedMotion() || factor === 0) {
    const now = target();
    if (now != null) jump(now);
    pinned = null;
    update(units);
    return;
  }
  let to = target();
  if (to == null) {
    pinned = null;
    return;
  }
  let frames = 0;
  const duration = clamp(340 + Math.abs(to - from) * 0.1, 360, 620) * factor;
  const startedAt = performance.now();
  const state = { id: 0, until: startedAt + duration + 400 };
  tween = state;
  // Mark the target right away so the grow / blur transitions run together with the scroll.
  update(units);
  const step = (now) => {
    if (tween !== state) return;
    const progress = Math.min(1, (now - startedAt) / duration);
    // Smoothstep: no abrupt start or stop, and half the peak speed of ease-in-out
    // cubic, so a frame the browser drops covers less ground — the step glides
    // instead of jumping.
    const eased = progress * progress * (3 - 2 * progress);
    // The target is re-measured now and then (layout can shift while we go), not every frame.
    if (frames++ % REMEASURE_FRAMES === 0 || progress >= 1) {
      const measured = target();
      if (measured == null) {
        stopTween();
        update();
        return;
      }
      to = measured;
    }
    jump(from + (to - from) * eased);
    if (progress < 1) {
      state.id = requestAnimationFrame(step);
    } else {
      stopTween();
      update();
      if (cell) scheduleRecentre();
    }
  };
  state.id = requestAnimationFrame(step);
}

/**
 * X keeps changing a post's size after we arrive (images load, buttons appear),
 * and its cells are positioned absolutely, so nothing keeps the post centred.
 * Once, shortly after arriving, look again and ease the last bit if needed —
 * unless the user has already moved on.
 */
function scheduleRecentre() {
  if (recentreBudget <= 0) return;
  recentreBudget -= 1;
  clearTimeout(recentreTimer);
  const arrivedAt = performance.now();
  recentreTimer = setTimeout(() => {
    recentreTimer = 0;
    if (!active || tween || lastInputAt > arrivedAt) return;
    const units = collect();
    const current = pickActive(units);
    if (!current) return;
    const want = offsetFor(current.cells);
    const off = want == null ? 0 : Math.abs(want - window.scrollY);
    if (off < RECENTRE_MIN || off > window.innerHeight * 0.5) return;
    animateTo(() => offsetFor(current.cells), current.cell, units);
  }, RECENTRE_AFTER_MS);
}

/** @param {Unit} unit @param {Unit[] | null} units */
function scrollToUnit(unit, units = null) {
  recentreBudget = 1;
  animateTo(() => offsetFor(unit.cells), unit.cell, units);
}

/** Move one post up (-1) or down (1). */
function go(direction, units = null) {
  pulseNav(direction);
  const list = units ?? collect();
  const current = pickActive(list);
  if (!current) return;
  const target = list[list.indexOf(current) + direction];
  if (target) {
    scrollToUnit(target, list);
    return;
  }
  // The neighbour is not in the DOM yet (X renders a window of the feed, and
  // loads more at the end): move a little in that direction so it gets
  // rendered, never to the start of the feed.
  const top = clamp(Math.round(window.scrollY + direction * window.innerHeight * 0.6), 0, maxScroll());
  if (top !== window.scrollY) animateTo(() => top, null, list);
}

/** Button handler: one step at a time, like the keys. */
function step(direction) {
  if (active && !animating()) go(direction);
}

/** Pause or resume the running auto-scroll. */
function togglePause() {
  setAutoPaused(!isAutoPaused());
  update();
}

/** The button: starts auto-scroll when it is off, otherwise pauses / resumes it. */
function toggleAuto() {
  if (getFeatureSettings('shorts').autoplay) togglePause();
  else updateFeatureSettings('shorts', { autoplay: true });
}

const NAV_ACTIONS = { step, toggleAuto };

/* ------------------------------------------------------------------ */
/* Input                                                               */
/* ------------------------------------------------------------------ */

function onWheel(event) {
  if (!active || event.ctrlKey || event.defaultPrevented) return;
  lastInputAt = performance.now();
  if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
  const direction = Math.sign(event.deltaY);
  if (!direction || !(event.target instanceof Element)) return;
  // Cheap target checks first; the overlay lookup has its own cache.
  if (inOwnUi(event.target) || inChrome(event.target) || overlayOpen()) return;
  const now = performance.now();
  const strength = Math.abs(event.deltaY);
  // A new gesture starts after a pause or with a stronger push; the tail of a
  // trackpad flick only gets weaker.
  const fresh = now - lastWheelAt > GESTURE_GAP_MS || strength > lastWheelAbs + 4;
  lastWheelAt = now;
  lastWheelAbs = strength;

  // Events that only continue what is already decided cost no layout reads:
  // the tail of a gesture, and everything while we are scrolling.
  if (animating() || !fresh) {
    if (wheelNative && !animating()) return;
    event.preventDefault();
    event.stopPropagation();
    return;
  }

  // One collect for the whole step: `go` uses the same list for its target.
  const units = collect();
  const current = pickActive(units);
  if (!current) return;

  // A post (or thread) taller than the screen scrolls natively until its edge is in view.
  const { rect } = current;
  wheelNative =
    (direction > 0 && rect.bottom > window.innerHeight - EDGE_SLACK) || (direction < 0 && rect.top < EDGE_SLACK);
  if (wheelNative) return;

  event.preventDefault();
  event.stopPropagation();
  go(direction, units);
}

function onKeyDown(event) {
  if (!active || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  lastInputAt = performance.now();
  const cfg = getFeatureSettings('shorts');

  // Pause / resume key of auto-scroll (a plain key, set in the settings).
  if (cfg.autoplay && cfg.autoKey && event.code === cfg.autoKey && !event.shiftKey) {
    const origin = event.target instanceof Element ? event.target : document.activeElement;
    if (inOwnUi(origin) || origin?.closest?.(INTERACTIVE_SELECTOR) || overlayOpen()) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) {
      togglePause();
      pulseNav(0);
    }
    return;
  }

  if (!cfg.keys) return;
  const space = event.code === 'Space' || event.key === ' ';
  // Shift only turns Space around (as in the browser): Shift + Space goes back.
  if (event.shiftKey && !space) return;
  const direction = space ? (event.shiftKey ? -1 : 1) : (KEY_STEP[event.code] ?? KEY_STEP[event.key]);
  if (!direction) return;
  const target = event.target instanceof Element ? event.target : document.activeElement;
  if (inOwnUi(target) || target?.closest?.(INTERACTIVE_SELECTOR) || overlayOpen()) return;
  if (space && target?.closest?.(PRESSABLE_SELECTOR)) return;

  event.preventDefault();
  event.stopPropagation();
  if (!animating()) go(direction);
}

/* ------------------------------------------------------------------ */
/* Lifecycle                                                           */
/* ------------------------------------------------------------------ */

function start() {
  active = true;
  document.documentElement.setAttribute(ROOT_ATTR, '');
  window.addEventListener('wheel', onWheel, { capture: true, passive: false });
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  startVideos();
  const units = collect();
  update(units);
  // Settle on the post nearest to the middle right away.
  const current = pickActive(units);
  if (current) scrollToUnit(current, units);
}

function stop() {
  active = false;
  stopTween();
  document.documentElement.removeAttribute(ROOT_ATTR);
  document.documentElement.removeAttribute(SHORTS_FOCUS_ATTR);
  window.removeEventListener('wheel', onWheel, true);
  window.removeEventListener('keydown', onKeyDown, true);
  window.removeEventListener('scroll', schedule);
  window.removeEventListener('resize', schedule);
  stopVideos();
  clearMarks();
  clearSettled();
  stopAutoplay();
  clearOverlayRecheck();
  hideNav();
}

const AUTOPLAY_API = {
  cells: () => activeCells,
  moving: animating,
  blocked: overlayOpen,
  step: () => step(1),
  toggle: togglePause,
};

/** Last Shorts custom-property values written to `<html>`; repeated scans skip the writes. */
let lastVars = '';

/** Bring the mode in line with the settings and the current page. Idempotent. */
export function syncShorts() {
  const cfg = getFeatureSettings('shorts');
  refreshChrome();
  const values = {
    '--xp-shorts-scale': String(cfg.scale / 100),
    '--xp-shorts-blur': `${cfg.blur}px`,
    '--xp-shorts-prev-opacity': String(cfg.prevOpacity / 100),
    '--xp-shorts-next-opacity': String(cfg.nextOpacity / 100),
    // Posts further away follow the fainter of the two neighbours.
    '--xp-shorts-far-opacity': String(Math.min(cfg.prevOpacity, cfg.nextOpacity) / 100),
    '--xp-shorts-time': `${FADE_SECONDS * (SPEED[cfg.speed] ?? 1)}s`,
  };
  const signature = Object.values(values).join('|');
  const style = document.documentElement.style;
  // X may rewrite `<html>`'s style attribute wholesale (color scheme), which
  // drops our properties without changing their values: re-check one of them.
  if (signature !== lastVars || !style.getPropertyValue('--xp-shorts-scale')) {
    lastVars = signature;
    for (const [name, value] of Object.entries(values)) style.setProperty(name, value);
  }

  const wanted = cfg.enabled && isFeedPage();
  if (wanted && !active) start();
  else if (!wanted && active) stop();
  else if (active) schedule();

  document.documentElement.toggleAttribute(SHORTS_FOCUS_ATTR, active && cfg.translateOnlyCurrent);

  if (active && cfg.autoplay) runAutoplay(AUTOPLAY_API);
  else stopAutoplay();
}
