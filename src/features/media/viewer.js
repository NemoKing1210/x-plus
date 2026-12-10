import { dom } from '../../core/compat/index.js';
import { el, silencePointerEvents } from '../../utils/dom.js';
import { cfg, tm } from './config.js';

/**
 * Photo viewer zoom. In X's full-screen photo view (`…/photo/N`):
 *
 *  - mouse wheel / trackpad pinch zooms towards the cursor;
 *  - drag pans a zoomed photo (touch: one finger pans, two fingers pinch);
 *  - double click toggles between fit and 2.5×;
 *  - `+` / `-` zoom, `0` resets;
 *  - a small pill shows the zoom level with −, + and reset controls.
 *
 * The transform is applied straight to X's own <img>, so everything X does
 * (arrows, close, swipe) keeps working at 100 % and is paused only while the
 * photo is zoomed in and being dragged.
 */

const GRID_ATTR = 'data-xp-grid';
const MIN_SCALE = 0.2;
const MAX_SCALE = 8;
const DOUBLE_CLICK_SCALE = 2.5;
const KEY_STEP = 1.4;
const DRAG_THRESHOLD = 4;
const EDIT_TARGET = 'input, textarea, select, [contenteditable="true"]';
/** A composer/media dialog has an editable field; the full-screen photo view does not. */
const COMPOSER_TARGET = 'textarea, [contenteditable="true"]';

const state = {
  img: null,
  /** Element that gets the transform: the <img> plus the wrapper X paints the photo with. */
  node: null,
  /** Full-screen layer behind the photo (gets the grid). */
  layer: null,
  src: '',
  scale: 1,
  x: 0,
  y: 0,
  /** Active pointers: id → {x, y}. */
  pointers: new Map(),
  pinchDistance: 0,
  dragMoved: false,
  suppressClick: false,
};

let installed = false;
let pill = null;
let pillLabel = null;
/** Whether the last scan saw an open photo viewer (kept for the input gate). */
let viewerPresent = false;
/** The layer our non-passive wheel listener is attached to, if any. */
let wheelLayer = null;

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */

const enabled = () => cfg().photoZoom;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** The photo viewer's images; cached briefly so one zoom gesture is one query. */
let imagesCache = { at: 0, list: null };

function viewerImages() {
  const now = performance.now();
  if (imagesCache.list && now - imagesCache.at < 250) return imagesCache.list;
  // X's modal surfaces also host the composer. A dialog with an editable field
  // is not the photo viewer, even if it shows large images.
  const list = dom.getViewerImages(document).filter((img) => {
    const dialog = img.closest?.('[role="dialog"]');
    return !dialog || !dialog.querySelector(COMPOSER_TARGET);
  });
  imagesCache = { at: now, list };
  return list;
}

/** Wheel is non-passive: attach it to the viewer only, never to the whole page. */
function attachWheel(layer) {
  if (!layer || wheelLayer === layer) return;
  detachWheel();
  layer.addEventListener('wheel', onWheel, { capture: true, passive: false });
  wheelLayer = layer;
}

function detachWheel() {
  if (!wheelLayer) return;
  wheelLayer.removeEventListener('wheel', onWheel, { capture: true });
  wheelLayer = null;
}

/** The URL of the sharper rendition already probed for the adopted photo. */
let sharperFor = '';
/** Cached stage rect (the viewer is fixed; it only changes with the viewport). */
let layerRectCache = null;

function stageRect() {
  if (!state.layer) return null;
  if (
    layerRectCache &&
    layerRectCache.el === state.layer &&
    layerRectCache.vw === window.innerWidth &&
    layerRectCache.vh === window.innerHeight
  ) {
    return layerRectCache.rect;
  }
  const rect = state.layer.getBoundingClientRect();
  layerRectCache = { el: state.layer, vw: window.innerWidth, vh: window.innerHeight, rect };
  return rect;
}

/**
 * Cheap gate for the document-level input handlers: while no viewer is open
 * they must not query the page at all, or a normal feed scroll pays for the
 * viewer lookup on every wheel event. The scan refreshes `viewerPresent`.
 */
function viewerOpen() {
  return Boolean(state.img?.isConnected) || viewerPresent;
}

/** The visible photo under the pointer (the carousel keeps neighbours off-screen). */
function imageAt(x, y) {
  for (const img of viewerImages()) {
    const rect = img.getBoundingClientRect();
    if (rect.width > 40 && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
      return img;
    }
  }
  return null;
}

function adopt(img) {
  if (state.img === img && state.src === img.src) return;
  clearImage(state.node);
  state.layer?.removeAttribute(GRID_ATTR);
  detachWheel();
  state.img = img;
  state.node = transformTarget(img);
  state.layer = dom.getViewerStage(img);
  sharperFor = '';
  layerRectCache = null;
  attachWheel(state.layer);
  syncGrid();
  state.src = img.src;
  state.scale = 1;
  state.x = 0;
  state.y = 0;
}

/**
 * X may paint the photo with a background layer next to a hidden <img>, so
 * transform the smallest wrapper that is the same size as the <img>.
 */
function transformTarget(img) {
  const box = img.getBoundingClientRect();
  let node = img;
  for (let i = 0; i < 3; i += 1) {
    const parent = node.parentElement;
    if (!parent || parent === document.body) break;
    const rect = parent.getBoundingClientRect();
    if (rect.width > box.width * 1.03 + 2 || rect.height > box.height * 1.03 + 2) break;
    node = parent;
  }
  return node;
}

function clearImage(img) {
  if (!img) return;
  img.style.removeProperty('transform');
  img.style.removeProperty('transition');
  img.style.removeProperty('cursor');
  img.style.removeProperty('will-change');
}

/** Keep the photo from being dragged completely out of view. */
function clampPan() {
  const node = state.node;
  if (!node) return;
  const rect = node.getBoundingClientRect();
  const baseW = rect.width / state.scale;
  const baseH = rect.height / state.scale;
  const limitX = Math.max(0, (baseW * state.scale + window.innerWidth) / 2 - 80);
  const limitY = Math.max(0, (baseH * state.scale + window.innerHeight) / 2 - 80);
  state.x = clamp(state.x, -limitX, limitX);
  state.y = clamp(state.y, -limitY, limitY);
}

function render(animate = false) {
  const img = state.node;
  if (!img) return;
  if (Math.abs(state.scale - 1) < 0.02) state.scale = 1;
  img.style.willChange = 'transform';
  img.style.transition = animate ? 'transform 0.18s ease' : 'none';
  img.style.transform = `translate(${state.x}px, ${state.y}px) scale(${state.scale})`;
  img.style.cursor = 'grab';
  renderPill();
}

/** Zoom to `next`, keeping the point (px, py) of the screen fixed. */
function zoomAt(px, py, next, animate = false) {
  const img = state.img;
  if (!img || !state.node) return;
  const target = clamp(next, MIN_SCALE, MAX_SCALE);
  // Screen → image-centre coordinates at the current transform.
  const rect = state.node.getBoundingClientRect();
  const cx = rect.left + rect.width / 2 - state.x;
  const cy = rect.top + rect.height / 2 - state.y;
  const ratio = target / state.scale;
  state.x = px - cx - (px - cx - state.x) * ratio;
  state.y = py - cy - (py - cy - state.y) * ratio;
  state.scale = target;
  clampPan();
  render(animate);
  if (target > 1) loadSharper(img);
}

function resetZoom(animate = true) {
  if (!state.img) return;
  state.scale = 1;
  state.x = 0;
  state.y = 0;
  render(animate);
}

/** While zoomed, swap in the original rendition so details stay crisp. */
function loadSharper(img) {
  let url;
  try {
    url = new URL(img.src);
  } catch {
    return;
  }
  if (url.searchParams.get('name') === 'orig' || !url.searchParams.has('name')) return;
  url.searchParams.set('name', 'orig');
  const next = url.href;
  // Zooming fires this on every wheel step; probe each rendition once.
  if (sharperFor === next) return;
  sharperFor = next;
  const probe = new Image();
  probe.onload = () => {
    if (state.img !== img || img.src === next) return;
    img.src = next;
    state.src = img.src;
  };
  probe.onerror = () => {
    if (sharperFor === next) sharperFor = '';
  };
  probe.src = next;
}

/** Grid behind the photo so any picture stands out. */
function syncGrid() {
  const on = enabled() && cfg().photoGrid;
  state.layer?.toggleAttribute(GRID_ATTR, on);
}

/* ------------------------------------------------------------------ */
/* Zoom indicator                                                      */
/* ------------------------------------------------------------------ */

function pillButton(label, text, onActivate) {
  const button = el('button', 'xp-zoom__btn', text);
  button.type = 'button';
  button.title = label;
  button.setAttribute('aria-label', label);
  silencePointerEvents(button);
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    onActivate();
  });
  return button;
}

function ensurePill() {
  if (pill) return pill;
  pill = el('div', 'xp-zoom');
  pill.setAttribute('role', 'group');
  pillLabel = pillButton(tm('zoomReset'), '100%', () => resetZoom());
  pillLabel.classList.add('xp-zoom__level');
  pill.append(
    pillButton(tm('zoomOut'), '−', () => stepZoom(1 / KEY_STEP)),
    pillLabel,
    pillButton(tm('zoomIn'), '+', () => stepZoom(KEY_STEP)),
  );
  document.body.append(pill);
  return pill;
}

function renderPill() {
  const visible = Boolean(state.img) && (state.scale !== 1 || state.x !== 0 || state.y !== 0);
  if (!visible && !pill) return;
  ensurePill();
  pill.classList.toggle('is-visible', visible);
  if (!visible) return;
  pillLabel.textContent = `${Math.round(state.scale * 100)}%`;
  // Reading the stage rect per render (once per wheel event / drag frame) forces
  // a layout; the viewer is fixed, so the cached box is fresh enough.
  const rect = stageRect();
  if (rect) {
    // Centre on the photo stage (the grid element) and keep clear of X's action bar.
    pill.style.left = `${rect.left + rect.width / 2}px`;
    pill.style.bottom = `${Math.max(0, window.innerHeight - rect.bottom) + 88}px`;
  }
}

function stepZoom(factor) {
  const img = state.img ?? viewerImages().find((node) => node.getBoundingClientRect().width > 40);
  if (!img) return;
  adopt(img);
  zoomAt(window.innerWidth / 2, window.innerHeight / 2, state.scale * factor, true);
}

/* ------------------------------------------------------------------ */
/* Input                                                               */
/* ------------------------------------------------------------------ */



function onWheel(event) {
  if (!enabled() || !viewerOpen()) return;
  const img = imageAt(event.clientX, event.clientY);
  if (!img) return;
  event.preventDefault();
  event.stopPropagation();
  adopt(img);
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
  const speed = event.ctrlKey ? 0.01 : 0.0018;
  const factor = Math.exp(-event.deltaY * unit * speed);
  zoomAt(event.clientX, event.clientY, state.scale * factor);
}

function pinchDistance() {
  const [a, b] = [...state.pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function onPointerDown(event) {
  if (!enabled() || !viewerOpen()) return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  const img = imageAt(event.clientX, event.clientY);
  if (!img) return;
  adopt(img);
  if (!state.pointers.size) {
    // Pan/pinch is the only consumer of pointermove: attach it for the gesture
    // instead of keeping a non-passive listener on the whole document.
    document.addEventListener('pointermove', onPointerMove, { capture: true, passive: false });
  }
  state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  state.dragMoved = false;
  if (state.pointers.size === 2) state.pinchDistance = pinchDistance();
  // Dragging a photo is ours, not X's swipe-to-dismiss.
  event.stopPropagation();
  event.preventDefault();
  if (state.node) state.node.style.cursor = 'grabbing';
}

function onPointerMove(event) {
  const last = state.pointers.get(event.pointerId);
  if (!last || !state.img) return;
  const point = { x: event.clientX, y: event.clientY };
  state.pointers.set(event.pointerId, point);

  if (state.pointers.size >= 2) {
    const distance = pinchDistance();
    const [a, b] = [...state.pointers.values()];
    if (state.pinchDistance > 0) {
      zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, state.scale * (distance / state.pinchDistance));
    }
    state.pinchDistance = distance;
    state.dragMoved = true;
    event.preventDefault();
    return;
  }

  const dx = point.x - last.x;
  const dy = point.y - last.y;
  if (!state.dragMoved && Math.hypot(dx, dy) < DRAG_THRESHOLD) {
    // Keep sub-threshold moves for the next event so a click stays a click.
    state.pointers.set(event.pointerId, last);
    return;
  }
  state.dragMoved = true;
  state.x += dx;
  state.y += dy;
  clampPan();
  render();
  event.preventDefault();
  event.stopPropagation();
}

function onPointerEnd(event) {
  if (!state.pointers.delete(event.pointerId)) return;
  state.pinchDistance = 0;
  const dragged = state.dragMoved;
  if (!state.pointers.size) {
    state.dragMoved = false;
    document.removeEventListener('pointermove', onPointerMove, { capture: true });
  }
  if (dragged) {
    // The click that follows a drag must not close the viewer.
    state.suppressClick = true;
    setTimeout(() => {
      state.suppressClick = false;
    }, 0);
  }
  if (state.img) render();
}

function onClick(event) {
  if (!state.suppressClick) return;
  event.preventDefault();
  event.stopPropagation();
}

function onDoubleClick(event) {
  if (!enabled() || !viewerOpen()) return;
  const img = imageAt(event.clientX, event.clientY);
  if (!img) return;
  event.preventDefault();
  event.stopPropagation();
  adopt(img);
  if (state.scale !== 1 || state.x !== 0 || state.y !== 0) resetZoom();
  else zoomAt(event.clientX, event.clientY, DOUBLE_CLICK_SCALE, true);
}

function onKeyDown(event) {
  if (!enabled() || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target instanceof Element && event.target.closest(EDIT_TARGET)) return;
  if (!viewerOpen()) return;
  if (event.key === '+' || event.key === '=') stepZoom(KEY_STEP);
  else if (event.key === '-' || event.key === '_') stepZoom(1 / KEY_STEP);
  else if (event.key === '0') resetZoom();
  else return;
  event.preventDefault();
  event.stopPropagation();
}

function onDragStart(event) {
  if (
    enabled() &&
    viewerOpen() &&
    event.target instanceof Element &&
    viewerImages().includes(event.target)
  ) {
    event.preventDefault();
  }
}

/* ------------------------------------------------------------------ */
/* Lifecycle                                                           */
/* ------------------------------------------------------------------ */

function install() {
  if (installed) return;
  installed = true;
  const capture = { capture: true };
  // The wheel listener is non-passive and belongs to the viewer, not the page:
  // see attachWheel. pointermove is attached only while a drag is in progress.
  document.addEventListener('pointerdown', onPointerDown, capture);
  document.addEventListener('pointerup', onPointerEnd, capture);
  document.addEventListener('pointercancel', onPointerEnd, capture);
  document.addEventListener('click', onClick, capture);
  document.addEventListener('dblclick', onDoubleClick, capture);
  document.addEventListener('keydown', onKeyDown, capture);
  document.addEventListener('dragstart', onDragStart, capture);
}

/**
 * Called on settings change, DOM scans and navigation: wires the listeners
 * once and drops zoom state when the viewer closed or moved to another photo.
 */
export function syncPhotoViewer() {
  const on = enabled();
  if (on) install();
  else {
    detachWheel();
    imagesCache = { at: 0, list: null };
  }
  const images = on ? viewerImages() : [];
  viewerPresent = images.length > 0;
  if (on && !state.img) {
    const first = images.find((node) => node.getBoundingClientRect().width > 40);
    if (first) adopt(first);
  }
  // X can re-render the viewer around the same photo: move the wheel listener
  // to the new stage instead of leaving it on a detached node.
  if (on && state.img && (!state.layer || !state.layer.isConnected)) {
    state.layer = dom.getViewerStage(state.img);
    layerRectCache = null;
    attachWheel(state.layer);
  }
  syncGrid();
  const img = state.img;
  if (!img) return;
  const gone = !img.isConnected || !enabled();
  if (gone || (state.src !== img.src && !img.src.includes(state.src.split('?')[0]))) {
    clearImage(state.node);
    state.layer?.removeAttribute(GRID_ATTR);
    detachWheel();
    layerRectCache = null;
    document.removeEventListener('pointermove', onPointerMove, { capture: true });
    state.layer = null;
    state.img = null;
    state.node = null;
    state.src = '';
    state.scale = 1;
    state.x = 0;
    state.y = 0;
    state.pointers.clear();
    renderPill();
  }
}
