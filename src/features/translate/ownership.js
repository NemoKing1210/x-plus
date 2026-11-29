/**
 * Whether a Translate button belongs to the post whose text root is being
 * enhanced, identified by the article around that text root.
 *
 * X Articles embed whole posts inside another post, and the new X design wraps
 * every quoted tweet in an `<article>` of its own. A lookup that only takes the
 * first button in the scope could therefore adopt a nested post's control — so
 * compare every candidate with the article of *this* text root, not with the
 * article around the lookup scope (a quote frame sits inside the outer article,
 * while its button belongs to the quoted article inside the frame).
 *
 * @param {Element} button
 * @param {Element | null} article  article that owns the text root
 * @param {(node: Node | null) => Element | null | undefined} getPostArticle
 */
export function buttonBelongsToArticle(button, article, getPostArticle) {
  if (!article) return true;
  const owner = getPostArticle?.(button) || null;
  return !owner || owner === article;
}
