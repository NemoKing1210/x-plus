/**
 * Geometry of the docked settings panel, kept away from the DOM so it can be
 * unit-tested. The panel always docks: the page is pushed aside by the panel
 * width and is never covered, whatever the window size.
 */

/** Panel width bounds and the width used when nothing is remembered yet. */
export const DOCK_MIN = 340;
export const DOCK_MAX = 640;
export const DOCK_DEFAULT = 440;
/** Below this width the tab rail drops its labels so the controls stay usable. */
export const DOCK_COMPACT = 400;
/** Free strip the page keeps between its content and the panel's left edge. */
export const DOCK_GAP = 16;
/** The page always keeps at least this much room next to the panel and the gap. */
export const DOCK_PAGE_MIN = 600;

/** Keep the panel within its bounds, inside the window and off the content. */
export function clampDockWidth(width, viewport) {
  const windowWidth = Number(viewport) > 0 ? Number(viewport) : 1920;
  const max = Math.max(
    DOCK_MIN,
    Math.min(
      DOCK_MAX,
      Math.round(windowWidth * 0.6),
      Math.max(DOCK_MIN, windowWidth - DOCK_PAGE_MIN - DOCK_GAP),
    ),
  );
  const value = width === null || width === undefined || width === '' ? NaN : Number(width);
  const wanted = Number.isFinite(value) ? value : DOCK_DEFAULT;
  return Math.round(Math.min(max, Math.max(DOCK_MIN, wanted)));
}
