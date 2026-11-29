/**
 * Whether a removal mutation can invalidate a page-level mark (menu, sidebar,
 * composer, feed tab, …). Removals inside a post only affect that post's
 * `inArticle` rules, which are re-run through the post queue; running the
 * document-wide page finders for them is wasted work on every render tick.
 *
 * @param {MutationRecord} record
 * @param {(node: Node) => unknown} insidePost returns the owning post, or null
 */
export function pageMayNeedRefresh(record, insidePost) {
  if (!record?.removedNodes?.length) return false;
  return !insidePost(record.target);
}
