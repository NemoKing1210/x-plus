import { Codes, logError } from '../../core/debug.js';
import { icon } from '../../ui/icons.js';
import { keepPageScroll, lockPageScroll, unlockPageScroll } from '../../ui/scroll-lock.js';
import { showToast } from '../../ui/toast.js';
import { el } from '../../utils/dom.js';
import { saveBlob } from '../../utils/download.js';
import { formatBytes, sanitizeFileName } from '../../utils/format.js';
import { cfg, tm } from './config.js';
import { mediaHostAt, postContext } from './context.js';
import { canCopyImages, copyImage } from './copy.js';
import { downloadFile } from './download.js';
import { buildFileName } from './filename.js';
import { linkOf } from './links.js';
import { pauseVideos } from './pause-videos.js';
import { isBlurred, photoAt, photosOf } from './photos.js';
import { postNeighbours, scrollToPost } from './post-nav.js';
import { getMediaHosts } from './tweet.js';

/**
 * Photo gallery. A click on a post photo opens our own full-screen viewer
 * instead of X's `…/photo/N` page, so nothing is fetched except the images:
 * no replies, no timeline, no route change.
 *
 *  - all photos of the post (or of the quoted post) in one carousel, with
 *    thumbnails (the strip scrolls with the wheel), ← / → keys, buttons and
 *    swipe; ↑ / ↓ step to the previous / next post on the page that has
 *    photos, so the viewer stays open;
 *  - wheel / pinch zoom towards the cursor, drag to pan, double click toggles
 *    zoom, `+` `-` `0` keys; the original rendition loads while zoomed;
 *  - download (honours the file name template) and open-original buttons;
 *  - videos behind the overlay are paused (and played again on close);
 *  - Esc, a click on the backdrop or a swipe down closes it.
 *
 * Ctrl / Cmd / Shift / Alt clicks and non-primary buttons are left to the
 * browser and X (open in a new tab, native viewer).
 */

/** Below 1 the photo is smaller than the fitted size. */
const MIN_SCALE = 0.1;
const MAX_SCALE = 8;
const DOUBLE_CLICK_SCALE = 2.5;
const KEY_STEP = 1.4;
const DRAG_THRESHOLD = 5;
const SWIPE_DISTANCE = 60;
const SWIPE_CLOSE_DISTANCE = 110;
const PAN_MARGIN = 60;

/** Rendition shown in the gallery, and the one loaded after zooming. */
const VIEW_SIZE = 'large';
const FULL_SIZE = 'orig';

let installed = false;
/** @type {{ destroy: () => void, external?: boolean } | null} */
let view = null;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** Follow the page's reduced-motion preference for the post scroll. */
const reducedMotion = () =>
  Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

/* ------------------------------------------------------------------ */
/* Slides                                                              */
/* ------------------------------------------------------------------ */

/** Same photo, another rendition (`name=small|large|orig`). */
function sized(src, name) {
  try {
    const url = new URL(src, location.href);
    url.searchParams.set('name', name);
    if (!url.searchParams.has('format')) {
      const ext = /\.(jpe?g|png|webp|gif)$/i.exec(url.pathname)?.[1];
      if (ext) url.searchParams.set('format', ext.toLowerCase() === 'jpeg' ? 'jpg' : ext.toLowerCase());
    }
    return url.href;
  } catch {
    return src;
  }
}

function extensionOf(src) {
  try {
    const url = new URL(src, location.href);
    const format = url.searchParams.get('format') || /\.(jpe?g|png|webp|gif)$/i.exec(url.pathname)?.[1] || 'jpg';
    const lower = format.toLowerCase();
    return lower === 'jpeg' ? 'jpg' : lower;
  } catch {
    return 'jpg';
  }
}

/** One slide of the carousel from a feed photo. */
function slideOf(img) {
  const thumb = img.currentSrc || img.src;
  return {
    thumb: sized(thumb, 'small'),
    view: sized(thumb, VIEW_SIZE),
    full: sized(thumb, FULL_SIZE),
    alt: img.alt || '',
    /** Outbound link the photo is wrapped in, when the post has one. */
    link: linkOf(img),
  };
}

/**
 * Photos of the post a click landed in, in display order. One media host can
 * hold several photos (a modern photo grid), so every image counts.
 * @returns {{ slides: object[], index: number, post: object, article: Element } | null}
 */
function collect(host, article, target) {
  const hosts = getMediaHosts(article).filter((h) => h.kind === 'photo');
  const clicked = hosts.find((h) => h.el === host);
  if (!clicked) return null;
  const clickedPhoto = photoAt(host, target);
  if (!clickedPhoto) return null;

  const slides = [];
  let index = -1;
  for (const candidate of hosts) {
    if (candidate.owner !== clicked.owner) continue;
    for (const img of photosOf(candidate.el)) {
      if (isBlurred(img, candidate.el)) {
        if (img === clickedPhoto) return null;
        continue;
      }
      if (img === clickedPhoto) index = slides.length;
      slides.push(slideOf(img));
    }
  }
  if (index < 0) return null;
  return { slides, index, post: postContext(article, host, clicked.owner), article };
}

/* ------------------------------------------------------------------ */
/* View                                                                */
/* ------------------------------------------------------------------ */

function iconButton(className, iconName, label, onActivate) {
  const node = el('button', className);
  node.type = 'button';
  node.innerHTML = icon(iconName);
  node.title = label;
  node.setAttribute('aria-label', label);
  node.addEventListener('click', (event) => {
    event.stopPropagation();
    onActivate();
  });
  return node;
}

function createView({ slides, index, post, article = null, label = '', onClose = null }) {
  const state = {
    article,
    slides,
    index,
    post,
    scale: 1,
    x: 0,
    y: 0,
    /** Active pointers: id → {x, y}. */
    pointers: new Map(),
    pinchDistance: 0,
    start: { x: 0, y: 0 },
    /** Whether the current gesture started on the photo itself. */
    downOnPhoto: false,
    moved: false,
    /** Whether post navigation moved the page, so closing keeps that offset. */
    scrolled: false,
    busy: false,
    opener: document.activeElement,
    /** Bumped on every slide change so late image loads are ignored. */
    token: 0,
  };

  // Pause the timeline's videos for the lifetime of the gallery.
  const resumeVideos = pauseVideos();

  const root = el('div', 'xp-gallery');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', label || tm('gallery'));
  root.tabIndex = -1;

  const stage = el('div', 'xp-gallery__stage');
  const img = el('img', 'xp-gallery__img');
  img.draggable = false;
  img.decoding = 'async';
  const spinner = el('span', 'xp-gallery__spinner');
  spinner.setAttribute('aria-hidden', 'true');
  stage.append(img, spinner);

  const counter = el('span', 'xp-gallery__counter');
  const close = iconButton('xp-gallery__btn', 'close', tm('galleryClose'), () => closeGallery());
  const open = el('a', 'xp-gallery__btn');
  open.innerHTML = icon('external');
  open.target = '_blank';
  open.rel = 'noopener noreferrer';
  open.title = tm('galleryOpenOriginal');
  open.setAttribute('aria-label', tm('galleryOpenOriginal'));
  open.addEventListener('click', (event) => event.stopPropagation());
  const save = iconButton('xp-gallery__btn', 'download', tm('galleryDownload'), () => saveCurrent());
  save.insertAdjacentHTML('beforeend', '<span class="xp-gallery__btnspin" aria-hidden="true"></span>');
  const copy = iconButton('xp-gallery__btn', 'copy', tm('galleryCopy'), () => copyCurrent());
  copy.insertAdjacentHTML('beforeend', '<span class="xp-gallery__btnspin" aria-hidden="true"></span>');
  copy.hidden = !canCopyImages();

  // The photo is wrapped in an outbound link (a promoted or product post): the
  // click opened the gallery instead of following it, so the gallery carries
  // the destination in an accent button at the top.
  const linkButton = el('a', 'xp-gallery__link');
  linkButton.target = '_blank';
  linkButton.rel = 'noopener noreferrer';
  linkButton.hidden = true;
  const linkHost = el('span', 'xp-gallery__linkhost');
  linkButton.insertAdjacentHTML('afterbegin', icon('external'));
  linkButton.append(linkHost);
  linkButton.addEventListener('click', (event) => event.stopPropagation());

  const bar = el('div', 'xp-gallery__bar');
  const actions = el('div', 'xp-gallery__actions');
  actions.append(open, save, copy);
  bar.append(close, counter, linkButton, actions);

  const prev = iconButton('xp-gallery__nav xp-gallery__nav--prev', 'chevronLeft', tm('galleryPrev'), () => go(-1));
  const next = iconButton('xp-gallery__nav xp-gallery__nav--next', 'chevronRight', tm('galleryNext'), () => go(1));
  const postPrev = iconButton('xp-gallery__pbtn', 'chevronUp', tm('galleryPostPrev'), () => goPost(-1));
  const postNext = iconButton('xp-gallery__pbtn', 'chevronDown', tm('galleryPostNext'), () => goPost(1));

  const zoomOut = el('button', 'xp-gallery__zbtn', '−');
  const zoomIn = el('button', 'xp-gallery__zbtn', '+');
  const level = el('button', 'xp-gallery__zbtn xp-gallery__level', '100%');
  for (const [node, label, handler] of [
    [zoomOut, tm('zoomOut'), () => stepZoom(1 / KEY_STEP)],
    [zoomIn, tm('zoomIn'), () => stepZoom(KEY_STEP)],
    [level, tm('galleryActualSize'), () => toggleActualSize()],
  ]) {
    node.type = 'button';
    node.title = label;
    node.setAttribute('aria-label', label);
    node.addEventListener('click', (event) => {
      event.stopPropagation();
      handler();
    });
  }
  const zoom = el('div', 'xp-gallery__zoom');
  zoom.setAttribute('role', 'group');
  zoom.append(zoomOut, level, zoomIn);

  const strip = el('div', 'xp-gallery__strip');
  const thumbs = [];

  /** (Re)build the thumbnail strip for the current post. */
  function buildStrip() {
    strip.replaceChildren();
    thumbs.length = 0;
    state.slides.forEach((slide, i) => {
      const thumb = el('button', 'xp-gallery__thumb');
      thumb.type = 'button';
      thumb.setAttribute('aria-label', tm('galleryPhoto', { n: i + 1 }));
      const picture = el('img');
      picture.src = slide.thumb;
      picture.alt = '';
      picture.draggable = false;
      thumb.append(picture);
      thumb.addEventListener('click', (event) => {
        event.stopPropagation();
        show(i);
      });
      strip.append(thumb);
      thumbs.push(thumb);
    });
    const many = state.slides.length > 1;
    strip.hidden = !many;
    prev.hidden = !many;
    next.hidden = !many;
    root.classList.toggle('has-strip', many);
  }
  buildStrip();

  const bottom = el('div', 'xp-gallery__bottom');
  const postnav = el('div', 'xp-gallery__postnav');
  postnav.setAttribute('role', 'group');
  postnav.setAttribute('aria-label', tm('galleryPostNav'));
  postnav.append(postPrev, postNext);
  const controls = el('div', 'xp-gallery__controls');
  controls.append(postnav, zoom);
  bottom.append(controls, strip);
  root.append(stage, bar, prev, next, bottom);

  /* ---- geometry ---- */

  function stageBox() {
    return stage.getBoundingClientRect();
  }

  /** Size of the photo as drawn at scale 1 (the <img> box is larger: object-fit: contain). */
  let fitCache = null;
  function fitSize() {
    const natW = img.naturalWidth;
    const natH = img.naturalHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (
      fitCache &&
      fitCache.img === img &&
      fitCache.natW === natW &&
      fitCache.natH === natH &&
      fitCache.vw === vw &&
      fitCache.vh === vh
    ) {
      return fitCache.size;
    }
    const boxW = img.offsetWidth;
    const boxH = img.offsetHeight;
    if (!natW || !natH) return { width: boxW, height: boxH };
    const ratio = Math.min(boxW / natW, boxH / natH);
    const size = { width: natW * ratio, height: natH * ratio };
    // Do not remember a zero box (the image was not laid out yet).
    if (boxW && boxH) fitCache = { img, natW, natH, vw, vh, size };
    return size;
  }

  /** Keep the photo from leaving the stage; a photo smaller than the stage stays centred. */
  function clampPan() {
    const box = stageBox();
    const fit = fitSize();
    const margin = state.scale > 1 ? PAN_MARGIN : 0;
    const limitX = Math.max(0, (fit.width * state.scale - box.width) / 2 + margin);
    const limitY = Math.max(0, (fit.height * state.scale - box.height) / 2 + margin);
    state.x = clamp(state.x, -limitX, limitX);
    state.y = clamp(state.y, -limitY, limitY);
  }

  function render(animate = false) {
    if (Math.abs(state.scale - 1) < 0.02) {
      state.scale = 1;
      if (!state.pointers.size) {
        state.x = 0;
        state.y = 0;
      }
    }
    img.style.transition = animate ? 'transform 0.18s ease' : 'none';
    img.style.transform = `translate(${state.x}px, ${state.y}px) scale(${state.scale})`;
    root.classList.toggle('is-zoomed', state.scale > 1);
    const natural = img.naturalWidth || 0;
    level.textContent = natural ? `${Math.round(state.scale * (fitSize().width / natural) * 100)}%` : '';
  }

  /** Zoom to `target`, keeping the screen point (px, py) fixed. */
  function zoomAt(px, py, target, animate = false) {
    const next = clamp(target, MIN_SCALE, MAX_SCALE);
    // Centre of the <img> box without the current pan (it is not the stage centre: the bars take room).
    const rect = img.getBoundingClientRect();
    const dx = px - (rect.left + rect.width / 2 - state.x);
    const dy = py - (rect.top + rect.height / 2 - state.y);
    const ratio = next / state.scale;
    state.x = dx - (dx - state.x) * ratio;
    state.y = dy - (dy - state.y) * ratio;
    state.scale = next;
    clampPan();
    render(animate);
    if (next > 1) loadFull();
  }

  function zoomCentre(target, animate = true) {
    const rect = img.getBoundingClientRect();
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, target, animate);
  }

  function stepZoom(factor) {
    zoomCentre(state.scale * factor);
  }

  function resetZoom(animate = true) {
    state.scale = 1;
    state.x = 0;
    state.y = 0;
    render(animate);
  }

  /** Fit ↔ real pixels. */
  function toggleActualSize() {
    const natural = img.naturalWidth || 0;
    const fitWidth = fitSize().width;
    const actual = natural && fitWidth ? natural / fitWidth : 1;
    if (state.scale !== 1 || actual <= 1.05) resetZoom();
    else zoomCentre(actual);
  }

  /* ---- slide loading ---- */

  function setImage(src) {
    if (img.src !== src) img.src = src;
  }

  /** Swap in the original rendition once the user zooms. */
  function loadFull() {
    const slide = state.slides[state.index];
    if (!slide || slide.fullLoaded || slide.fullLoading) return;
    slide.fullLoading = true;
    const token = state.token;
    const probe = new Image();
    probe.onload = () => {
      slide.fullLoading = false;
      slide.fullLoaded = true;
      if (state.token === token) {
        setImage(slide.full);
        render();
      }
    };
    probe.onerror = () => {
      slide.fullLoading = false;
    };
    probe.src = slide.full;
  }

  function preload(i) {
    const slide = state.slides[i];
    if (!slide || slide.preloaded) return;
    slide.preloaded = true;
    new Image().src = slide.view;
  }

  function show(i, animate = true) {
    const target = clamp(i, 0, state.slides.length - 1);
    if (animate && target === state.index) return;
    state.index = target;
    state.token += 1;
    const token = state.token;
    const slide = state.slides[target];

    resetZoom(false);
    root.classList.add('is-loading');
    root.classList.remove('is-error');
    img.alt = slide.alt;
    // The feed thumbnail is already cached: show it right away, then the sharper one.
    setImage(slide.fullLoaded ? slide.full : slide.thumb);
    if (animate) {
      img.classList.remove('is-swap');
      void img.offsetWidth;
      img.classList.add('is-swap');
    }

    if (slide.fullLoaded) {
      root.classList.remove('is-loading');
    } else {
      const probe = new Image();
      probe.onload = () => {
        if (state.token !== token) return;
        setImage(slide.view);
        root.classList.remove('is-loading');
        render();
      };
      probe.onerror = () => {
        if (state.token !== token) return;
        root.classList.remove('is-loading');
        root.classList.add('is-error');
      };
      probe.src = slide.view;
    }

    counter.textContent = state.slides.length > 1 ? `${target + 1} / ${state.slides.length}` : '';
    open.href = slide.full;
    const link = slide.link;
    // The switch covers the whole behaviour: off, neither the click nor the pill.
    linkButton.hidden = !link || !cfg().photoGalleryLinks;
    if (link) {
      linkButton.href = link.href;
      linkHost.textContent = link.host;
      const label = tm('galleryOpenLink', { host: link.host });
      linkButton.title = label;
      linkButton.setAttribute('aria-label', label);
    } else {
      linkButton.removeAttribute('href');
    }
    prev.disabled = target === 0;
    next.disabled = target === state.slides.length - 1;
    thumbs.forEach((thumb, n) => {
      thumb.classList.toggle('is-active', n === target);
      thumb.setAttribute('aria-current', n === target ? 'true' : 'false');
    });
    thumbs[target].scrollIntoView({ block: 'nearest', inline: 'center', behavior: animate ? 'smooth' : 'auto' });
    preload(target - 1);
    preload(target + 1);
  }

  function go(step) {
    show(state.index + step);
  }

  /**
   * `↑` / `↓`: the previous / next post on the page that has photos. The new
   * post keeps the viewer open and starts at its first photo.
   */
  function goPost(step) {
    if (!cfg().photoPostNav) return false;
    const around = postNeighbours(state.article);
    const next = step < 0 ? around.prev : around.next;
    if (!next) return false;
    state.article = next.article;
    state.slides = next.images.map(slideOf);
    state.post = postContext(next.article, null, 'main');
    // Let show() treat the first photo as a fresh slide even when the previous
    // post was already on photo 1.
    state.index = -1;
    buildStrip();
    show(0, true);
    scrollToPost(next.article, { smooth: !reducedMotion() });
    state.scrolled = true;
    updatePostNav();
    return true;
  }

  /** The post buttons mirror the keys: hidden when the feature cannot act here. */
  function updatePostNav() {
    const on = Boolean(state.article) && cfg().photoPostNav;
    postnav.hidden = !on;
    if (!on) return;
    // One pass for both buttons: each scan reads the page list and the photos
    // of the candidates, so asking twice doubled that work.
    const around = postNeighbours(state.article);
    postPrev.disabled = !around.prev;
    postNext.disabled = !around.next;
  }

  /* ---- download / copy ---- */

  const SPINNER = '<span class="xp-gallery__btnspin" aria-hidden="true"></span>';
  let copyFlash = 0;

  function fileNameFor(slide) {
    if (slide.fileName) return slide.fileName;
    const base = buildFileName(cfg().fileTemplate, {
      user: state.post.user,
      id: state.post.id,
      createdAt: state.post.createdAt,
      n: state.index + 1,
      quality: FULL_SIZE,
      type: 'photo',
      text: state.post.text,
    });
    return `${sanitizeFileName(base)}.${extensionOf(slide.full)}`;
  }

  /** Confirm the copy with a short check mark on the button. */
  function flashCopied() {
    const token = (copyFlash += 1);
    copy.innerHTML = icon('check') + SPINNER;
    setTimeout(() => {
      if (copyFlash === token && copy.isConnected) copy.innerHTML = icon('copy') + SPINNER;
    }, 1500);
  }

  async function saveCurrent() {
    if (state.busy) return;
    const slide = state.slides[state.index];
    const fileName = fileNameFor(slide);
    state.busy = true;
    save.classList.add('is-loading');
    const toast = showToast(fileName, { title: tm('downloading'), duration: 0 });
    try {
      let bytes;
      if (slide.blob) {
        // A locally rendered image (the screenshot preview) is already in memory.
        saveBlob(slide.blob, fileName);
        bytes = slide.blob.size;
      } else {
        bytes = await downloadFile({
          url: slide.full,
          fileName,
          onProgress: (ratio) => toast.update({ progress: ratio == null ? 0 : ratio }),
        });
      }
      toast.update({
        type: 'success',
        title: tm('saved'),
        message: tm('savedText', { count: 1, size: formatBytes(bytes) }),
        progress: 1,
        duration: 4000,
      });
    } catch (error) {
      logError(Codes.MEDIA_DOWNLOAD, 'failed to download gallery photo', { url: slide.full, error });
      toast.dismiss();
      showToast(tm('failed'), { type: 'error', force: true });
    } finally {
      state.busy = false;
      save.classList.remove('is-loading');
    }
  }

  async function copyCurrent() {
    if (state.busy) return;
    const slide = state.slides[state.index];
    const fileName = fileNameFor(slide);
    state.busy = true;
    copy.classList.add('is-loading');
    const toast = showToast(fileName, { title: tm('copying'), duration: 0 });
    try {
      // Called synchronously from the click, so the browser keeps the gesture
      // the clipboard API requires.
      const bytes = await copyImage({
        url: slide.full,
        blob: slide.blob,
        onProgress: (ratio, loaded) =>
          toast.update({
            message: `${fileName}${
              ratio == null ? ` · ${formatBytes(loaded)}` : ` · ${Math.round(ratio * 100)}%`
            }`,
            progress: ratio == null ? 0 : ratio,
          }),
      });
      toast.update({
        type: 'success',
        title: tm('copied'),
        message: tm('copiedText', { size: formatBytes(bytes) }),
        progress: 1,
        duration: 4000,
      });
      copy.classList.remove('is-loading');
      flashCopied();
    } catch (error) {
      logError(Codes.MEDIA_COPY, 'failed to copy gallery photo', { url: slide.full, error });
      toast.dismiss();
      showToast(tm('copyFailed'), { type: 'error', force: true });
      copyFlash += 1;
      copy.innerHTML = icon('copy') + SPINNER;
    } finally {
      state.busy = false;
      copy.classList.remove('is-loading');
    }
  }

  /* ---- input ---- */

  function onWheel(event) {
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
    const speed = event.ctrlKey ? 0.01 : 0.0018;
    zoomAt(event.clientX, event.clientY, state.scale * Math.exp(-event.deltaY * unit * speed));
  }

  /** Wheel over the thumbnails scrolls the strip sideways; mice only scroll vertically. */
  function onStripWheel(event) {
    if (event.ctrlKey) return;
    const overflow = strip.scrollWidth - strip.clientWidth;
    if (overflow <= 1) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? strip.clientWidth : 1;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (!delta) return;
    event.preventDefault();
    strip.scrollLeft = clamp(strip.scrollLeft + delta * unit, 0, overflow);
  }

  function pinchDistance() {
    const [a, b] = [...state.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  /** True when the screen point is on the drawn photo (not on the empty stage around it). */
  function onPhoto(x, y) {
    const box = img.getBoundingClientRect();
    const fit = fitSize();
    const width = fit.width * state.scale;
    const height = fit.height * state.scale;
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;
    return Math.abs(x - cx) <= width / 2 && Math.abs(y - cy) <= height / 2;
  }

  function onPointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    stage.setPointerCapture?.(event.pointerId);
    state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (state.pointers.size === 1) {
      state.downOnPhoto = onPhoto(event.clientX, event.clientY);
      state.start = { x: event.clientX, y: event.clientY };
      state.moved = false;
    } else if (state.pointers.size === 2) {
      state.pinchDistance = pinchDistance();
      state.moved = true;
    }
    if (state.downOnPhoto) stage.classList.add('is-grabbing');
  }

  function onPointerMove(event) {
    if (!state.pointers.size) {
      stage.classList.toggle('is-over-photo', onPhoto(event.clientX, event.clientY));
    }
    const last = state.pointers.get(event.pointerId);
    if (!last) return;
    const point = { x: event.clientX, y: event.clientY };
    state.pointers.set(event.pointerId, point);

    if (state.pointers.size >= 2) {
      const distance = pinchDistance();
      const [a, b] = [...state.pointers.values()];
      if (state.pinchDistance > 0) {
        zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, state.scale * (distance / state.pinchDistance));
      }
      state.pinchDistance = distance;
      return;
    }

    if (!state.moved && Math.hypot(point.x - state.start.x, point.y - state.start.y) < DRAG_THRESHOLD) return;
    state.moved = true;
    // A drag that started on the empty stage does nothing (the photo stays put).
    if (!state.downOnPhoto) return;
    if (state.scale > 1) {
      state.x += point.x - last.x;
      state.y += point.y - last.y;
      clampPan();
      render();
    } else {
      // Fit view: the photo follows the pointer, release decides (swipe / close).
      state.x = point.x - state.start.x;
      state.y = point.y - state.start.y;
      img.style.transition = 'none';
      img.style.transform = `translate(${state.x}px, ${state.y}px) scale(${state.scale})`;
    }
  }

  function onPointerEnd(event) {
    if (!state.pointers.delete(event.pointerId)) return;
    state.pinchDistance = 0;
    if (state.pointers.size) {
      // One finger left after a pinch: continue panning from where it is.
      state.start = { ...[...state.pointers.values()][0] };
      return;
    }
    stage.classList.remove('is-grabbing');
    const { x: dx, y: dy } = state;
    if (!state.downOnPhoto) {
      // Click on the empty stage closes; a drag that started there is ignored.
      if (!state.moved && event.type === 'pointerup') closeGallery();
      return;
    }
    if (!state.moved) {
      // A plain click on empty space closes, on the photo does nothing.
      return;
    }
    if (state.scale > 1) {
      render();
    } else if (dy > SWIPE_CLOSE_DISTANCE && Math.abs(dy) > Math.abs(dx)) {
      closeGallery();
    } else if (Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy) && state.slides.length > 1) {
      state.x = 0;
      state.y = 0;
      go(dx < 0 ? 1 : -1);
      render();
    } else {
      state.x = 0;
      state.y = 0;
      render(true);
    }
  }

  function onDoubleClick(event) {
    if (!onPhoto(event.clientX, event.clientY)) return;
    if (state.scale !== 1) resetZoom();
    else zoomAt(event.clientX, event.clientY, DOUBLE_CLICK_SCALE, true);
  }

  function onKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // The page behind must not react to its own shortcuts (j / k / l …).
    event.stopImmediatePropagation();
    switch (event.key) {
      case 'Escape':
        closeGallery();
        break;
      case 'ArrowLeft':
        if (state.scale > 1) return;
        go(-1);
        break;
      case 'ArrowRight':
        if (state.scale > 1) return;
        go(1);
        break;
      case 'ArrowUp':
        if (state.scale > 1) return;
        goPost(-1);
        break;
      case 'ArrowDown':
        if (state.scale > 1) return;
        goPost(1);
        break;
      case 'Home':
        show(0);
        break;
      case 'End':
        show(state.slides.length - 1);
        break;
      case '+':
      case '=':
        stepZoom(KEY_STEP);
        break;
      case '-':
      case '_':
        stepZoom(1 / KEY_STEP);
        break;
      case '0':
        resetZoom();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  const onResize = () => {
    clampPan();
    render();
  };

  stage.addEventListener('wheel', onWheel, { passive: false });
  strip.addEventListener('wheel', onStripWheel, { passive: false });
  stage.addEventListener('pointerdown', onPointerDown);
  stage.addEventListener('pointermove', onPointerMove);
  stage.addEventListener('pointerup', onPointerEnd);
  stage.addEventListener('pointercancel', onPointerEnd);
  stage.addEventListener('dblclick', onDoubleClick);
  img.addEventListener('load', () => render());
  document.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('resize', onResize);

  document.body.append(root);
  lockPageScroll();
  updatePostNav();
  show(index, false);
  requestAnimationFrame(() => {
    root.classList.add('is-open');
    close.focus({ preventScroll: true });
  });

  return {
    destroy() {
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onResize);
      state.token += 1;
      root.remove();
      if (state.scrolled) keepPageScroll();
      unlockPageScroll();
      resumeVideos();
      const { opener } = state;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
      onClose?.();
    },
  };
}

/* ------------------------------------------------------------------ */
/* Opening                                                             */
/* ------------------------------------------------------------------ */

export function closeGallery() {
  if (!view) return;
  const current = view;
  view = null;
  current.destroy();
}

/**
 * Open the same full-screen viewer for images that are not post photos — the
 * screenshot preview renders a post to a blob and shows it here before saving.
 *
 * Slides accept an extra `blob` (already in memory, saved/copied without a
 * fetch) and `fileName` (a ready download name). A slide may carry `link`
 * (`{ href, host }`) to show the accent link button; callers that show plain
 * images omit it. `label` replaces the dialog's accessible name, and `onClose`
 * releases object URLs owned by the caller.
 *
 * @param {{ slides: object[], index?: number, post?: object, label?: string, onClose?: () => void }} options
 */
export function openGalleryView({ slides, index = 0, post = {}, label = '', onClose = null }) {
  if (view) closeGallery();
  view = createView({ slides, index, post, label, onClose });
  // The media feature owns its own viewer and may close it when photos are off;
  // an externally opened preview must survive those settings passes.
  view.external = true;
  return view;
}

/** Primary click on a post photo → our gallery instead of X's photo page. */
function onClick(event) {
  if (!cfg().photoGallery || view) return;
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const { target } = event;
  if (!(target instanceof Element) || target.closest('[data-xp-ui]')) return;

  const found = mediaHostAt(target);
  if (!found) return;
  const { article, host } = found;
  // Buttons on the photo (sensitive-content reveal, alt text, …) keep their job.
  const control = target.closest('button, [role="button"]');
  if (control && control !== host.el && host.el.contains(control)) return;

  const data = collect(host.el, article, target);
  if (!data) return;
  // Off: a linked photo keeps X's behaviour — the browser follows the link.
  if (data.slides[data.index]?.link && !cfg().photoGalleryLinks) return;

  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
  view = createView(data);
}

/**
 * Called on settings change and DOM scans: wires the click listener once and
 * closes the gallery when the setting is turned off.
 */
export function syncGallery() {
  const on = cfg().photoGallery;
  if (on && !installed) {
    installed = true;
    document.addEventListener('click', onClick, true);
  } else if (!on && installed) {
    installed = false;
    document.removeEventListener('click', onClick, true);
  }
  if (!on && view && !view.external) closeGallery();
}
