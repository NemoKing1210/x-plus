/**
 * The posts of one timeline cell.
 *
 * X may draw a whole thread inside a single cell (a post and its reply in the
 * 2026 modern build). `dom.getArticles` already returns the canonical post of
 * each cell — a repost wrapper folds into the post it nests, a quote embed is
 * not listed — so this helper keeps the Shorts engine's contract in one place:
 * every article it receives is a post the cell draws.
 *
 * @param {Element[]} articles canonical posts of the cell, in document order
 * @returns {Element[]} the cell's own posts
 */
export function cellPosts(articles) {
  return articles;
}
