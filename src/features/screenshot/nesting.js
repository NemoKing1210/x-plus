import { UI_ATTR } from '../../core/constants.js';

/**
 * Whether a post should be skipped by the per-post scan: it lives inside our
 * own UI, or it is embedded in another post (an X Article embeds whole posts,
 * each with its own chrome). Nesting is asked from `dom`, never from a
 * selector written here.
 *
 * @param {Element | null} article
 * @param {(node: Node | null) => unknown} getPostArticle
 * @returns {boolean}
 */
export function isOursOrNested(article, getPostArticle) {
  if (!article) return false;
  if (article.closest?.(`[${UI_ATTR}]`)) return true;
  return Boolean(getPostArticle?.(article.parentElement));
}
