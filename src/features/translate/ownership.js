/**
 * Whether a Translate button found inside `scope` belongs to the post that owns
 * the scope. X Articles embed whole posts inside another post: a lookup that
 * only takes the first button in the scope could adopt the nested post's
 * control and translate the wrong text.
 *
 * @param {Element} button
 * @param {Element} scope  a post article or a quote card
 * @param {(node: Node | null) => Element | null | undefined} getPostArticle
 */
export function buttonBelongsToScope(button, scope, getPostArticle) {
  const owner = getPostArticle?.(button) || null;
  if (!owner) return true;
  const scopeOwner = getPostArticle?.(scope) || null;
  if (!scopeOwner) return true;
  return owner === scopeOwner;
}
