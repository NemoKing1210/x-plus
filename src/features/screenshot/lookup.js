/**
 * The post's screenshot control, wherever it currently lives: inside the post
 * (its header row or the shared text toolbar) or in the fallback toolbar that
 * follows it. Posts without a text root keep that toolbar *after* the article,
 * outside it, so searching the article alone would miss the mounted control and
 * mount another one on every scan.
 *
 * @param {Element} article
 * @param {Element} anchor  post text root, or the article when it has none
 * @param {(node: Element) => Element | null} getToolbar
 * @param {string} selector  the feature's button marker, e.g. `[data-xp-shot-btn]`
 * @returns {Element | null}
 */
export function findExistingButton(article, anchor, getToolbar, selector) {
  const inArticle = article?.querySelector?.(selector);
  if (inArticle) return inArticle;
  return getToolbar?.(anchor)?.querySelector?.(selector) || null;
}
