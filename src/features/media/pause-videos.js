/**
 * Silence the timeline behind the photo gallery. X keeps autoplaying videos
 * that are on screen, so their sound and motion would run under the overlay.
 *
 * Every video that is playing when the gallery opens is paused and remembered;
 * a video that starts while it is open is paused at once (X may start one when
 * its buffer fills). Closing the gallery plays back only the videos this pause
 * stopped — a video the user had paused is never started.
 */

/**
 * @param {ParentNode} [root] where to find the videos
 * @param {Window} [win] where the `play` events are caught
 * @returns {() => void} release: stops watching and resumes the videos it paused
 */
export function pauseVideos(root = document, win = window) {
  const held = new Set();

  const hold = (video) => {
    if (!video || typeof video.pause !== 'function' || video.paused || video.ended) return;
    held.add(video);
    video.pause();
  };

  const onPlay = (event) => hold(event.target);

  for (const video of root.querySelectorAll('video')) hold(video);
  win.addEventListener('play', onPlay, true);

  return () => {
    win.removeEventListener('play', onPlay, true);
    for (const video of held) {
      if (!video.paused || video.ended || video.isConnected === false) continue;
      video.play()?.catch?.(() => {});
    }
    held.clear();
  };
}
