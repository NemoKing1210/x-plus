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

/**
 * The slice of a cell list measured around `index`.
 *
 * X keeps a long tail of posts in the DOM, so the engine only measures and
 * marks the cells around the active one. The bounds are clamped to the list,
 * and a list that fits entirely inside the window answers the whole range (the
 * caller can then skip the slicing).
 *
 * @param {number} index  active cell index in the list
 * @param {number} total  number of cells
 * @param {number} size   cells kept on each side
 * @returns {{ from: number, to: number }}
 */
export function windowAround(index, total, size) {
  if (!(total > 0)) return { from: 0, to: -1 };
  const at = Math.min(Math.max(0, index), total - 1);
  return { from: Math.max(0, at - size), to: Math.min(total - 1, at + size) };
}
