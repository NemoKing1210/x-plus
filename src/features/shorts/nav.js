import { dom } from '../../core/compat/index.js';
import { getFeatureSettings } from '../../core/settings.js';
import { t } from '../../i18n/index.js';
import { icon } from '../../ui/icons.js';
import { el } from '../../utils/dom.js';
import { keyHint } from '../../utils/keys.js';
import { ringOffset, ringVisible } from './ring.js';
import { STEP_KEY } from './keys.js';

/**
 * Controls of Shorts mode: previous / next buttons and an auto-scroll
 * play / pause button, in a column at the right edge of the post column,
 * vertically centred — where the current post always is. They sit in the gap
 * between the feed and the right column when it is wide enough, and over the
 * edge of the feed otherwise. The "next" button carries the auto-scroll ring.
 *
 * @typedef {object} NavActions
 * @property {(direction: -1 | 1) => void} step   previous / next post
 * @property {() => void} toggleAuto               start / pause / resume auto-scroll
 */

/** Length of the press animation (styles/shorts.css), plus a little. */
const PRESS_MS = 380;
/** Width of the toolbar pill: 40px button + 4px padding + 1px border on each side. */
const SIZE = 50;
const GAP = 16;
const MARGIN = 8;

const RING_SVG = `<svg class="xp-shorts-ring" viewBox="0 0 46 46" aria-hidden="true" focusable="false">
  <circle class="xp-shorts-ring__track" cx="23" cy="23" r="21"/>
  <circle class="xp-shorts-ring__arc" cx="23" cy="23" r="21"/>
</svg>`;

let box = null;
let prev = null;
let next = null;
let auto = null;
let arc = null;
let ringSvg = null;
/** @type {NavActions | null} */
let actions = null;
/** Pointer on the controls (tracked by events: asking `:hover` every frame forces style work). */
let hovered = false;
const pressTimers = new WeakMap();
const pressFrames = new WeakMap();
/** Last written position / auto button text, to skip identical DOM writes. */
let placedLeft = null;
let autoTitle = '';

function makeButton(name, direction) {
  const button = el('button', 'xp-shorts-nav__btn');
  button.type = 'button';
  button.style.setProperty('--xp-nudge', `${direction * 4}px`);
  button.innerHTML = icon(name);
  // Keep the focus where it was: the arrow keys must keep working after a click.
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    actions?.step(direction);
  });
  return button;
}

function makeAutoButton() {
  const button = el('button', 'xp-shorts-nav__btn xp-shorts-nav__btn--auto');
  button.type = 'button';
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    actions?.toggleAuto();
  });
  return button;
}

function ensure(handlers) {
  actions = handlers;
  if (box) return;
  box = el('div', 'xp-shorts-nav');
  box.setAttribute('role', 'group');
  box.addEventListener('pointerenter', () => (hovered = true));
  box.addEventListener('pointerleave', () => (hovered = false));
  prev = makeButton('chevronUp', -1);
  next = makeButton('chevronDown', 1);
  next.classList.add('xp-shorts-nav__btn--next');
  next.insertAdjacentHTML('beforeend', RING_SVG);
  ringSvg = next.querySelector('.xp-shorts-ring');
  arc = next.querySelector('.xp-shorts-ring__arc');
  auto = makeAutoButton();
  box.append(prev, next, auto);
  (document.body || document.documentElement).appendChild(box);
}

/** Geometry is re-read at most this often; the columns move on resize or load, not on every frame. */
const PLACE_EVERY_MS = 500;
let lastPlaceAt = 0;
let lastViewport = 0;

function place(force = false) {
  const now = performance.now();
  if (!force && now - lastPlaceAt < PLACE_EVERY_MS && window.innerWidth === lastViewport) return;
  lastPlaceAt = now;
  lastViewport = window.innerWidth;
  const column = dom.getPrimaryColumn(document)?.getBoundingClientRect();
  if (!column?.width) return;
  const side = dom.getSidebarColumn(document)?.getBoundingClientRect();
  const edge = side?.width ? side.left : window.innerWidth;
  const free = edge - column.right;
  const left = free >= SIZE + GAP ? column.right + (free - SIZE) / 2 : column.right - SIZE - MARGIN;
  const clamped = Math.min(Math.max(left, MARGIN), window.innerWidth - SIZE - MARGIN);
  const next = `${Math.round(clamped)}px`;
  if (placedLeft !== next) {
    box.style.left = next;
    placedLeft = next;
  }
}

/** @param {'off' | 'running' | 'paused'} mode */
function syncAutoButton(mode) {
  if (auto.dataset.mode !== mode) {
    auto.dataset.mode = mode;
    auto.innerHTML = icon(mode === 'running' ? 'pause' : 'play');
    auto.classList.toggle('is-on', mode === 'running');
    auto.classList.toggle('is-paused', mode === 'paused');
  }
  const cfg = getFeatureSettings('shorts');
  const label = t(mode === 'running' ? 'shorts.autoPause' : mode === 'paused' ? 'shorts.autoResume' : 'shorts.autoPlay');
  const title = mode !== 'off' ? keyHint(label, cfg.autoKey) : label;
  if (autoTitle !== title) {
    auto.title = title;
    auto.setAttribute('aria-label', label);
    autoTitle = title;
  }
  const pressed = String(mode === 'running');
  if (auto.getAttribute('aria-pressed') !== pressed) auto.setAttribute('aria-pressed', pressed);
}

/**
 * @param {{ visible: boolean, canPrev: boolean, canNext: boolean, auto: 'off' | 'running' | 'paused' }} state
 * @param {NavActions} handlers
 */
export function syncNav(state, handlers) {
  if (!state.visible && !box) return;
  ensure(handlers);
  const wasHidden = box.hidden;
  box.hidden = !state.visible;
  if (!state.visible) {
    hovered = false;
    return;
  }

  place(wasHidden);
  prev.disabled = !state.canPrev;
  next.disabled = !state.canNext;
  const cfg = getFeatureSettings('shorts');
  for (const [button, key, code] of [
    [prev, 'shorts.prev', STEP_KEY.prev],
    [next, 'shorts.next', STEP_KEY.next],
  ]) {
    const label = t(key);
    const title = cfg.keys ? keyHint(label, code) : label;
    if (button.title === title) continue;
    button.title = title;
    button.setAttribute('aria-label', label);
  }
  syncAutoButton(state.auto);
}

/** Whether the controls are on screen (auto-scroll then shows its ring on them). */
export function navVisible() {
  return Boolean(box) && !box.hidden;
}

/** Whether the pointer rests on the controls. */
export function navHovered() {
  return hovered;
}

/**
 * Auto-scroll ring around the "next" button; `null` hides it. A paused
 * countdown hides it too — see `ringVisible`.
 * @param {{ progress: number, paused: boolean } | null} state
 */
export function setRing(state) {
  if (!ringSvg) return;
  const on = ringVisible(state);
  ringSvg.classList.toggle('is-on', on);
  if (!on) return;
  arc.style.strokeDashoffset = String(ringOffset(state.progress));
}

/**
 * Play the press animation on a button: -1 previous, 1 next, 0 auto-scroll
 * (a key or the wheel did what the button does).
 */
export function pulseNav(direction) {
  const button = direction === 0 ? auto : direction < 0 ? prev : next;
  if (!button || box.hidden || button.disabled) return;
  clearTimeout(pressTimers.get(button));
  cancelAnimationFrame(pressFrames.get(button));
  // Restart the animation on the next frame instead of forcing a reflow here:
  // `void button.offsetWidth` lays out the whole feed inside the input handler,
  // exactly when the step is meant to start. A frame later is not visible.
  button.classList.remove('is-pressed');
  pressFrames.set(
    button,
    requestAnimationFrame(() => {
      pressFrames.delete(button);
      button.classList.add('is-pressed');
      pressTimers.set(
        button,
        setTimeout(() => button.classList.remove('is-pressed'), PRESS_MS),
      );
    }),
  );
}

export function hideNav() {
  hovered = false;
  if (box) box.hidden = true;
}
