/**
 * Toast queue trimming.
 *
 * Kept in its own module so the cap logic is testable without a DOM or the
 * GM-backed settings module. The host child list is the queue; trimming must
 * make progress synchronously, because the leave animation removes a toast
 * asynchronously and a `while (children.length >= max)` loop over that list
 * never terminates (it froze the tab on the fifth toast).
 */

export const MAX_VISIBLE = 4;

/**
 * Make room for one more toast by removing the oldest live ones.
 * @param {{ children: ArrayLike<Element> } | null} host
 * @param {number} [max]
 */
export function trimToasts(host, max = MAX_VISIBLE) {
  if (!host) return;
  const live = [...host.children].filter((node) => node.dataset?.xpLeaving !== '1');
  // `>=` because the caller is about to append one more.
  for (let i = 0; i <= live.length - max; i += 1) live[i].remove();
}
