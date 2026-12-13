import { SHORTS_CELL_ATTR } from '../../core/constants.js';

/**
 * Videos play only in the active post. X starts every video that is on screen,
 * and in shorts mode the neighbouring posts are on screen too (blurred), so
 * their sound and motion would run behind the current one. Whatever plays in a
 * post that is not active is paused; a video we paused plays again when its
 * post becomes active (X does not restart a video that never left the screen).
 */

/** Videos paused by us (not by the user or X), so only those are resumed. */
const pausedByUs = new WeakSet();

function holdBack(video) {
  if (video.paused || video.ended) return;
  pausedByUs.add(video);
  video.pause();
}

/** X (or the browser) started a video: stop it at once when its post is not the active one. */
function onPlay(event) {
  const video = event.target;
  if (!(video instanceof HTMLVideoElement)) return;
  const state = video.closest(`[${SHORTS_CELL_ATTR}]`)?.getAttribute(SHORTS_CELL_ATTR);
  if (state && state !== 'active') holdBack(video);
}

/**
 * Pause the videos of posts that are not active. With `resume`, also play the
 * ones we paused in the active post again.
 *
 * `cells` are the posts the engine currently marks (its window around the
 * active one), so this never walks the long tail of posts X keeps in the DOM.
 *
 * The engine calls this without `resume` while its scroll tween runs: starting
 * a video means fetching, decoding and often audio, and doing that in the
 * first frames of a step is a stutter the user sees. The tween's final
 * `update()` resumes it once the post has landed.
 *
 * @param {Iterable<Element>} cells        cells of the marked window
 * @param {Iterable<Element>} activeCells  cells of the current post
 * @param {boolean} resume
 */
export function syncVideos(cells, activeCells, resume = true) {
  const active = new Set(activeCells);
  for (const cell of cells) {
    if (active.has(cell)) continue;
    for (const video of cell.querySelectorAll('video')) holdBack(video);
  }
  if (!resume) return;
  for (const cell of active) {
    for (const video of cell.querySelectorAll('video')) {
      if (!pausedByUs.has(video)) continue;
      pausedByUs.delete(video);
      if (video.paused && !video.ended) video.play().catch(() => {});
    }
  }
}

export function startVideos() {
  window.addEventListener('play', onPlay, true);
}

export function stopVideos() {
  window.removeEventListener('play', onPlay, true);
}
