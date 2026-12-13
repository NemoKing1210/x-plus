import { field } from '../../core/schema.js';

/**
 * The History filter: its schema, option catalog and i18n key maps. The same
 * lists drive the bar, the matcher and validation, so a value can never be
 * offered by the UI without the engine knowing what it means.
 */

export const LIMITS = Object.freeze({ query: 100 });

/** Post-date windows. `custom` reads the `from` / `to` calendar dates. */
export const DATE_RANGES = Object.freeze(['any', 'today', '7', '30', '90', 'year', 'custom']);

/** `media` means "a photo or a video"; `none` means neither. */
export const MEDIA_MODES = Object.freeze(['any', 'photo', 'video', 'media', 'none']);

/** Attachment kinds the "Contains" row can require (any selected one matches). */
export const CONTENT_TYPES = Object.freeze(['links', 'polls', 'quotes', 'articles']);

/** The attachment fact each content toggle requires. */
export const ATTACHMENT_KIND = Object.freeze({
  links: 'link',
  polls: 'poll',
  quotes: 'quote',
  articles: 'article',
});

export const DATE_KEYS = Object.freeze({
  any: 'history.range.any',
  today: 'history.range.today',
  7: 'history.range.7',
  30: 'history.range.30',
  90: 'history.range.90',
  year: 'history.range.year',
  custom: 'history.range.custom',
});

export const MEDIA_KEYS = Object.freeze({
  any: 'history.media.any',
  photo: 'history.media.photo',
  video: 'history.media.video',
  media: 'history.media.media',
  none: 'history.media.none',
});

export const CONTENT_KEYS = Object.freeze({
  links: 'history.contains.links',
  polls: 'history.contains.polls',
  quotes: 'history.contains.quotes',
  articles: 'history.contains.articles',
});

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const filterFields = {
  enabled: field.bool(true),
  /** The bar keeps its collapsed state between visits. */
  collapsed: field.bool(false),
  date: field.enum(DATE_RANGES, 'any'),
  /** `YYYY-MM-DD`, used only by the custom range; validated at compile time. */
  from: field.text('', { max: 10 }),
  to: field.text('', { max: 10 }),
  media: field.enum(MEDIA_MODES, 'any'),
  links: field.bool(false),
  polls: field.bool(false),
  quotes: field.bool(false),
  articles: field.bool(false),
  query: field.text('', { max: LIMITS.query }),
};

/** A fresh, inactive filter (the settings tab and the bar's Reset use it). */
export function filterDefaults() {
  return {
    date: 'any',
    from: '',
    to: '',
    media: 'any',
    links: false,
    polls: false,
    quotes: false,
    articles: false,
    query: '',
  };
}

/** A calendar date string in `YYYY-MM-DD` form (`from` / `to` validation). */
export function isIsoDate(value) {
  return ISO_DATE_RE.test(String(value || '').trim());
}
