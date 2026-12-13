import test from 'node:test';
import assert from 'node:assert/strict';
import { filterDefaults } from '../src/features/history/config.js';
import {
  compileState,
  dateWindow,
  isActive,
  isHistoryPage,
  linkTimestamp,
  matchesFacts,
  normalizeState,
  parseIsoDate,
  statusIdFromHref,
  statusTimestamp,
} from '../src/features/history/filter.js';

/** Local calendar midnight, so the tests pass in every timezone. */
const day = (year, month, date) => new Date(year, month, date).getTime();
/** A snowflake id created at `ms`. */
const idAt = (ms) => String((BigInt(ms) - 1288834974657n) << 22n);

test('isHistoryPage matches the two History routes only', () => {
  assert.equal(isHistoryPage('/i/history'), true);
  assert.equal(isHistoryPage('/i/history/'), true);
  assert.equal(isHistoryPage('/i/history/likes'), true);
  assert.equal(isHistoryPage('/i/history/likes/'), true);
  assert.equal(isHistoryPage('/i/historyfoo'), false);
  assert.equal(isHistoryPage('/home'), false);
  assert.equal(isHistoryPage('/jack/status/20'), false);
  assert.equal(isHistoryPage(''), false);
});

test('statusIdFromHref reads the permalink id', () => {
  assert.equal(statusIdFromHref('/jack/status/20'), '20');
  assert.equal(statusIdFromHref('https://x.com/nasa/status/123456/photo/1'), '123456');
  assert.equal(statusIdFromHref('/jack'), '');
  assert.equal(statusIdFromHref(null), '');
});

test('statusTimestamp decodes a snowflake exactly', () => {
  const now = Date.UTC(2026, 11, 12);
  assert.equal(
    statusTimestamp('2128420609738874947', now),
    Date.UTC(2026, 11, 3, 9, 26, 32, 161),
  );
});

test('statusTimestamp rejects pre-snowflake and malformed ids', () => {
  assert.equal(statusTimestamp('20'), null);
  assert.equal(statusTimestamp('2'), null);
  assert.equal(statusTimestamp('123456'), null);
  assert.equal(statusTimestamp('9999999999999'), null);
  assert.equal(statusTimestamp('not-a-number'), null);
  assert.equal(statusTimestamp(''), null);
  assert.equal(statusTimestamp(null), null);
});

test('statusTimestamp rejects ids dated in the future', () => {
  const now = Date.UTC(2026, 11, 12);
  assert.equal(statusTimestamp(idAt(now + 3 * 24 * 60 * 60 * 1000), now), null);
  assert.notEqual(statusTimestamp(idAt(now - 60 * 1000), now), null);
});

test('linkTimestamp prefers the legacy <time datetime>', () => {
  const link = {
    getAttribute: () => '/jack/status/20',
    querySelector: () => ({ getAttribute: () => '2006-03-21T20:50:14.000Z' }),
  };
  assert.equal(linkTimestamp(link), Date.parse('2006-03-21T20:50:14.000Z'));
});

test('linkTimestamp falls back to the status id', () => {
  const link = { getAttribute: () => '/jack/status/2128420609738874947', querySelector: () => null };
  assert.equal(linkTimestamp(link, Date.UTC(2026, 11, 12)), Date.UTC(2026, 11, 3, 9, 26, 32, 161));
  assert.equal(linkTimestamp(null), null);
});

test('parseIsoDate rejects impossible calendar days', () => {
  assert.ok(parseIsoDate('2026-12-01'));
  assert.equal(parseIsoDate('2026-02-30'), null);
  assert.equal(parseIsoDate('2026-13-01'), null);
  assert.equal(parseIsoDate('01.12.2026'), null);
  assert.equal(parseIsoDate(''), null);
});

test('dateWindow uses inclusive local calendar days', () => {
  const now = new Date(2026, 11, 12, 15, 30);
  assert.deepEqual(dateWindow({ date: 'today' }, now), {
    from: day(2026, 11, 12),
    to: day(2026, 11, 13),
  });
  assert.deepEqual(dateWindow({ date: '7' }, now), {
    from: day(2026, 11, 6),
    to: day(2026, 11, 13),
  });
  assert.deepEqual(dateWindow({ date: '30' }, now), {
    from: day(2026, 11, 12 - 29),
    to: day(2026, 11, 13),
  });
  assert.deepEqual(dateWindow({ date: 'year' }, now), {
    from: day(2026, 0, 1),
    to: day(2027, 0, 1),
  });
  assert.deepEqual(dateWindow({ date: 'any' }, now), { from: null, to: null });
});

test('dateWindow reads a custom range and swaps inverted bounds', () => {
  const now = new Date(2026, 11, 12, 15, 30);
  const expected = { from: day(2026, 11, 1), to: day(2026, 11, 4) };
  assert.deepEqual(dateWindow({ date: 'custom', from: '2026-12-01', to: '2026-12-03' }, now), expected);
  assert.deepEqual(dateWindow({ date: 'custom', from: '2026-12-03', to: '2026-12-01' }, now), expected);
  assert.deepEqual(dateWindow({ date: 'custom', from: '', to: '2026-12-03' }, now), {
    from: null,
    to: day(2026, 11, 4),
  });
  assert.deepEqual(dateWindow({ date: 'custom', from: '2026-12-01', to: '' }, now), {
    from: day(2026, 11, 1),
    to: null,
  });
  assert.deepEqual(dateWindow({ date: 'custom', from: '', to: '' }, now), { from: null, to: null });
});

test('normalizeState drops invalid values and trims the query', () => {
  const state = normalizeState({
    enabled: 'yes',
    collapsed: 1,
    date: 'nope',
    media: 'video',
    from: '2026-13-01',
    to: '2026-12-20',
    links: 1,
    query: '  hello  ',
  });
  assert.equal(state.enabled, true);
  assert.equal(state.collapsed, false);
  assert.equal(state.date, 'any');
  assert.equal(state.media, 'video');
  assert.equal(state.from, '');
  assert.equal(state.to, '2026-12-20');
  assert.equal(state.links, false);
  assert.equal(state.query, 'hello');
});

test('isActive ignores a bare custom range and UI-only changes', () => {
  assert.equal(isActive(filterDefaults()), false);
  assert.equal(isActive({ ...filterDefaults(), collapsed: true }), false);
  assert.equal(isActive({ ...filterDefaults(), date: 'today' }), true);
  assert.equal(isActive({ ...filterDefaults(), date: 'custom' }), false);
  assert.equal(isActive({ ...filterDefaults(), date: 'custom', from: '2026-12-01' }), true);
  assert.equal(isActive({ ...filterDefaults(), date: 'custom', from: '2026-13-01' }), false);
  assert.equal(isActive({ ...filterDefaults(), media: 'none' }), true);
  assert.equal(isActive({ ...filterDefaults(), quotes: true }), true);
  assert.equal(isActive({ ...filterDefaults(), query: '   ' }), false);
  assert.equal(isActive({ ...filterDefaults(), query: 'x' }), true);
});

const baseFacts = (over = {}) => ({
  text: 'hello world',
  authorName: 'Jack',
  handle: 'jack',
  media: new Set(),
  attachments: new Set(),
  timestamp: Date.UTC(2026, 11, 12, 8),
  ...over,
});

test('matchesFacts filters by media mode', () => {
  const now = new Date(2026, 11, 12, 12);
  const photo = compileState({ ...filterDefaults(), media: 'photo' }, now);
  assert.equal(matchesFacts(baseFacts({ media: new Set(['photo']) }), photo), true);
  assert.equal(matchesFacts(baseFacts({ media: new Set(['video']) }), photo), false);

  const media = compileState({ ...filterDefaults(), media: 'media' }, now);
  assert.equal(matchesFacts(baseFacts({ media: new Set(['video']) }), media), true);
  assert.equal(matchesFacts(baseFacts(), media), false);

  const none = compileState({ ...filterDefaults(), media: 'none' }, now);
  assert.equal(matchesFacts(baseFacts(), none), true);
  assert.equal(matchesFacts(baseFacts({ media: new Set(['photo']) }), none), false);
});

test('matchesFacts treats selected attachments as "any of"', () => {
  const now = new Date(2026, 11, 12, 12);
  const compiled = compileState({ ...filterDefaults(), links: true, polls: true }, now);
  assert.equal(matchesFacts(baseFacts({ attachments: new Set(['link']) }), compiled), true);
  assert.equal(matchesFacts(baseFacts({ attachments: new Set(['poll']) }), compiled), true);
  assert.equal(matchesFacts(baseFacts({ attachments: new Set(['quote']) }), compiled), false);
  assert.equal(matchesFacts(baseFacts(), compiled), false);
});

test('matchesFacts requires every query term in text, author or handle', () => {
  const now = new Date(2026, 11, 12, 12);
  const compiled = compileState({ ...filterDefaults(), query: 'hello @jack' }, now);
  assert.equal(matchesFacts(baseFacts(), compiled), true);
  assert.equal(matchesFacts(baseFacts({ handle: 'other' }), compiled), false);

  const missing = compileState({ ...filterDefaults(), query: 'hello nope' }, now);
  assert.equal(matchesFacts(baseFacts(), missing), false);

  const author = compileState({ ...filterDefaults(), query: 'JACK' }, now);
  assert.equal(matchesFacts(baseFacts(), author), true);
});

test('matchesFacts applies the date window and hides unknown dates', () => {
  const now = new Date(2026, 11, 12, 12);
  const today = compileState({ ...filterDefaults(), date: 'today' }, now);
  assert.equal(matchesFacts(baseFacts(), today), true);
  assert.equal(matchesFacts(baseFacts({ timestamp: day(2026, 11, 11) }), today), false);
  assert.equal(matchesFacts(baseFacts({ timestamp: null }), today), false);

  const range = compileState(
    { ...filterDefaults(), date: 'custom', from: '2026-12-01', to: '2026-12-03' },
    now,
  );
  assert.equal(matchesFacts(baseFacts({ timestamp: day(2026, 11, 1) }), range), true);
  assert.equal(matchesFacts(baseFacts({ timestamp: day(2026, 11, 3) }), range), true);
  assert.equal(matchesFacts(baseFacts({ timestamp: day(2026, 11, 4) }), range), false);
  assert.equal(matchesFacts(baseFacts({ timestamp: null }), range), false);
});
