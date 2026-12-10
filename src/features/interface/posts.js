import { POST_PAGE_ATTR } from '../../core/constants.js';
import { cssFor } from '../../core/compat/index.js';
import { field } from '../../core/schema.js';

/**
 * Post appearance: cards, spacing, inner padding, text size and avatar shape.
 * Everything is plain CSS generated from the `postView` settings record, so
 * toggling an option only rewrites the stylesheet (see engine.js).
 *
 * The rules cover two renderings of a post: the timeline, where X wraps it in a
 * cell, and the post opened at `/status/<id>`, which X renders outside the cell
 * (first directly under the column, then in a list) — the reason the opened
 * post needs its own route-scoped selectors.
 */

export const CARD_STYLES = ['outline', 'filled', 'shadow'];
export const AVATAR_SHAPES = ['default', 'rounded', 'square'];

export const POST_VIEW_FIELDS = {
  cards: field.bool(false),
  cardStyle: field.enum(CARD_STYLES, 'outline'),
  cardRadius: field.int(16, { min: 0, max: 32 }),
  cardOpacity: field.int(100, { min: 0, max: 100 }),
  gap: field.int(0, { min: 0, max: 48 }),
  padding: field.int(0, { min: 0, max: 32 }),
  hideDividers: field.bool(false),
  hideFeedBorder: field.bool(false),
  hideAvatars: field.bool(false),
  textScale: field.int(100, { min: 80, max: 160 }),
  avatarShape: field.enum(AVATAR_SHAPES, 'default'),
};

/** Set on <html> while the settings dialog previews a draft: the live rules step aside. */
export const POSTS_PEEK_ATTR = 'data-xp-peek-posts';

const column = cssFor('primaryColumn');
const cell = `${column} ${cssFor('cell')}`;
const article = `${cell} ${cssFor('article')}`;
const avatar = cssFor('avatar');
// X's rounded, hoverable block around the post: the article on the legacy build, the
// cell's inner <div> on the modern one. Cards belong here, not on the article inside it.
const surfaceFragment = cssFor('postSurface');
const surface = surfaceFragment ? `${column} ${surfaceFragment}` : '';
// The post opened at `/status/<id>` is rendered outside a timeline cell, so it
// has its own article / surface fragments (set on <html data-xp-post-page>).
const focalFragment = cssFor('focalPost');
const focalSurfaceFragment = cssFor('focalPostSurface');
const focal = focalFragment ? `${column} ${focalFragment}` : '';
const focalSurface = focalSurfaceFragment ? `${column} ${focalSurfaceFragment}` : '';
// The gap must stay outside the card: the legacy wrapper is padded, while the modern
// surface *is* the card, so it moves outward with margins that X re-measures.
const gapPad = cssFor('postGapPad');
const gapMargin = cssFor('postGapMargin');
const gapPadTarget = gapPad ? `${column} ${gapPad}` : '';
const gapMarginTarget = gapMargin ? `${column} ${gapMargin}` : '';

const CARD_SURFACE = {
  outline: 'border:1px solid var(--xp-border)!important;box-shadow:none!important',
  filled: 'border:1px solid transparent!important;background-color:var(--xp-elevated)!important;box-shadow:none!important',
  shadow: 'border:1px solid transparent!important;background-color:var(--xp-surface)!important;box-shadow:var(--xp-shadow)!important',
};

const AVATAR_RADIUS = { rounded: '22%', square: '0' };

/**
 * Stylesheet for the given `postView` settings.
 * @param {typeof POST_VIEW_FIELDS extends infer F ? Record<keyof F, any> : never} cfg
 * @param {boolean} [peek] - previewing a draft: ignore the live rules instead of yielding to the preview
 */
export function postsCss(cfg, peek = false) {
  if (!cfg) return '';
  // The live stylesheet yields while a preview is running; the preview itself always applies.
  const scope = peek ? 'html' : `html:not([${POSTS_PEEK_ATTR}])`;
  // The opened post has no timeline cell: its rules are route-scoped, and the
  // marker is set before X paints the route (document-start / History API).
  const pageScope = `${scope}[${POST_PAGE_ATTR}]`;
  const focus = focal ? `${pageScope} ${focal}` : '';
  const focusSurface = focalSurface ? `${pageScope} ${focalSurface}` : '';
  const css = [];

  if (cfg.hideFeedBorder) {
    css.push(`${scope} ${column}{border-left-width:0!important;border-right-width:0!important}`);
    // X's empty 1px strip above the feed, which reads as a top border. Only the legacy
    // profile knows it; without a fragment nothing is emitted (an empty factory would turn
    // the selector into `:empty` and hide every empty element).
    const strip = cssFor('feedEdgeStrip');
    if (strip) css.push(`${scope} ${strip}:empty{display:none!important}`);
  }

  if (cfg.cards) {
    css.push(
      `${scope} ${cell}{padding-left:8px!important;padding-right:8px!important}`,
      // Drop X's own separator line: the card border replaces it.
      `${scope} ${cell} > div,${scope} ${cell} > div > div{border-bottom-width:0!important}`,
    );
    if (focusSurface) {
      // Keep the card inset from the column edge even before X settles the post
      // into a cell: the cell's 8px padding replaces these margins then.
      css.push(`${focusSurface}{margin-left:8px!important;margin-right:8px!important}`);
    }
    const card = `${CARD_SURFACE[cfg.cardStyle] || CARD_SURFACE.outline};border-radius:${cfg.cardRadius}px!important;overflow:hidden`;
    if (surface) css.push(`${scope} ${surface}{${card}}`);
    if (focusSurface) css.push(`${focusSurface}{${card}}`);
    if (cfg.cardStyle === 'filled' && cfg.cardOpacity < 100) {
      const tint = `background-color:color-mix(in srgb,var(--xp-elevated) ${cfg.cardOpacity}%,transparent)!important`;
      if (surface) css.push(`${scope} ${surface}{${tint}}`);
      if (focusSurface) css.push(`${focusSurface}{${tint}}`);
    }
  } else if (cfg.hideDividers) {
    const targets = [
      `${scope} ${cell} > div`,
      `${scope} ${cell} > div > div`,
      `${scope} ${article}`,
      focus,
    ].filter(Boolean);
    css.push(`${targets.join(',')}{border-bottom-width:0!important}`);
  }

  // Padding goes on the wrapper right around the post (inside the cell): X measures cell
  // heights, so the list stays consistent. The cell itself is a fixed-position slot.
  if (cfg.gap > 0) {
    const half = cfg.gap / 2;
    if (gapPadTarget) {
      css.push(
        `${scope} ${gapPadTarget}{padding-top:${half}px!important;padding-bottom:${half}px!important;box-sizing:content-box!important}`,
      );
    }
    const marginTargets = [gapMarginTarget ? `${scope} ${gapMarginTarget}` : '', focusSurface].filter(Boolean);
    for (const target of marginTargets) {
      css.push(`${target}{margin-top:${half}px!important;margin-bottom:${half}px!important}`);
    }
  }
  if (cfg.padding > 0) {
    css.push(`${scope} ${article} > div{padding:${cfg.padding}px!important}`);
    if (focus) css.push(`${focus} > div{padding:${cfg.padding}px!important}`);
  }
  if (cfg.textScale !== 100) {
    const zoom = `zoom:${cfg.textScale / 100}`;
    css.push(`${scope} ${article} ${cssFor('tweetText')}{${zoom}}`);
    if (focus) css.push(`${focus} ${cssFor('tweetText')}{${zoom}}`);
  }
  if (AVATAR_RADIUS[cfg.avatarShape] != null) {
    const radius = AVATAR_RADIUS[cfg.avatarShape];
    css.push(
      `${scope} ${article} ${avatar},${scope} ${article} ${avatar} *{border-radius:${radius}!important}`,
    );
    if (focus) css.push(`${focus} ${avatar},${focus} ${avatar} *{border-radius:${radius}!important}`);
  }
  return css.join('\n');
}
