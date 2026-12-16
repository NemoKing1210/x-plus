/**
 * Modern X DOM profile (2026 Tailwind + `xds` markup).
 *
 * Posts are bare `<article>`s in `li[data-index]` cells, actions carry
 * `data-engagement-action`, the text root is `[dir="auto"].whitespace-pre-wrap`
 * and the author avatar is `[data-post-avatar]`. The legacy `data-testid`s are
 * gone, so every lookup stays inside the passed article and its own quote
 * frame boundary.
 *
 * See `DOM generations` in docs/DEVELOPMENT.md.
 */

import {
  AD_ICON_PATH_PREFIX,
  AD_LABELS,
  NATIVE_AUTO_TRANSLATE_LABEL_RE,
  navLabelWeight,
  normalizeHandleText,
  overlayRoots,
  UI_ATTR,
} from './shared.js';

const QUOTE_FRAME = '[data-slot="embedded-tweet-frame"]';
const POST_TEXT = '[dir="auto"].whitespace-pre-wrap';
const MEDIA_HOST = '[data-engagement-action="media"]';
const LINK_CARD = '[data-testid="card.wrapper"]';
const POLL = '[data-testid="card.poll"], [role="radiogroup"]';
const ARTICLE_COVER = '[data-testid="article-cover-image"], a[href*="/i/article/"] img';
const VERIFIED = 'svg[data-icon*="verified"], [data-testid="icon-verified"]';
/** Last resort when X renames the icon: the accessibility label still says "verified". */
const VERIFIED_LABEL = '[aria-label*="erified" i], [aria-label*="ерифи" i]';
const MEDIA_PHOTO = 'img[src*="pbs.twimg.com/media/"]';
const MENU = '[role="menu"][data-slot="xds-menu-content"]';
const SIDEBAR_BLOCK = 'section, div[role="complementary"], aside, [role="region"], nav, [data-who-to-follow]';
const ARTICLE_BODY = '[data-testid="twitterArticleRichTextView"], .x-article-body';
const ARTICLE_TITLE = '[data-testid="twitter-article-title"], h1';
const VIEWER_LAYER = '[role="dialog"][data-slot="xds-modal-surface"], [role="dialog"][aria-modal="true"]';
/** The sticky header of the current route (title, tabs and their search action). */
const PAGE_HEADER = 'header[data-page-header]';

/** Left-navigation hrefs of the modern nav (one path per row). */
const NAV_HREFS = {
  home: '/home',
  explore: '/explore',
  notifications: '/notifications',
  chat: '/i/chat',
  calls: '/i/calls',
  grok: '/i/grok',
  history: '/i/history',
  creatorStudio: '/i/jf/creators',
  premium: '/i/premium',
  followerRequests: '/follower_requests',
  post: '/compose/post',
};

/** Whether `actual` is the base href or a sub-path of it (`/i/premium` ← `/i/premium_sign_up`). */
function matchesNavHref(actual, base) {
  const path = String(actual || '').split('?')[0];
  return path === base || path.startsWith(`${base}/`) || path.startsWith(`${base}_`);
}

/** Whether `pathname` is the home timeline: the only place the feed tabs exist. */
function isHomeTimeline(pathname) {
  const path = String(pathname || '').replace(/\/+$/, '') || '/';
  return path === '/' || path === '/home' || path.startsWith('/home/');
}

/** Nearest `position: sticky` ancestor below `stop` (the feed tabs float there). */
function stickyAncestor(list, stop) {
  for (let node = list.parentElement; node && node !== stop; node = node.parentElement) {
    if (node.hasAttribute?.('data-xp-sticky') || getComputedStyle(node).position === 'sticky') return node;
  }
  return null;
}

/** First previous / next element sibling of `node` that `visit` accepts. */
function nearbySibling(node, visit) {
  for (const prop of ['previousElementSibling', 'nextElementSibling']) {
    let sibling = node[prop];
    while (sibling) {
      if (visit(sibling) === true) return sibling;
      sibling = sibling[prop];
    }
  }
  return null;
}

/** X's "Source language: … Show original" bar, identified by shape and label. */
function isNativeTranslateChrome(root) {
  if (!root || root.nodeType !== 1 || root.closest?.(`[${UI_ATTR}]`)) return false;
  if (root.matches?.(POST_TEXT)) return false;
  if (root.querySelector?.(`:scope > ${POST_TEXT}`)) return false;

  for (const button of root.querySelectorAll('button[aria-label]')) {
    if (button.closest?.(`[${UI_ATTR}]`)) continue;
    if (NATIVE_AUTO_TRANSLATE_LABEL_RE.test((button.getAttribute('aria-label') || '').trim())) return true;
  }
  const label = root.textContent?.trim() || '';
  return label.length > 0 && label.length <= 60 && NATIVE_AUTO_TRANSLATE_LABEL_RE.test(label);
}

/**
 * Quote embeds have no Grok / caret row of their own: append the control to the
 * embedded post's author header.
 * @returns {{ row: Element, before: null } | null}
 */
function quoteHeaderActionsSlot(quote) {
  const article = quote.querySelector?.('article') || quote;
  // The author row: the line that holds the display name (what legacy's quote row is).
  const row =
    article.querySelector?.('div[dir="auto"]')?.parentElement ||
    article.querySelector?.('header') ||
    api.getAuthorHeader(article);
  return row ? { row, before: null } : null;
}

/**
 * The post a repost wrapper carries: the nested `<article>` whose nearest
 * article ancestor is `article`. Quote embeds and X Article bodies are not
 * wrapped posts — they nest an article of their own inside the post content.
 */
function wrappedPost(article) {
  for (const child of article?.querySelectorAll?.('article') || []) {
    if (child.parentElement?.closest?.('article') !== article) continue;
    if (child.closest?.(QUOTE_FRAME)) continue;
    if (child.closest?.(ARTICLE_BODY)) continue;
    return child;
  }
  return null;
}

/** Whether the article carries its own text or engagement row (a real post). */
function ownChrome(article) {
  return Boolean(api.getPostText(article) || api.getActionGroup(article));
}

/** A wrapper only holds the context row and the post it nests. */
function isWrapper(article) {
  return Boolean(wrappedPost(article)) && !ownChrome(article);
}

/**
 * The article that carries the post's own text and actions: a quoted article
 * belongs to the post that holds it, and a repost wrapper only carries the
 * "X reposted" row, so its post is the article it nests.
 */
function postRootOf(article) {
  // Common case: a top-level timeline post. It has no article ancestor and no
  // nested article, so neither a wrapper nor a quote can change the answer.
  // Skipping the full walk here keeps `getArticles` cheap on a long feed.
  const nested = article.querySelector
    ? article.querySelector('article')
    : article.querySelectorAll?.('article')?.[0];
  if (!article.parentElement?.closest?.('article') && !nested) return article;
  let current = article;
  for (;;) {
    const parent = current.parentElement?.closest?.('article');
    // Embedded posts (and quotes) belong to the post around them; a wrapper's
    // nested article is the post itself and stays put.
    if (parent && (current.closest?.(QUOTE_FRAME) || !isWrapper(parent))) {
      current = parent;
      continue;
    }
    const inner = isWrapper(current) ? wrappedPost(current) : null;
    if (!inner) return current;
    current = inner;
  }
}

/**
 * Whether `link` sits in the block that also holds the post's avatar. A
 * reposted post starts with its "X reposted" context row, whose first link
 * reaches the article without passing the author block; that link must not be
 * mistaken for the display name.
 */
function inAuthorBlock(link, avatar, article) {
  if (!avatar) return true;
  for (let node = link.parentElement; node && node !== article; node = node.parentElement) {
    if (node.contains?.(avatar)) return true;
  }
  return false;
}

/**
 * The card is the child of `cell` that holds `article` and has a layout box.
 * The opened post can keep a `display: contents` wrapper between the cell and
 * the card; that wrapper paints nothing and measures 0×0, so the capture
 * renderer would produce an empty image from it. Descend through such wrappers.
 */
function paintedChild(cell, article) {
  let scope = cell;
  for (let depth = 0; depth < 8; depth += 1) {
    const child = [...(scope.children || [])].find((node) => node.contains?.(article));
    if (!child) return null;
    let contents = false;
    if (typeof getComputedStyle === 'function') {
      try {
        contents = getComputedStyle(child).display === 'contents';
      } catch {
        contents = false;
      }
    }
    if (!contents) return child;
    scope = child;
  }
  return null;
}

/**
 * The sticky left column (`nav` → wrapper → column) that also holds the logo
 * spacer and the account switcher.
 */
function leftColumn(nav, root) {
  return nav?.parentElement?.parentElement || nav?.parentElement || root;
}

/** The account switcher below the nav, outside the `<nav>` element itself. */
function accountButton(nav, root) {
  const scope = leftColumn(nav, root);
  if (!scope?.querySelectorAll) return null;
  return (
    [...scope.querySelectorAll('button')].find((button) => button.querySelector('img[src*="profile_images"]')) || null
  );
}

/** The viewer's handle, as spelled by the account switcher's avatar label. */
function accountHandle(nav, root) {
  const alt = accountButton(nav, root)?.querySelector('img[alt^="@"]')?.getAttribute('alt') || '';
  return alt.startsWith('@') ? alt.slice(1) : '';
}

const api = {
  getArticles(root) {
    const posts = new Set();
    for (const article of root.querySelectorAll('article')) {
      if (article.matches?.('[data-testid="tweet"]')) continue;
      // A repost nests the real post in a wrapper article; a quote nests it in
      // a frame. Both map to the article that carries the post's own content.
      const post = postRootOf(article);
      // Never hand a legacy-owned article to a modern scan: its elements would
      // be registered as modern, whose lookups answer nothing for them.
      if (!post.matches?.('[data-testid="tweet"]')) posts.add(post);
    }
    return [...posts];
  },

  getTextRoots(root = document) {
    return [...root.querySelectorAll(`article ${POST_TEXT}`)];
  },

  getPostArticle(node) {
    return node?.closest?.('article') || null;
  },

  /** The post's own article: a repost wrapper and a quote map to the post inside. */
  getPostRoot(node) {
    const article = api.getPostArticle(node);
    return article ? postRootOf(article) : null;
  },

  /**
   * The rounded, hoverable card around the post: the cell's child that holds
   * the article and paints a box. The article inside it is narrower (the card
   * carries the padding), so effects that grow or fade a whole post target the
   * card. A `display: contents` wrapper around the card is skipped.
   */
  getPostSurface(article) {
    if (!article) return null;
    const cell = api.getPostCell(article);
    if (!cell || cell === article) return article;
    return paintedChild(cell, article) || article;
  },

  getPostCell(article) {
    return (
      article?.closest?.('li[data-index]') ||
      article?.closest?.('[data-index]') ||
      article?.closest?.('li') ||
      article ||
      null
    );
  },

  getPostCells(root) {
    const cells = [...root.querySelectorAll('li[data-index]')];
    return cells.length ? cells : [...root.querySelectorAll('[data-index]')];
  },

  getPostText(article) {
    if (!article) return null;
    return [...article.querySelectorAll(POST_TEXT)].find((node) => node.closest?.('article') === article) || null;
  },

  isOwnText(node, article) {
    return Boolean(node?.closest?.('article') === article);
  },

  getAuthorAvatar(article) {
    if (!article) return null;
    for (const avatar of article.querySelectorAll('[data-post-avatar]')) {
      if (avatar.closest?.('article') === article) return avatar;
    }
    const img = article.querySelector('header img[alt^="@"]');
    return img?.parentElement || null;
  },

  /**
   * The post's author row: the name, handle and time line, plus the actions row
   * that sits beside it. Built from the display-name link, because the modern
   * markup has no `<header>` — climbing stops before the post text.
   */
  getAuthorHeader(article) {
    if (!article) return null;
    const avatar = api.getAuthorAvatar(article);
    const name = [...article.querySelectorAll('a[href]')].find(
      (link) =>
        link.closest?.('article') === article &&
        !link.querySelector('img') &&
        !link.closest?.(POST_TEXT) &&
        (link.textContent || '').trim().length > 0 &&
        !/^@/.test((link.textContent || '').trim()) &&
        inAuthorBlock(link, avatar, article),
    );
    if (name) {
      let header = name;
      for (let node = name.parentElement; node && node !== article; node = node.parentElement) {
        if (node.querySelector?.(POST_TEXT)) break;
        header = node;
      }
      return header === article ? null : header;
    }

    if (!avatar) return null;
    const own = article.querySelector('header');
    if (own?.closest?.('article') === article && own.querySelector('div[dir="auto"]')) return own;

    // Promoted posts and embedded cards without a name link: the smallest ancestor
    // of the avatar that carries the name and stops before the post text.
    let fallback = null;
    for (let node = avatar.parentElement; node && node !== article; node = node.parentElement) {
      if (node.querySelector?.('div[dir="auto"]') && !node.querySelector?.(POST_TEXT)) {
        if (node.querySelector?.('a[href*="/status/"]')) return node;
        fallback ??= node;
      }
    }
    return fallback;
  },

  /** Every author block of the post, quoted posts included. */
  getAuthorHeaders(article) {
    if (!article) return [];
    const headers = [];
    const push = (header) => {
      if (header && !headers.includes(header)) headers.push(header);
    };
    push(api.getAuthorHeader(article));
    for (const nested of article.querySelectorAll('article')) push(api.getAuthorHeader(nested));
    return headers;
  },

  getAuthorName(article) {
    const header = api.getAuthorHeader(article);
    if (!header) return '';
    const name = header.querySelector('div[dir="auto"]')?.textContent?.trim();
    if (name && !name.startsWith('@')) return name;
    for (const link of header.querySelectorAll('a[href]')) {
      const text = link.textContent?.trim() || '';
      if (text && !text.startsWith('@')) return text;
    }
    return '';
  },

  getAuthorHandle(article) {
    const header = api.getAuthorHeader(article);
    if (!header) return '';
    for (const node of header.querySelectorAll('span, div, a[href]')) {
      const text = node.textContent?.trim() || '';
      if (text.startsWith('@') && text.length > 1) return normalizeHandleText(text);
    }
    for (const link of header.querySelectorAll('a[href]')) {
      const href = link.getAttribute('href') || '';
      if (/\/status\//i.test(href)) continue;
      const match = href.match(/^\/([A-Za-z0-9_]{1,15})\/?$/);
      if (match) return match[1].toLowerCase();
    }
    return '';
  },

  getTimeLink(article) {
    if (!article) return null;
    // The new build drops the <time> element: the permalink is the post's own
    // `/status/<id>` link. Photo and analytics links carry suffixes and are skipped.
    return (
      [...article.querySelectorAll('a[href*="/status/"]')].find((link) => {
        if (link.closest?.('article') !== article) return false;
        return /\/status\/\d+\/?$/.test(link.getAttribute('href') || '');
      }) || null
    );
  },

  getHeaderActionsSlot(postEl) {
    if (!postEl) return null;
    const quote = api.getQuoteCard(postEl);
    if (quote) return quoteHeaderActionsSlot(quote);

    const article = api.getPostArticle(postEl);
    if (!article) return null;
    const caret = api.getAuthorHeader(article)?.querySelector('button[aria-haspopup="menu"]');
    if (!caret) return null;
    const row = caret.parentElement;
    if (!row) return null;
    const grok = [...row.querySelectorAll('button')].find((button) =>
      button.querySelector('svg[data-icon="icon-logo-grok"]'),
    );
    // Insert before the Grok wrapper when X wraps it, before the button itself otherwise.
    const before = grok ? (grok.parentElement && grok.parentElement !== row ? grok.parentElement : grok) : caret;
    return { row, before };
  },

  /**
   * The post's Grok control, or the single-child wrapper around it so no gap
   * stays behind (the caret next to it keeps its own slot).
   */
  getGrokButton(article) {
    if (!article) return null;
    for (const button of article.querySelectorAll('button')) {
      if (button.closest?.('article') !== article) continue;
      if (!button.querySelector('svg[data-icon="icon-logo-grok"]')) continue;
      const parent = button.parentElement;
      return parent && parent !== article && parent.children.length === 1 ? parent : button;
    }
    return null;
  },

  getActionGroup(article) {
    if (!article) return null;
    return (
      [...article.querySelectorAll('[role="group"]')].find(
        (group) => group.closest?.('article') === article && group.querySelector('[data-engagement-action="reply"]'),
      ) || null
    );
  },

  getQuoteCard(node, article) {
    if (!node) return null;
    const frame = node.closest?.(QUOTE_FRAME);
    if (frame) {
      // A quote frame nests a whole article: the owner is the article *around* the frame.
      const owner = article || frame.parentElement?.closest?.('article') || null;
      return owner?.contains(frame) ? frame : null;
    }

    const owner = article || api.getPostArticle(node);
    if (!owner) return null;
    const card = node.closest?.('[role="link"][data-href]');
    if (!card || card === owner || !owner.contains(card)) return null;
    // Never mistake the post's own text column for a quote wrapper.
    const ownText = api.getPostText(owner);
    if (ownText && card.contains(ownText)) return null;
    return card;
  },

  /**
   * Elements that carry media in an article. A video inside a media block (GIFs)
   * is reported once, as that block.
   * @returns {{ el: Element, kind: 'photo' | 'video', owner: 'main' | 'quote' }[]}
   */
  getMediaHosts(article) {
    if (!article) return [];
    const hosts = [];
    const seen = new Set();
    const push = (el, kind) => {
      if (!el || seen.has(el)) return;
      seen.add(el);
      hosts.push({ el, kind, owner: el.closest?.('article') === article ? 'main' : 'quote' });
    };

    for (const el of article.querySelectorAll(MEDIA_HOST)) {
      push(el, el.matches?.('video') || el.querySelector('video') ? 'video' : 'photo');
    }
    for (const video of article.querySelectorAll('video')) {
      if (hosts.some((host) => host.el.contains(video))) continue;
      push(video, 'video');
    }
    // Last resort: a photo block that lost its engagement wrapper still carries
    // a post image, and the `pbs.twimg.com/media/` host keeps avatars out.
    for (const img of article.querySelectorAll(MEDIA_PHOTO)) {
      if (hosts.some((host) => host.el.contains?.(img))) continue;
      push(img, 'photo');
    }
    return hosts;
  },

  /**
   * Cards embedded in an article: the quote itself, link previews, polls and
   * X Article covers.
   * @returns {{ kind: 'quote' | 'link' | 'poll' | 'article', el: Element, owner: 'main' | 'quote' }[]}
   */
  getAttachments(article) {
    if (!article) return [];
    const items = [];
    const seen = new Set();
    const push = (kind, el, owner) => {
      if (!el || seen.has(el)) return;
      seen.add(el);
      items.push({ kind, el, owner });
    };

    const quotes = [...article.querySelectorAll(QUOTE_FRAME)].filter(
      (frame) => frame.closest?.('article') === article,
    );
    for (const quote of quotes) push('quote', quote, 'main');
    const inQuote = (el) => quotes.some((quote) => quote !== el && quote.contains(el));

    for (const [kind, selector] of [
      ['link', LINK_CARD],
      ['poll', POLL],
      ['article', ARTICLE_COVER],
    ]) {
      for (const el of article.querySelectorAll(selector)) {
        push(kind, el, inQuote(el) ? 'quote' : 'main');
      }
    }
    return items;
  },

  getVerifiedBadge(article) {
    if (!article) return null;
    for (const badge of article.querySelectorAll(VERIFIED)) {
      if (badge.closest?.('article') === article) return badge;
    }
    for (const label of article.querySelectorAll(VERIFIED_LABEL)) {
      if (label.closest?.('article') === article) return label;
    }
    return null;
  },

  getSocialContext(article) {
    if (!article) return null;
    const cell = article.closest?.('li[data-index]');
    return cell?.querySelector?.('[data-testid="socialContext"]') || article.querySelector('[data-testid="socialContext"]') || null;
  },

  isPromotedArticle(article) {
    if (!article) return false;
    if (article.querySelector(`svg path[d^="${AD_ICON_PATH_PREFIX}"]`)) return true;
    let examined = 0;
    for (const span of article.querySelectorAll('span')) {
      if (examined >= 250) break;
      examined += 1;
      if (span.firstElementChild || span.textContent.length > 20) continue;
      if (AD_LABELS.has(span.textContent.trim().toLowerCase()) && !span.closest(POST_TEXT)) return true;
    }
    return false;
  },

  getMenus(root) {
    const menus = [...root.querySelectorAll(MENU)];
    return menus.length ? menus : [...root.querySelectorAll('[role="menu"]')];
  },

  /** The ⋮ (menu) button of `article` itself, not of a post nested inside it. */
  getPostMenuTrigger(article) {
    if (!article) return null;
    for (const trigger of article.querySelectorAll('button[aria-haspopup="menu"]')) {
      if (trigger.closest?.('article') === article) return trigger;
    }
    return null;
  },

  isMenuOpen(trigger) {
    if (!trigger?.getAttribute) return false;
    return trigger.getAttribute('aria-expanded') === 'true' || trigger.getAttribute('aria-pressed') === 'true';
  },

  getMenuItemHost(menu) {
    const first =
      menu?.querySelector?.('[role="menuitem"][data-slot="xds-menu-item"]') || menu?.querySelector?.('[role="menuitem"]');
    return first?.parentElement || null;
  },

  getNav(root) {
    for (const nav of root.querySelectorAll('nav')) {
      // The legacy menu also has a Home row but lives inside the banner: that
      // column is the legacy profile's answer.
      if (nav.closest?.('header[role="banner"]')) continue;
      if (nav.querySelector?.('a[href="/home"]')) return nav;
    }
    return null;
  },

  getNavLogos(root) {
    if (!root?.querySelectorAll) return [];
    // The logo is an icon-only link home: a glyph and no label text. The Home
    // row also links to /home but carries its label, so the text tells them
    // apart. X keeps a second, hidden logo mounted for narrow windows and the
    // glyph's `data-icon` name changes between builds, so return every
    // candidate instead of picking one by icon name.
    return [...root.querySelectorAll('a[href="/home"]')].filter(
      (link) => link.querySelector?.('svg') && !(link.textContent || '').trim(),
    );
  },

  getNavItem(root, kind) {
    const nav = api.getNav(root) || root;
    if (kind === 'logo') return api.getNavLogos(root)[0] || null;
    if (kind === 'profile') {
      const avatar = [...nav.querySelectorAll('a[href]')].find((link) =>
        link.querySelector('img[src*="profile_images"]'),
      );
      if (avatar) return avatar;
      // The new nav row carries a glyph, not the avatar: match the account's handle.
      const handle = accountHandle(nav, root);
      if (!handle) return null;
      const href = `/${handle}`.toLowerCase();
      return (
        [...nav.querySelectorAll('a[href]')].find(
          (link) => (link.getAttribute('href') || '').replace(/\/$/, '').toLowerCase() === href,
        ) || null
      );
    }
    if (kind === 'account') return accountButton(nav, root);
    if (kind === 'more') {
      return (
        [...nav.querySelectorAll('button')].find((button) =>
          button.querySelector('svg[data-icon="icon-more-dots-hor-circle"]'),
        ) || null
      );
    }
    const href = NAV_HREFS[kind];
    if (!href) return null;
    const links = [...nav.querySelectorAll('a[href]')].filter((link) => matchesNavHref(link.getAttribute('href'), href));
    // `/home` is both the logo and the Home row: the row carries a text label.
    if (kind === 'home') return links.find((link) => link.querySelector('span')) || links[0] || null;
    if (links[0]) return links[0];
    // The Post button is not one of the nav rows on the modern build.
    if (kind === 'post' && nav !== root) {
      return [...root.querySelectorAll('a[href]')].find((link) => matchesNavHref(link.getAttribute('href'), href)) || null;
    }
    return null;
  },

  getNavTemplate(nav) {
    if (!nav) return null;
    const links = [...nav.querySelectorAll('a[href]')].filter(
      (link) => !link.hasAttribute('data-xp-ui') && link.querySelector('svg') && link.querySelector('span'),
    );
    const template =
      links.find((link) => {
        if (link.getAttribute('aria-current') === 'page') return false;
        const weight = navLabelWeight(link);
        return weight == null || weight < 600;
      }) ||
      links[0] ||
      null;
    if (!template) return null;
    // Before Settings when the menu has that row; otherwise before the trailing "More"
    // button, where X keeps the entries that open a sheet.
    const before =
      [...nav.querySelectorAll('a[href]')].find((link) => (link.getAttribute('href') || '').includes('/settings')) ||
      [...nav.querySelectorAll('button')].find((button) =>
        button.querySelector('svg[data-icon="icon-more-dots-hor-circle"]'),
      ) ||
      null;
    return { template, before: before || null };
  },

  getSidebar(root) {
    for (const aside of root.querySelectorAll('aside')) {
      if (aside.closest?.('[role="dialog"]')) continue;
      if (aside.querySelector('[data-who-to-follow], section, nav[aria-label]')) return aside;
    }
    // Fallback for a sidebar that is not an <aside> on the current build.
    const marker = root.querySelector?.('[data-who-to-follow]');
    return marker?.parentElement || null;
  },

  getSidebarBlock(node) {
    if (!node) return null;
    const sidebar = node.closest?.('aside');
    if (!sidebar) return null;
    const block = node.closest(SIDEBAR_BLOCK);
    // A card with no block of its own would resolve to the column itself: hiding one
    // module must never take the whole sidebar (search, trends, footer with it).
    if (!block || block === sidebar) return null;
    return sidebar.contains(block) ? block : null;
  },

  getSidebarCard(node, limit = 3) {
    if (!node) return null;
    const sidebar = node.closest?.('aside') || null;
    let card = node;
    for (let i = 0; i < limit; i += 1) {
      const parent = card.parentElement;
      if (!parent || parent === sidebar || parent.children.length !== 1) break;
      if (!sidebar?.contains(parent)) break;
      if (parent.querySelector('form[role="search"]') && !card.querySelector('form[role="search"]')) break;
      card = parent;
    }
    return card;
  },

  getUserCells(root) {
    return [...root.querySelectorAll('[data-who-to-follow]')];
  },

  getComposer(root) {
    return root.querySelector('main textarea[aria-label], main [role="textbox"]') || null;
  },

  getInlineComposer(root) {
    const field = api.getComposer(root);
    if (!field) return null;
    const form = field.closest?.('form');
    if (!form || form.closest?.('article, [role="dialog"]')) return null;
    // X wraps the feed composer in a bordered card whose only child is the form:
    // hide the card so no empty frame stays behind, and never a container of posts.
    const card = form.parentElement;
    return card && card.children?.length === 1 && card.firstElementChild === form && !card.querySelector?.('article')
      ? card
      : form;
  },

  getFeedTabs(root) {
    // The profile pages have their own tab list inside the identity header; the
    // "feed tabs" rules must not touch that header, so answer on the home
    // timeline only (`/home`, its Following tab and the bare root).
    const pathname = typeof location === 'undefined' ? '' : location.pathname;
    if (!isHomeTimeline(pathname)) return [];
    return [...root.querySelectorAll('main [role="tablist"]')].filter(
      (list) => !list.closest?.('[role="dialog"]'),
    );
  },

  getFeedTabsBlock(list) {
    if (!list) return null;
    const sticky = stickyAncestor(list, list.closest('main'));
    let block = list;
    if (sticky) {
      // Hide the block inside the floating wrapper, not the wrapper: it also
      // holds the profile identity on other pages and the "new posts" pill here.
      while (block.parentElement && block.parentElement !== sticky) block = block.parentElement;
    } else {
      for (let i = 0; i < 4; i += 1) {
        const parent = block.parentElement;
        if (!parent || parent.children.length !== 1) break;
        if (parent.querySelector('article') || parent.matches('li[data-index]')) break;
        block = parent;
      }
    }
    return block.querySelector('article, li[data-index]') ? null : block;
  },

  getArticleBody(root) {
    return root.querySelector(ARTICLE_BODY);
  },

  /** The article's title element (outside the body, inside a nearby ancestor). */
  getArticleTitle(body) {
    if (!body) return null;
    let scope = body;
    for (let depth = 0; depth < 6; depth += 1) {
      scope = scope.parentElement;
      if (!scope) return null;
      for (const candidate of scope.querySelectorAll(ARTICLE_TITLE)) {
        if (!body.contains(candidate) && !candidate.closest(`article, [${UI_ATTR}]`)) return candidate;
      }
    }
    return null;
  },

  getViewerLayer(root) {
    return root.querySelector(VIEWER_LAYER);
  },

  getViewerImages(root) {
    const layer = api.getViewerLayer(root);
    // Fall back to the marker of the media X has open, never to the whole page:
    // that would hand the feed's photos to the viewer.
    const scope = layer || root.querySelector('[data-active-media-holder]');
    if (!scope) return [];
    return [...scope.querySelectorAll('img[src*="pbs.twimg.com/media/"]')].filter(
      (img) => !img.closest(`[${UI_ATTR}]`),
    );
  },

  /** The photo stage: the nearest `object-contain` ancestor, else the viewport-sized one. */
  getViewerStage(img) {
    if (!img) return null;
    const layer = img.closest?.(VIEWER_LAYER) || null;
    for (let node = img.parentElement; node && node !== layer; node = node.parentElement) {
      if (node.classList?.contains('object-contain') || getComputedStyle(node).objectFit === 'contain') return node;
    }
    for (let node = img.parentElement; node && node !== layer; node = node.parentElement) {
      const rect = node.getBoundingClientRect();
      if (rect.width >= window.innerWidth * 0.95 && rect.height >= window.innerHeight * 0.95) return node;
    }
    return layer;
  },

  getPrimaryColumn(root) {
    const main = root.querySelector('main');
    if (!main) return null;
    // The legacy <main> wraps every column; its primary column is a descendant.
    // Answering with that row would resize the whole layout, so let the legacy
    // profile own it instead.
    if (main.querySelector?.('[data-testid="primaryColumn"]')) return null;
    return main;
  },

  /**
   * Page-level chrome goes between the sticky page header and the route
   * content. The header element itself owns its fixed height and backdrop, so
   * injected UI must be its next sibling, never a child.
   */
  getPageLeadSlot(root) {
    const column = api.getPrimaryColumn(root) || root;
    const header = column.querySelector(PAGE_HEADER);
    const row = header?.parentElement;
    if (!row) return undefined;
    return { row, before: header.nextElementSibling };
  },

  getSidebarColumn(root) {
    return api.getSidebar(root);
  },

  getLeftNav(root) {
    return api.getNav(root);
  },

  getOverlayRoots(root) {
    return overlayRoots(root);
  },

  /** The avatar column of the post itself (`self-stretch` row next to the text). */
  getAvatarColumn(article) {
    if (!article) return null;
    const avatar = api.getAuthorAvatar(article);
    if (!avatar) return null;
    let node = avatar;
    while (node.parentElement && node.parentElement !== article) {
      if (node.classList?.contains('self-stretch')) return node;
      node = node.parentElement;
    }
    return avatar.parentElement || avatar;
  },

  /**
   * Bars that may be a thread line: the empty spans / divs of the avatar column.
   * Geometry filtering (thin, on the avatar axis) stays with the caller.
   */
  getThreadLineCandidates(article) {
    const column = api.getAvatarColumn(article);
    if (!column) return [];
    return [...column.querySelectorAll('span, div')];
  },

  /**
   * X's own machine-translation bar for `article` (the post itself or a quote
   * card): the sibling of its text that carries a button labelled "Show original".
   */
  getNativeTranslateBar(article) {
    if (!article) return null;
    const text = article.matches?.(POST_TEXT) ? article : article.querySelector?.(POST_TEXT);
    if (!text) return null;
    const inQuote = api.getPostArticle(article) !== article;

    let node = text;
    for (let depth = 0; depth < 6 && node && article.contains?.(node); depth += 1) {
      const hit = nearbySibling(node, (sibling) => {
        if (sibling === text || sibling.contains?.(text)) return false;
        if (sibling.matches?.(POST_TEXT)) return false;
        if (!inQuote && sibling.matches?.(QUOTE_FRAME)) return false;
        // Stay in the text column — skip header chrome (Grok carries a translate glyph).
        if (sibling.querySelector?.('[data-post-avatar], button[aria-haspopup="menu"]')) return false;
        return isNativeTranslateChrome(sibling);
      });
      if (hit) return hit;
      if (node === article) break;
      node = node.parentElement;
    }
    return null;
  },

  hasNativeAutoTranslate(article) {
    return Boolean(api.getNativeTranslateBar(article));
  },
};

export default {
  id: 'modern',

  detect(root) {
    return Boolean(
      root.querySelector('[data-engagement-action]') ||
        root.querySelector('[data-slot^="xds-"]') ||
        root.querySelector('header[data-page-header]') ||
        root.querySelector('div[id^="urt:"]'),
    );
  },

  api,
  /**
   * Semantic color / font tokens of X's 2026 design system. The Appearance
   * skin writes over these instead of guessing atomic classes. Roles the
   * palette derives: backgrounds, foregrounds, brand and borders. `fontSans`
   * is used only when the user also applies the font to X.
   */
  tokens: {
    bgPrimary: '--x-bg-primary',
    bgSecondary: '--x-bg-secondary',
    bgTertiary: '--x-bg-tertiary',
    bgInputs: '--x-bg-inputs',
    bgModal: '--x-bg-modal',
    bgSheets: '--x-bg-sheets',
    fgPrimary: '--x-fg-primary',
    fgSecondary: '--x-fg-secondary',
    fgTertiary: '--x-fg-tertiary',
    fgBrand: '--x-fg-brand',
    fgOnBrand: '--x-fg-on-brand',
    btnBrand: '--x-btn-brand',
    btnBrandHover: '--x-btn-brand-hover',
    btnBrandPressed: '--x-btn-brand-pressed',
    borderNormal: '--x-border-normal',
    borderDivider: '--x-border-divider',
    fontSans: '--x-font-sans',
  },
  css: {
    article: 'article',
    cell: 'li[data-index]',
    // The rounded, hoverable block that *directly* holds the article. The post
    // page puts a `display: contents` wrapper between the cell and this block,
    // so `> div:has(article)` would select the unpainted wrapper there.
    postSurface:
      'li[data-index] div:has(> article):not([data-slot="embedded-tweet-frame"]):not([data-testid="quoteTweet"])',
    // The same block carries the card, so the gap moves it with margins (X re-measures).
    postGapMargin:
      'li[data-index] div:has(> article):not([data-slot="embedded-tweet-frame"]):not([data-testid="quoteTweet"])',
    // The post opened at `/status/<id>`: X renders it outside a timeline cell
    // (first directly under the column, then in a list). Quoted and embedded
    // posts inside it are not the opened post.
    focalPost:
      'article:not(li[data-index] article):not([data-testid="cellInnerDiv"] article):not([data-slot="embedded-tweet-frame"] article):not([data-testid="quoteTweet"] article)',
    focalPostSurface:
      'div:has(> article:not(li[data-index] article):not([data-testid="cellInnerDiv"] article):not([data-slot="embedded-tweet-frame"] article):not([data-testid="quoteTweet"] article))',
    tweetText: '[dir="auto"].whitespace-pre-wrap',
    actionReply: '[data-engagement-action="reply"]',
    actionGroup: '[role="group"]:has(> [data-engagement-action="reply"])',
    // Bare `main`, `aside` and `nav[aria-label]` also exist on the legacy build (the
    // legacy <main> wraps both columns), so each fragment excludes that markup.
    primaryColumn: 'main:not(:has([data-testid="primaryColumn"]))',
    // X caps the timeline inside the column with its own width variable, so
    // widening `main` alone leaves posts at the default 600px.
    contentCap: '[class*="x-timeline-max-width"]',
    // The grid that lays the column out beside the right column. The column is
    // a grid item, so a width set on `main` alone overflows the track X sized
    // from `--x-main-column-width` and paints over the right column; the width
    // rules resize the track instead. Legacy markup cannot match: its `<main>`
    // carries `role="main"` and wraps the columns, so only the modern column is
    // a direct child of this grid.
    contentRow: 'div:has(> main:not([role="main"]))',
    // The app frame that caps the whole layout at 1280px (600px column plus the
    // rail and right column). It is the third ancestor of the modern column; a
    // width rule grows it so the side columns keep their room.
    contentFrame: 'div:has(> div > div > main:not([role="main"]))',
    // No wrapper fragment: the modern column is the `main` element itself,
    // placed by a grid track. A rule that grew an element around it would take
    // the row's free space instead of widening the track, so the layout styles
    // resize the track (`contentRow`) and keep wrapper rules legacy-only.
    sidebarColumn: 'aside:not([data-testid="sidebarColumn"] *):not([role="dialog"] *)',
    leftNav: 'nav[aria-label]:has(a[href="/home"]):not(header[role="banner"] *)',
    avatar: '[data-post-avatar]',
    userCell: '[data-who-to-follow]',
    verified: '[data-icon*="verified"]',
    // Floating Grok and chat docks: each window holds its launcher and, when open,
    // its panel. Identified by icon, not the localized aria-label.
    grokDrawer: '[data-slot="xds-dock-window"]:has(svg[data-icon="icon-logo-grok"])',
    chatDrawer: '[data-slot="xds-dock-window"]:has(svg[data-icon="icon-chat"])',
    // The mini profile card X opens when a name or avatar is hovered: a Base UI
    // portal whose popup carries the profile's follower links (or, in a compact
    // variant without them, its banner). Menus and dialogs live in their own
    // portals and match neither marker.
    hoverCard:
      '[data-base-ui-portal]:has([data-base-ui-focusable] a[href$="/following"]), ' +
      '[data-base-ui-portal]:has([data-base-ui-focusable] img[src*="profile_banners"])',
    // The modern nav is the column itself, not a list inside a wrapper.
    navCenter: 'nav[aria-label]:has(a[href="/home"]):not([data-testid]):not(header[role="banner"] *)',
    // One trend in the sidebar trends module: the new build marks nothing, but each
    // trend links to its search query.
    trend: '[data-trend], a[href*="/search?q="]',
  },
};
