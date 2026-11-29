/**
 * How the filter marks the hidden unit. A timeline cell can contain several
 * top-level posts (a modern thread cell), so a cell may be claimed by more than
 * one post; it stays marked until the last of them stops matching.
 */

export const MARK_ATTR = 'data-xp-filtered';

export function createCellMarks(attr = MARK_ATTR) {
  let cellOf = new WeakMap();
  let postsOf = new WeakMap();
  let cells = new Set();

  const removeFrom = (cell, post) => {
    const posts = postsOf.get(cell);
    if (!posts) return;
    posts.delete(post);
    if (posts.size) return;
    postsOf.delete(cell);
    cells.delete(cell);
    cell.removeAttribute?.(attr);
  };

  return {
    /** Remember that `post` hides `cell`, releasing any cell it claimed before. */
    claim(post, cell) {
      const previous = cellOf.get(post);
      if (previous && previous !== cell) removeFrom(previous, post);
      cellOf.set(post, cell);
      let posts = postsOf.get(cell);
      if (!posts) {
        posts = new Set();
        postsOf.set(cell, posts);
        cells.add(cell);
      }
      posts.add(post);
      if (!cell.hasAttribute?.(attr)) cell.setAttribute?.(attr, '');
    },

    /** The post no longer matches; the cell stays hidden while another post needs it. */
    release(post) {
      const cell = cellOf.get(post);
      if (!cell) return;
      cellOf.delete(post);
      removeFrom(cell, post);
    },

    /** Forget every mark (rules disabled, or the page was rebuilt). */
    reset() {
      for (const cell of cells) cell.removeAttribute?.(attr);
      cells = new Set();
      cellOf = new WeakMap();
      postsOf = new WeakMap();
    },
  };
}
