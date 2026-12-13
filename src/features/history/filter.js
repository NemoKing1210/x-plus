import {
  ATTACHMENT_KIND,
  CONTENT_TYPES,
  DATE_RANGES,
  LIMITS,
  MEDIA_MODES,
  isIsoDate,
} from './config.js';

/**
 * Pure History-filter logic: no DOM, no settings, no i18n.
 *
 * X's modern page has no `<time>` element, so a post's date comes from its
 * status id. A Twitter status id is a snowflake: the top 41 bits are
 * milliseconds since the 2010-11-04 epoch. Pre-snowflake ids (before 2010) do
 * not encode a date and are reported as unknown rather than guessed.
 */

const STATUS_RE = /\/status\/(\d+)/;
const HISTORY_ROUTE_RE = /^\/i\/history(?:\/|$)/;
const SNOWFLAKE_EPOCH = 1288834974657;
const SNOWFLAKE_SHIFT = 4194304; // 2^22
/** Earlier ids are the sequential pre-2010 scheme, not snowflakes. */
const MIN_SNOWFLAKE_ID = 1e13;
const MAX_SNOWFLAKE_ID = 1e19;
const MIN_TIMESTAMP = Date.UTC(2010, 10, 4);
const MAX_TIMESTAMP = Date.UTC(2100, 0, 1);
/** A status cannot be created in the future beyond ordinary clock skew. */
const MAX_FUTURE_MS = 24 * 60 * 60 * 1000;

/** Whether `pathname` is one of the two History timelines. */
export function isHistoryPage(pathname = typeof location === 'undefined' ? '' : location.pathname) {
  return HISTORY_ROUTE_RE.test(pathname || '');
}

/** Post id from a `/…/status/<id>` permalink, or `''`. */
export function statusIdFromHref(href) {
  const match = STATUS_RE.exec(String(href || ''));
  return match ? match[1] : '';
}

/**
 * Creation time (ms since the Unix epoch) of a status id, or `null` when the
 * id is not a snowflake. `Number` loses a few units of precision on a 19-digit
 * id, which is far below a millisecond after the shift — the shift is a plain
 * division, never a bitwise operator (which would truncate to 32 bits).
 */
export function statusTimestamp(id, now = Date.now()) {
  const text = String(id ?? '');
  if (!/^\d{1,20}$/.test(text)) return null;
  const numeric = Number(text);
  if (!Number.isFinite(numeric) || numeric < MIN_SNOWFLAKE_ID || numeric > MAX_SNOWFLAKE_ID) {
    return null;
  }
  const ms = Math.floor(numeric / SNOWFLAKE_SHIFT) + SNOWFLAKE_EPOCH;
  if (ms < MIN_TIMESTAMP || ms > MAX_TIMESTAMP) return null;
  if (Number.isFinite(now) && ms > now + MAX_FUTURE_MS) return null;
  return ms;
}

/**
 * Creation time of the post a permalink points at. The legacy build renders a
 * real `<time datetime>`; the modern one does not, so its id is decoded. A
 * repost links to the original post, so filtering is by the original's date.
 */
export function linkTimestamp(link, now = Date.now()) {
  const datetime = link?.querySelector?.('time[datetime]')?.getAttribute?.('datetime');
  if (datetime) {
    const parsed = Date.parse(datetime);
    if (Number.isFinite(parsed)) return parsed;
  }
  return statusTimestamp(statusIdFromHref(link?.getAttribute?.('href')), now);
}

/** A strict local calendar date from `YYYY-MM-DD` (Feb 30 and friends are null). */
export function parseIsoDate(value) {
  const text = String(value || '').trim();
  if (!isIsoDate(text)) return null;
  const [year, month, day] = text.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

const startOfDay = (year, month, day) => new Date(year, month, day).getTime();

/**
 * The inclusive start / exclusive end of a preset or custom local-day range.
 * `null` on either side means unbounded.
 */
export function dateWindow(state, now = new Date()) {
  const base = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(base.getTime())) return { from: null, to: null };
  const year = base.getFullYear();
  const month = base.getMonth();
  const day = base.getDate();
  const today = startOfDay(year, month, day);
  const tomorrow = startOfDay(year, month, day + 1);

  switch (state?.date) {
    case 'today':
      return { from: today, to: tomorrow };
    case '7':
      return { from: startOfDay(year, month, day - 6), to: tomorrow };
    case '30':
      return { from: startOfDay(year, month, day - 29), to: tomorrow };
    case '90':
      return { from: startOfDay(year, month, day - 89), to: tomorrow };
    case 'year':
      return { from: startOfDay(year, 0, 1), to: startOfDay(year + 1, 0, 1) };
    case 'custom': {
      let from = parseIsoDate(state.from);
      let to = parseIsoDate(state.to);
      // Both bounds are inclusive local days. Picking them in the opposite
      // order describes the same range, so swap instead of hiding everything.
      if (from && to && from.getTime() > to.getTime()) [from, to] = [to, from];
      return {
        from: from ? from.getTime() : null,
        to: to ? startOfDay(to.getFullYear(), to.getMonth(), to.getDate() + 1) : null,
      };
    }
    default:
      return { from: null, to: null };
  }
}

/** Settings → a complete state with valid enums and dates. */
export function normalizeState(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const date = DATE_RANGES.includes(source.date) ? source.date : 'any';
  const media = MEDIA_MODES.includes(source.media) ? source.media : 'any';
  const cleanDate = (value) => (parseIsoDate(value) ? String(value).trim() : '');
  return {
    enabled: source.enabled !== false,
    collapsed: source.collapsed === true,
    date,
    from: cleanDate(source.from),
    to: cleanDate(source.to),
    media,
    links: source.links === true,
    polls: source.polls === true,
    quotes: source.quotes === true,
    articles: source.articles === true,
    query: String(source.query ?? '').trim().slice(0, LIMITS.query),
  };
}

/**
 * Whether the state narrows the list at all (collapsed / enabled are UI state).
 * A custom date range counts only when it has at least one valid bound; the
 * bare "Custom" chip alone must not start an observer pass over every post.
 */
export function isActive(state) {
  if (!state) return false;
  if (state.date === 'custom') {
    if (parseIsoDate(state.from) || parseIsoDate(state.to)) return true;
  } else if (state.date && state.date !== 'any') {
    return true;
  }
  if (state.media && state.media !== 'any') return true;
  if (CONTENT_TYPES.some((name) => state[name] === true)) return true;
  return String(state.query || '').trim() !== '';
}

/** A value-only signature: the engine skips a full re-pass when it is unchanged. */
export function stateSignature(state) {
  return JSON.stringify([
    state.date,
    state.from,
    state.to,
    state.media,
    state.links,
    state.polls,
    state.quotes,
    state.articles,
    state.query,
  ]);
}

/** Precompute the date window, media mode, attachment kinds and query terms. */
export function compileState(state, now = new Date()) {
  const { from, to } = dateWindow(state, now);
  const attachments = new Set(
    CONTENT_TYPES.filter((name) => state[name] === true).map((name) => ATTACHMENT_KIND[name]),
  );
  const terms = String(state.query || '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 12);
  return { from, to, media: state.media, attachments, terms };
}

/** Whether one post's facts pass the compiled filter. */
export function matchesFacts(facts, compiled) {
  if (!facts || !compiled) return false;

  if (compiled.from != null || compiled.to != null) {
    const timestamp = facts.timestamp;
    if (timestamp == null) return false;
    if (compiled.from != null && timestamp < compiled.from) return false;
    if (compiled.to != null && timestamp >= compiled.to) return false;
  }

  if (compiled.media !== 'any') {
    const media = facts.media instanceof Set ? facts.media : new Set();
    if (compiled.media === 'none') {
      if (media.size) return false;
    } else if (compiled.media === 'media') {
      if (!media.size) return false;
    } else if (!media.has(compiled.media)) {
      return false;
    }
  }

  if (compiled.attachments.size) {
    let hit = false;
    for (const kind of compiled.attachments) {
      if (facts.attachments?.has?.(kind)) {
        hit = true;
        break;
      }
    }
    if (!hit) return false;
  }

  if (compiled.terms.length) {
    const haystack = `${facts.text || ''} ${(facts.authorName || '').toLowerCase()} @${facts.handle || ''}`;
    for (const term of compiled.terms) {
      if (!haystack.includes(term)) return false;
    }
  }

  return true;
}
