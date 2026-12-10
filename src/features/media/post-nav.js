import { dom } from '../../core/compat/index.js';
import { articlePhotoImages } from './photos.js';

/**
 * Posts around the one the gallery was opened on. The gallery itself is
 * scoped to one post; `↑` / `↓` step to the previous / next post on the page
 * that has photos, so the viewer stays open.
 *
 * Order is the DOM order of `dom.getArticles` — the timeline's own order, with
 * quoted posts and nested articles excluded by the compat layer.
 */

/**
 * Nearest post in `direction` whose own photos can be shown.
 *
 * `step` is a signed direction (`-1` previous, `1` next); at the first / last
 * post of the page there is no answer and the gallery stays put.
 *
 * @param {Element | null} article the post currently shown
 * @param {number} step -1 or 1
 * @param {{ root?: ParentNode, api?: object }} [options] injection for tests
 * @returns {{ article: Element, images: HTMLImageElement[] } | null}
 */
export function neighbourPost(article, step, { root, api = dom } = {}) {
  if (!article || !step) return null;
  const scope = root || (typeof document === 'undefined' ? null : document);
  if (!scope) return null;

  const direction = step < 0 ? -1 : 1;
  const articles = api.getArticles(scope);
  const start = articles.indexOf(article);
  if (start < 0) return null;

  for (let i = start + direction; i >= 0 && i < articles.length; i += direction) {
    const images = articlePhotoImages(articles[i], api);
    if (images.length) return { article: articles[i], images };
  }
  return null;
}

/**
 * Both neighbours of `article` in one pass over the page list. The gallery
 * needs both to enable its two post buttons; asking twice re-collected the
 * articles and re-read the photos of every candidate.
 *
 * @param {Element | null} article
 * @param {{ root?: ParentNode, api?: object }} [options] injection for tests
 * @returns {{ prev: { article: Element, images: HTMLImageElement[] } | null,
 *   next: { article: Element, images: HTMLImageElement[] } | null }}
 */
export function postNeighbours(article, { root, api = dom } = {}) {
  const empty = { prev: null, next: null };
  if (!article) return empty;
  const scope = root || (typeof document === 'undefined' ? null : document);
  if (!scope) return empty;

  const articles = api.getArticles(scope);
  const start = articles.indexOf(article);
  if (start < 0) return empty;

  const find = (direction) => {
    for (let i = start + direction; i >= 0 && i < articles.length; i += direction) {
      const images = articlePhotoImages(articles[i], api);
      if (images.length) return { article: articles[i], images };
    }
    return null;
  };
  return { prev: find(-1), next: find(1) };
}

/**
 * Bring a post to the middle of the page, so closing the gallery leaves the
 * timeline at the post whose photos were open. `smooth` is dropped when the
 * user asked for reduced motion.
 *
 * @param {Element | null} article
 * @param {{ smooth?: boolean, api?: object }} [options] injection for tests
 * @returns {boolean} whether the post could be scrolled
 */
export function scrollToPost(article, { smooth = true, api = dom } = {}) {
  if (!article) return false;
  const cell = api.getPostCell(article) || article;
  if (typeof cell.scrollIntoView !== 'function') return false;
  cell.scrollIntoView({
    behavior: smooth ? 'smooth' : 'auto',
    block: 'center',
    inline: 'nearest',
  });
  return true;
}
