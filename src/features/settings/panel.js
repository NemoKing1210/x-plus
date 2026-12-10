import { dom } from '../../core/compat/index.js';
import {
  SCRIPT_NAME,
  SCRIPT_VERSION,
  SETTINGS_DOCK_KEY,
} from '../../core/constants.js';
import { getFeatures } from '../../core/features.js';
import {
  getDefaults,
  persistedSettings,
  previewSettings,
  saveSettings,
  snapshotSettings,
} from '../../core/settings.js';
import { getValue, setValue } from '../../core/storage.js';
import { t } from '../../i18n/index.js';
import { icon } from '../../ui/icons.js';
import { showToast } from '../../ui/toast.js';
import { debounce, el, isVisible } from '../../utils/dom.js';
import { confirmDialog } from './confirm.js';
import { clampDockWidth, DOCK_COMPACT, DOCK_DEFAULT, DOCK_GAP, DOCK_MAX, DOCK_MIN, useFullDock } from './dock.js';
import { endPeek, renderTab } from './renderer.js';
import { buildIndex, highlight, searchIndex, tokenize } from './search.js';

/**
 * Docked settings panel: a full-height rail on the right that **pushes the
 * page** aside while it is open, so every change can be watched on the real
 * timeline. Edits are applied to the page immediately (`previewSettings`) but
 * stay in memory: Save persists them, Cancel (or closing) puts the snapshot
 * taken when the panel opened back on the page.
 *
 * The rail docks at every window size: the page keeps a minimum width next to
 * it and is shifted, never covered. On a narrow window there is no room for a
 * usable page beside it, so below `DOCK_FULL` the panel takes the whole
 * viewport instead (`is-full`). Below `DOCK_COMPACT` the tab rail drops its
 * labels so the controls stay usable.
 *
 * Structure: header, a vertical tab rail (icons + labels) and a content column
 * with the active tab title, search, the lazily rendered tab body and the
 * Reset / Cancel / Save footer. The left edge is a drag handle that resizes and
 * remembers the rail width.
 */

const ROOT_ID = 'xp-settings-root';
/** Matches the slide / padding transitions in settings.css. */
const CLOSE_MS = 280;

/** Rail glyph per tab; unknown tabs fall back to the gear. */
const TAB_ICONS = {
  general: 'sliders',
  appearance: 'palette',
  translate: 'translate',
  screenshot: 'camera',
  media: 'image',
  shorts: 'play',
  interface: 'layout',
  filter: 'filter',
  cache: 'database',
  backup: 'archive',
  updates: 'sparkles',
  about: 'info',
};

/** @type {null | { root: HTMLElement, panel: HTMLElement, strip: HTMLElement,
 *   ink: HTMLElement, body: HTMLElement, tabTitle: HTMLElement,
 *   tabBadge: HTMLElement, status: HTMLElement, resizer: HTMLElement,
 *   draft: object, baseline: object, tabs: object[], active: string,
 *   rendered: Map<string, { panel: HTMLElement, view: ReturnType<typeof renderTab> }>,
 *   search: object, width: number, wanted: number, compact: boolean,
 *   full: boolean, saving: boolean }} */
let state = null;
/** Panel being animated out; a reopen cancels it instead of stacking roots. */
let closing = null;
let viewportFrame = 0;

const clone = (value) => JSON.parse(JSON.stringify(value));

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */

/** X's layout viewport (fixed positioning) ends before the page scrollbar. */
function layoutWidth() {
  return document.documentElement?.clientWidth || window.innerWidth || 0;
}

function setVar(name, value) {
  document.documentElement.style.setProperty(name, value);
}

function clearVars() {
  for (const name of ['--xp-settings-dock', '--xp-settings-panel']) {
    document.documentElement.style.removeProperty(name);
  }
}

function syncGeometry() {
  if (!state) return;
  setVar('--xp-settings-panel', `${state.width}px`);
  state.resizer.setAttribute('aria-valuenow', String(state.width));
}

/**
 * Push the page aside by the panel width plus a gap. The panel never overlays
 * the page and never touches it: there is no modal mode to switch to, only the
 * full-width panel for a window that has no room for a page beside it and the
 * compact rail for small widths.
 *
 * In the full mode the panel spans the viewport, so there is nothing to keep
 * beside it: the page shift goes to zero and the whole rail fits (`is-compact`
 * depends on the effective width, not on the remembered one).
 */
function syncDockMode(viewport = layoutWidth()) {
  if (!state) return;
  const full = useFullDock(viewport);
  const effective = full ? viewport : state.width;
  const compact = effective < DOCK_COMPACT;
  const modeChanged = full !== state.full || compact !== state.compact;
  state.full = full;
  state.compact = compact;
  state.root.classList.toggle('is-full', full);
  state.root.classList.toggle('is-compact', compact);
  document.documentElement.classList.add('xp-settings-docked');
  setVar('--xp-settings-dock', `${full ? 0 : state.width + DOCK_GAP}px`);
  // The pill's geometry only depends on the rail mode: re-measuring it on
  // every pointer frame of a resize was a forced layout per frame.
  if (modeChanged || !state.inkReady) {
    state.inkReady = true;
    moveInk();
  }
}

function applyWidth(width, { persist = false } = {}) {
  if (!state) return;
  // Remember what the user asked for, so a temporarily small window does not
  // overwrite the choice: the effective width is re-derived from it on resize.
  state.wanted = Number.isFinite(Number(width)) ? Number(width) : state.wanted;
  state.width = clampDockWidth(state.wanted, layoutWidth());
  syncGeometry();
  syncDockMode();
  if (persist) setValue(SETTINGS_DOCK_KEY, Math.round(state.wanted));
}

/* ------------------------------------------------------------------ */
/* Tabs                                                                */
/* ------------------------------------------------------------------ */

/** Tabs contributed by every registered feature, in feature order. */
function collectTabs() {
  const tabs = [];
  for (const feature of getFeatures()) {
    for (const tab of feature.tabs || []) tabs.push({ ...tab, featureId: feature.id });
  }
  return tabs;
}

function tabButton(tab, active) {
  const button = el('button', `xp-settings__tab${active ? ' is-active' : ''}`);
  button.type = 'button';
  button.id = `xp-tab-${tab.id}`;
  button.dataset.xpTab = tab.id;
  // Navigation buttons, not ARIA tabs: the page's own `[role="tab"]` styles
  // (feed tabs) would otherwise repaint this rail.
  if (active) button.setAttribute('aria-current', 'true');
  button.setAttribute('aria-controls', `xp-panel-${tab.id}`);
  button.tabIndex = active ? 0 : -1;
  button.title = t(tab.titleKey);

  const glyph = el('span', 'xp-settings__tab-icon');
  glyph.innerHTML = icon(TAB_ICONS[tab.id] || 'settings');
  button.append(glyph, el('span', 'xp-settings__tab-label', t(tab.titleKey)));
  applyNavBadge(button, tab);
  return button;
}

/**
 * A tab may declare `navBadge()` returning a short translated label while it
 * has something the user has not seen (the Updates tab does). The dot sits on
 * the tab icon, so it works in the compact rail too, and the label joins the
 * tooltip for screen readers.
 */
function applyNavBadge(button, tab) {
  const badge = typeof tab.navBadge === 'function' ? tab.navBadge() || '' : '';
  button.title = badge ? `${t(tab.titleKey)} · ${badge}` : t(tab.titleKey);
  const glyph = button.querySelector('.xp-settings__tab-icon');
  let dot = glyph?.querySelector('.xp-settings__tab-dot');
  if (badge && !dot && glyph) {
    dot = el('span', 'xp-settings__tab-dot');
    dot.setAttribute('aria-hidden', 'true');
    glyph.appendChild(dot);
  } else if (!badge) {
    dot?.remove();
  }
}

/** Re-read every tab's badge (opening a tab may have marked it as seen). */
function syncNavBadges() {
  if (!state) return;
  for (const button of state.strip.querySelectorAll('[data-xp-tab]')) {
    const tab = state.tabs.find((candidate) => candidate.id === button.dataset.xpTab);
    if (tab) applyNavBadge(button, tab);
  }
}

/* ------------------------------------------------------------------ */
/* Panels                                                              */
/* ------------------------------------------------------------------ */

function ensurePanel(tab) {
  let entry = state.rendered.get(tab.id);
  if (entry) return entry;

  const panel = el('div', 'xp-settings__panel');
  panel.id = `xp-panel-${tab.id}`;
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-labelledby', `xp-tab-${tab.id}`);
  panel.hidden = true;

  const view = renderTab(tab, {
    draft: state.draft,
    featureId: tab.featureId,
    onChange: () => onDraftChange(tab.featureId),
    rerender: rerenderAll,
  });
  panel.appendChild(view.root);
  state.body.appendChild(panel);

  entry = { panel, view };
  state.rendered.set(tab.id, entry);
  return entry;
}

/**
 * Park the sliding pill on the active tab. `offsetTop`/`offsetHeight` are read
 * from the rail, so the pill follows the tabs through label wrapping, the
 * compact rail and the rail's own scrolling.
 */
function moveInk() {
  if (!state?.ink) return;
  const active = state.strip.querySelector('.xp-settings__tab.is-active');
  if (!active) return;
  state.ink.style.height = `${active.offsetHeight}px`;
  state.ink.style.transform = `translateY(${active.offsetTop}px)`;
}

function activateTab(tabId) {
  const tab = state.tabs.find((candidate) => candidate.id === tabId);
  if (!tab) return;
  state.active = tabId;
  ensurePanel(tab);

  state.strip.querySelectorAll('[data-xp-tab]').forEach((button) => {
    const on = button.dataset.xpTab === tabId;
    button.classList.toggle('is-active', on);
    if (on) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
    button.tabIndex = on ? 0 : -1;
  });
  for (const [id, entry] of state.rendered) {
    const on = id === tabId;
    entry.panel.classList.toggle('is-active', on);
    entry.panel.hidden = !on;
  }
  moveInk();
  state.body.scrollTop = 0;
  updateHeader();
  // Rendering a tab may have consumed its badge (the Updates tab marks the
  // release as seen), so the rail is refreshed after the panel exists.
  syncNavBadges();
  state.strip
    .querySelector('.xp-settings__tab.is-active')
    ?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
}

/** Drop every rendered panel and rebuild the active one (reset / import). */
function rerenderAll() {
  if (!state) return;
  for (const { panel } of state.rendered.values()) panel.remove();
  state.rendered.clear();
  activateTab(state.active);
  updateHeader();
}

/* ------------------------------------------------------------------ */
/* Draft, preview and status                                           */
/* ------------------------------------------------------------------ */

/** Every draft edit previews on the page (debounced) and refreshes the header. */
function onDraftChange(featureId) {
  if (featureId) state?.dirtyFeatures.add(featureId);
  schedulePreview();
  updateHeader();
}

const schedulePreview = debounce(applyPreview, 120);
const flushPreview = () => {
  schedulePreview.cancel();
  applyPreview();
};

function applyPreview() {
  if (!state || state.saving) return;
  previewSettings(state.draft, state.dirtyFeatures);
  updateDirty();
}

/** Active tab title + badge, and the unsaved-preview marker. */
function updateHeader() {
  if (!state) return;
  const tab = state.tabs.find((candidate) => candidate.id === state.active);
  const title = tab ? t(tab.titleKey) : '';
  if (state.tabTitle.textContent !== title) state.tabTitle.textContent = title;
  const badge = tab?.badge ? tab.badge(state.draft) || '' : '';
  if (state.tabBadge.textContent !== badge) state.tabBadge.textContent = badge;
  state.tabBadge.hidden = !badge;
  updateDirty();
}

function isDirty() {
  if (!state) return false;
  // Baseline is fixed for the lifetime of the panel: serialize it once instead
  // of on every keystroke and every header refresh.
  state.baselineJson ??= JSON.stringify(state.baseline);
  return JSON.stringify(state.draft) !== state.baselineJson;
}

function updateDirty() {
  if (!state) return;
  const dirty = isDirty();
  state.status.hidden = !dirty;
  state.root.classList.toggle('is-dirty', dirty);
}

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

function setActiveResult(index, scroll = true) {
  const { search } = state;
  const items = [...search.results.querySelectorAll('.xp-hit')];
  search.active = items.length ? Math.max(0, Math.min(items.length - 1, index)) : -1;
  items.forEach((item, i) => {
    const on = i === search.active;
    item.classList.toggle('is-active', on);
    item.setAttribute('aria-selected', on ? 'true' : 'false');
    if (on) {
      search.input.setAttribute('aria-activedescendant', item.id);
      if (scroll) item.scrollIntoView({ block: 'nearest' });
    }
  });
}

function renderResults() {
  if (!state?.search) return;
  const { search } = state;
  const query = search.input.value;
  const tokens = tokenize(query);
  search.clear.hidden = !query;
  if (tokens.length) endPeek();
  state.panel.classList.toggle('is-searching', tokens.length > 0);
  search.results.replaceChildren();
  state.body.scrollTop = 0;
  search.found = [];
  search.active = -1;
  if (!tokens.length) return;

  search.index ??= buildIndex(state.tabs);
  search.found = searchIndex(search.index, query);
  if (!search.found.length) {
    search.results.appendChild(el('p', 'xp-hits__empty', t('panel.searchEmpty')));
    return;
  }
  search.found.forEach((entry, i) => {
    const item = el('button', 'xp-hit');
    item.type = 'button';
    item.id = `xp-hit-${i}`;
    item.setAttribute('role', 'option');
    item.tabIndex = -1;
    const crumb = [entry.tabTitle, entry.sectionTitle].filter((part) => part && part !== entry.label).join(' › ');
    const title = el('span', 'xp-hit__title');
    title.appendChild(highlight(entry.label, tokens));
    item.appendChild(title);
    if (crumb) item.appendChild(el('span', 'xp-hit__crumb', crumb));
    if (entry.hint) {
      const hint = el('span', 'xp-hit__hint');
      hint.appendChild(highlight(entry.hint, tokens));
      item.appendChild(hint);
    }
    item.addEventListener('mousemove', () => {
      if (search.active !== i) setActiveResult(i, false);
    });
    item.addEventListener('click', () => jumpTo(entry));
    search.results.appendChild(item);
  });
  setActiveResult(0, false);
}

/** Typing re-renders the result list; coalesce keystrokes into one pass. */
const scheduleResults = debounce(renderResults, 90);

function clearSearch() {
  if (!state?.search) return;
  scheduleResults.cancel();
  state.search.input.value = '';
  renderResults();
}

/** Open the tab of a result, scroll to the setting and flash it. */
function jumpTo(entry) {
  clearSearch();
  activateTab(entry.tabId);
  if (entry.kind === 'tab') return;
  const panel = state.rendered.get(entry.tabId)?.panel;
  if (!panel) return;
  const visible = (node) => {
    for (let n = node; n && n !== panel; n = n.parentElement) if (n.hidden) return false;
    return true;
  };
  const pick = (id) => panel.querySelector(`[data-xp-find="${id}"]`);
  let node = pick(entry.id);
  // Hidden by a condition (e.g. its parent switch is off): show the section instead.
  if (!node || !visible(node)) node = entry.sectionId ? pick(entry.sectionId) : null;
  if (!node || !visible(node)) return;
  node.scrollIntoView({ block: 'center', behavior: 'smooth' });
  node.classList.remove('is-found');
  void node.offsetWidth;
  node.classList.add('is-found');
  node.addEventListener('animationend', () => node.classList.remove('is-found'), { once: true });
}

function buildSearch() {
  const row = el('div', 'xp-settings__search');
  const box = el('div', 'xp-search');
  const glyph = el('span', 'xp-search__icon');
  glyph.innerHTML = icon('search');
  const input = el('input', 'xp-search__input');
  input.type = 'text';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.placeholder = `${t('panel.search')}  ( / )`;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-label', t('panel.search'));
  input.setAttribute('aria-expanded', 'true');
  input.setAttribute('aria-controls', 'xp-settings-results');
  const clear = el('button', 'xp-search__clear');
  clear.type = 'button';
  clear.hidden = true;
  clear.innerHTML = icon('close');
  clear.setAttribute('aria-label', t('panel.searchClear'));
  clear.title = t('panel.searchClear');
  box.append(glyph, input, clear);
  row.appendChild(box);

  const results = el('div', 'xp-hits');
  results.id = 'xp-settings-results';
  results.setAttribute('role', 'listbox');
  results.setAttribute('aria-label', t('panel.search'));

  input.addEventListener('input', scheduleResults);
  clear.addEventListener('click', () => {
    clearSearch();
    input.focus();
  });
  input.addEventListener('keydown', (event) => {
    const search = state?.search;
    if (!search) return;
    if (event.key === 'ArrowDown') setActiveResult(search.active + 1);
    else if (event.key === 'ArrowUp') setActiveResult(search.active - 1);
    else if (event.key === 'Enter') {
      // The list is debounced; Enter right after typing must use fresh results.
      renderResults();
      if (search.found[search.active]) jumpTo(search.found[search.active]);
    } else return;
    event.preventDefault();
  });

  return { row, results, search: { input, clear, results, index: null, found: [], active: -1 } };
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */

export const isSettingsOpen = () => Boolean(state);

export function closeSettings() {
  finish({ restore: true });
}

function finish({ restore }) {
  if (!state) return;
  schedulePreview.cancel();
  scheduleResults.cancel();
  const snapshot = state;
  state = null;

  document.removeEventListener('keydown', onKeyDown, true);
  window.removeEventListener('resize', onViewportResize);
  if (viewportFrame) {
    cancelAnimationFrame(viewportFrame);
    viewportFrame = 0;
  }
  endPeek();
  // Cancel/close must undo the draft preview but keep what the user changed on
  // the page meanwhile (a quick action writes through `updateFeatureSettings`).
  // Restoring the open-time snapshot would silently revert those writes.
  if (restore) previewSettings(persistedSettings());

  snapshot.root.classList.remove('is-open');
  snapshot.root.classList.add('is-closing');
  document.documentElement.classList.remove('xp-settings-open');
  // Let the page padding animate back while the rail slides out.
  setVar('--xp-settings-dock', '0px');

  const root = snapshot.root;
  const timer = setTimeout(() => {
    root.remove();
    if (!state) {
      clearVars();
      document.documentElement.classList.remove('xp-settings-docked', 'xp-settings-resizing');
    }
    if (closing?.root === root) closing = null;
  }, CLOSE_MS);
  closing = { root, timer };
}

function cancelClosing() {
  if (!closing) return;
  clearTimeout(closing.timer);
  closing.root.remove();
  closing = null;
}

function onKeyDown(event) {
  if (!state) return;
  // A confirm dialog / popup handles its own keys first.
  if (document.querySelector('.xp-confirm-overlay, .xp-popup')) return;
  const search = state.search?.input;

  // "/" or Ctrl/Cmd+K jumps to the search box (not while typing elsewhere).
  const typing = event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"]');
  const shortcut = (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey)
    || ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k');
  if (shortcut && search) {
    event.preventDefault();
    event.stopPropagation();
    search.focus();
    search.select();
    return;
  }

  if (event.key !== 'Escape') return;
  // Let X close its own dialog / menu first; the dock is not modal. X keeps
  // closed dialogs in the DOM, so only count the ones that are on screen.
  if (dom.getOverlayRoots(document).some((node) => !state.root.contains(node) && isVisible(node))) {
    return;
  }
  event.stopPropagation();
  // First Escape clears the search, the next one closes the panel.
  if (search?.value) {
    clearSearch();
    return;
  }
  closeSettings();
}

/**
 * Save the draft without clobbering sections the user did not edit. Quick
 * actions in the page write straight to the persisted settings while the panel
 * is open; saving the open-time copy would revert them. Only sections whose
 * value differs from the open-time baseline come from the draft.
 */
function mergeDraft(state) {
  const persisted = persistedSettings();
  const result = {};
  for (const id of Object.keys(state.draft)) {
    const edited = JSON.stringify(state.draft[id]) !== JSON.stringify(state.baseline[id]);
    result[id] = edited ? state.draft[id] : persisted[id] ?? state.draft[id];
  }
  return result;
}

function save() {
  if (!state) return;
  flushPreview();
  state.saving = true;
  saveSettings(mergeDraft(state));
  showToast(t('panel.saved'), { type: 'success' });
  finish({ restore: false });
}

async function reset() {
  const confirmed = await confirmDialog({
    title: t('panel.resetTitle'),
    message: t('panel.resetText'),
    confirmLabel: t('panel.reset'),
    danger: true,
  });
  if (!confirmed || !state) return;
  state.draft = getDefaults();
  // Every section changed: the preview must normalize all of them.
  state.dirtyFeatures = new Set(Object.keys(state.draft));
  rerenderAll();
  flushPreview();
}

/**
 * Replace the draft with the persisted settings (used after an import, which
 * is applied immediately and must not be overwritten by a stale draft).
 */
export function reloadDraft() {
  if (!state) return;
  schedulePreview.cancel();
  state.baseline = snapshotSettings();
  state.baselineJson = null;
  state.draft = clone(state.baseline);
  state.dirtyFeatures.clear();
  rerenderAll();
}

/* ------------------------------------------------------------------ */
/* Rail resize                                                         */
/* ------------------------------------------------------------------ */

function bindResizer(resizer) {
  let drag = null;

  const widthAt = (clientX, viewport = layoutWidth()) => clampDockWidth(viewport - clientX, viewport);

  resizer.addEventListener('pointerdown', (event) => {
    if (!state || event.button !== 0) return;
    event.preventDefault();
    // The viewport cannot change during a drag: read it once instead of on
    // every pointer event (clientWidth forces a layout).
    drag = { id: event.pointerId, frame: 0, pending: 0, viewport: layoutWidth() };
    resizer.setPointerCapture(event.pointerId);
    resizer.classList.add('is-active');
    document.documentElement.classList.add('xp-settings-resizing');
  });

  resizer.addEventListener('pointermove', (event) => {
    if (!drag || !state) return;
    drag.pending = widthAt(event.clientX, drag.viewport);
    if (drag.frame) return;
    drag.frame = requestAnimationFrame(() => {
      if (!drag || !state) return;
      drag.frame = 0;
      state.width = drag.pending;
      syncGeometry();
      // The page shift may need a different mode while dragging.
      syncDockMode(drag.viewport);
    });
  });

  const end = () => {
    if (!drag) return;
    if (drag.frame) cancelAnimationFrame(drag.frame);
    drag = null;
    resizer.classList.remove('is-active');
    document.documentElement.classList.remove('xp-settings-resizing');
    if (state) applyWidth(state.width, { persist: true });
  };
  resizer.addEventListener('pointerup', end);
  resizer.addEventListener('pointercancel', end);
  resizer.addEventListener('lostpointercapture', end);

  resizer.addEventListener('keydown', (event) => {
    if (!state) return;
    const step = event.shiftKey ? 48 : 16;
    let width = state.width;
    if (event.key === 'ArrowLeft') width += step;
    else if (event.key === 'ArrowRight') width -= step;
    else if (event.key === 'Home') width = DOCK_MIN;
    else if (event.key === 'End') width = DOCK_MAX;
    else return;
    event.preventDefault();
    applyWidth(width, { persist: true });
  });
}

/* ------------------------------------------------------------------ */
/* Open                                                                */
/* ------------------------------------------------------------------ */

function buildPanel(tabs, active) {
  const root = el('div', 'xp-settings-dock');
  root.id = ROOT_ID;

  // A div with an ARIA role, not an <aside>: X's own sidebar CSS and clean-up
  // rules target `aside`, and the dock must never be mistaken for the sidebar.
  const panel = el('div', 'xp-settings');
  panel.setAttribute('role', 'complementary');
  panel.setAttribute('aria-labelledby', 'xp-settings-title');
  panel.tabIndex = -1;

  const header = el('header', 'xp-settings__header');
  const close = el('button', 'xp-settings__x');
  close.type = 'button';
  close.dataset.xpClose = '';
  close.setAttribute('aria-label', t('panel.close'));
  close.title = t('panel.close');
  close.innerHTML = icon('close');
  const heading = el('div', 'xp-settings__heading');
  const title = el('h2', '', SCRIPT_NAME);
  title.id = 'xp-settings-title';
  heading.append(title, el('p', 'xp-settings__ver', `v${SCRIPT_VERSION}`));
  // The search sits in the header, between the title and the close button, so
  // it is reachable from every tab without scrolling the content.
  const searchUi = buildSearch();
  header.append(heading, searchUi.row, close);

  const main = el('div', 'xp-settings__main');

  const strip = el('div', 'xp-settings__tabs');
  strip.setAttribute('role', 'navigation');
  strip.setAttribute('aria-label', SCRIPT_NAME);
  // The pill glides between tabs; it starts without a transition so opening the
  // panel does not fly it in from the top of the rail.
  const ink = el('div', 'xp-settings__tab-ink');
  ink.setAttribute('aria-hidden', 'true');
  ink.style.transition = 'none';
  strip.appendChild(ink);
  for (const tab of tabs) strip.appendChild(tabButton(tab, tab.id === active));

  const content = el('div', 'xp-settings__content');
  const contentHead = el('div', 'xp-settings__content-head');
  const tabTitle = el('h3', 'xp-settings__tab-title');
  tabTitle.id = 'xp-settings-tab-title';
  const tabBadge = el('span', 'xp-settings__tab-badge');
  tabBadge.hidden = true;
  contentHead.append(tabTitle, tabBadge);

  const body = el('div', 'xp-settings__body');
  body.appendChild(searchUi.results);

  const actions = el('div', 'xp-settings__actions');
  const status = el('div', 'xp-settings__status');
  status.hidden = true;
  status.title = t('panel.previewHint');
  status.append(
    el('span', 'xp-settings__status-dot'),
    el('span', 'xp-settings__status-text', t('panel.preview')),
  );

  const resetButton = el('button', 'xp-btn-ui xp-btn-ui--ghost xp-btn-ui--danger', t('panel.reset'));
  const cancelButton = el('button', 'xp-btn-ui xp-btn-ui--ghost', t('panel.cancel'));
  const saveButton = el('button', 'xp-btn-ui xp-btn-ui--primary', t('panel.save'));
  for (const button of [resetButton, cancelButton, saveButton]) button.type = 'button';
  resetButton.addEventListener('click', reset);
  cancelButton.addEventListener('click', closeSettings);
  saveButton.addEventListener('click', save);

  const buttons = el('div', 'xp-settings__actions-row');
  buttons.append(resetButton, el('span', 'xp-settings__spacer'), cancelButton, saveButton);
  actions.append(status, buttons);

  content.append(contentHead, body, actions);
  main.append(strip, content);
  panel.append(header, main);

  const resizer = el('div', 'xp-settings-dock__resizer');
  resizer.tabIndex = 0;
  resizer.setAttribute('role', 'separator');
  resizer.setAttribute('aria-orientation', 'vertical');
  resizer.setAttribute('aria-label', t('panel.resize'));
  resizer.title = t('panel.resize');
  resizer.setAttribute('aria-valuemin', String(DOCK_MIN));
  resizer.setAttribute('aria-valuemax', String(DOCK_MAX));
  bindResizer(resizer);

  root.append(panel, resizer);

  root.addEventListener('click', (event) => {
    if (event.target.closest?.('[data-xp-close]')) closeSettings();
  });

  strip.addEventListener('click', (event) => {
    const button = event.target.closest?.('[data-xp-tab]');
    if (button) activateTab(button.dataset.xpTab);
  });
  strip.addEventListener('keydown', (event) => {
    const buttons = [...strip.querySelectorAll('[data-xp-tab]')];
    const current = event.target.closest?.('[data-xp-tab]');
    if (!current) return;
    const index = buttons.indexOf(current);
    let next = index;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % buttons.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = (index - 1 + buttons.length) % buttons.length;
    } else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = buttons.length - 1;
    else return;
    event.preventDefault();
    activateTab(buttons[next].dataset.xpTab);
    buttons[next].focus();
  });

  return { root, panel, strip, ink, body, tabTitle, tabBadge, status, resizer, search: searchUi.search };
}

function onViewportResize() {
  if (viewportFrame) return;
  viewportFrame = requestAnimationFrame(() => {
    viewportFrame = 0;
    if (!state) return;
    applyWidth(state.wanted);
  });
}

/** Open the settings panel (optionally on a given tab id). */
export function openSettings(tabId) {
  const wanted = typeof tabId === 'string' ? tabId : null;
  if (state) {
    if (wanted && state.tabs.some((tab) => tab.id === wanted)) activateTab(wanted);
    return;
  }
  cancelClosing();

  const tabs = collectTabs();
  if (!tabs.length) return;
  const active = tabs.some((tab) => tab.id === wanted) ? wanted : tabs[0].id;
  const ui = buildPanel(tabs, active);
  const baseline = snapshotSettings();
  const remembered = clampDockWidth(getValue(SETTINGS_DOCK_KEY, DOCK_DEFAULT), layoutWidth());
  state = {
    ...ui,
    draft: clone(baseline),
    baseline,
    tabs,
    active,
    rendered: new Map(),
    wanted: getValue(SETTINGS_DOCK_KEY, DOCK_DEFAULT),
    width: remembered,
    compact: false,
    full: false,
    saving: false,
    dirtyFeatures: new Set(),
  };

  syncGeometry();
  document.documentElement.classList.add('xp-settings-open');
  document.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('resize', onViewportResize);
  (document.body || document.documentElement).appendChild(state.root);
  syncDockMode();
  // Paint the page unshifted first, then let the padding transition run.
  setVar('--xp-settings-dock', '0px');
  activateTab(active);
  updateHeader();
  requestAnimationFrame(() => {
    if (!state) return;
    state.root.classList.add('is-open');
    // Start the page shift on the same frame the rail slides in (none when the
    // panel spans the window).
    setVar('--xp-settings-dock', `${state.full ? 0 : state.width + DOCK_GAP}px`);
    // The pill is in place; from now on it animates between tabs.
    state.ink.style.transition = '';
  });
  state.panel.focus({ preventScroll: true });
}
