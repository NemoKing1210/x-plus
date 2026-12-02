import { UI_ATTR } from '../../core/constants.js';

/**
 * Whether a post should be skipped by the per-post scan: it lives inside our
 * own UI, or it belongs to another post (a quoted article, a post embedded in
 * an X Article). The post's own article comes from `dom`, never from a
 * selector written here.
 *
 * @param {Element | null} article
 * @param {(node: Node | null) => Element | null | undefined} getPostRoot
 * @returns {boolean}
 */
export function isOursOrNested(article, getPostRoot) {
  if (!article) return false;
  if (article.closest?.(`[${UI_ATTR}]`)) return true;
  const root = getPostRoot?.(article);
  return Boolean(root && root !== article);
}
