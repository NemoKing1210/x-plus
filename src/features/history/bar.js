import { getLocale, t } from '../../i18n/index.js';
import { fmt } from '../../utils/format.js';
import { el } from '../../utils/dom.js';
import { icon } from '../../ui/icons.js';
import {
  CONTENT_KEYS,
  CONTENT_TYPES,
  DATE_KEYS,
  DATE_RANGES,
  LIMITS,
  MEDIA_KEYS,
  MEDIA_MODES,
  filterDefaults,
} from './config.js';
import { isActive } from './filter.js';

/**
 * The History filter card. It is built once and only its state is updated
 * afterwards, so typing in the search field keeps the caret and a chip press
 * repaints instantly. Labels are rebuilt when the interface language changes
 * (the engine drops the card and creates a fresh one).
 */

const SEARCH_DELAY_MS = 220;

function chipSet(values, keys, onPick, groupLabel) {
  const wrap = el('div', 'xp-history__chips');
  wrap.setAttribute('role', 'group');
  if (groupLabel) wrap.setAttribute('aria-label', groupLabel);
  const chips = new Map();
  for (const value of values) {
    const chip = el('button', 'xp-history__chip', t(keys[value]));
    chip.type = 'button';
    chip.setAttribute('aria-pressed', 'false');
    chip.addEventListener('click', () => onPick(value));
    chips.set(value, chip);
    wrap.appendChild(chip);
  }
  return { wrap, chips };
}

function fieldRow(labelText) {
  const row = el('div', 'xp-history__row');
  const label = el('span', 'xp-history__label', labelText);
  const field = el('div', 'xp-history__field');
  row.append(label, field);
  return { row, field };
}

function dateField(labelText, onChange) {
  const wrap = el('label', 'xp-history__date');
  wrap.appendChild(el('span', 'xp-history__date-label', labelText));
  const input = el('input', 'xp-history__date-input');
  input.type = 'date';
  input.addEventListener('change', () => onChange(input.value));
  wrap.appendChild(input);
  return { wrap, input };
}

export function createHistoryBar({ state, stats, onChange }) {
  let current = state;
  let searchTimer = 0;

  const root = el('div', 'xp-history');
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', t('history.barTitle'));

  const head = el('div', 'xp-history__head');
  const mark = el('span', 'xp-history__mark');
  mark.innerHTML = icon('filter');
  const title = el('span', 'xp-history__title', t('history.barTitle'));
  const count = el('span', 'xp-history__count');
  count.hidden = true;
  const spacer = el('span', 'xp-history__spacer');

  const reset = el('button', 'xp-history__reset', t('history.reset'));
  reset.type = 'button';
  reset.addEventListener('click', () => onChange(filterDefaults()));

  const toggle = el('button', 'xp-history__toggle');
  toggle.type = 'button';
  toggle.innerHTML = icon('chevronDown', 'xp-history__chevron');
  toggle.setAttribute('aria-controls', 'xp-history-body');
  toggle.addEventListener('click', () => onChange({ collapsed: !current.collapsed }));

  head.append(mark, title, count, spacer, reset, toggle);

  const body = el('div', 'xp-history__body');
  body.id = 'xp-history-body';

  const search = el('div', 'xp-history__search');
  const searchIcon = el('span', 'xp-history__search-icon');
  searchIcon.innerHTML = icon('search');
  const input = el('input', 'xp-history__search-input');
  input.type = 'search';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.maxLength = LIMITS.query;
  input.placeholder = t('history.searchPlaceholder');
  input.setAttribute('aria-label', t('history.searchPlaceholder'));
  input.setAttribute('enterkeyhint', 'search');
  const clear = el('button', 'xp-history__clear');
  clear.type = 'button';
  clear.hidden = true;
  clear.innerHTML = icon('close', 'xp-history__clear-icon');
  clear.setAttribute('aria-label', t('history.clearSearch'));
  clear.title = t('history.clearSearch');
  search.append(searchIcon, input, clear);

  const commitSearch = () => {
    clearTimeout(searchTimer);
    searchTimer = 0;
    const value = input.value.trim().slice(0, LIMITS.query);
    clear.hidden = !input.value;
    if (value !== current.query) onChange({ query: value });
  };
  input.addEventListener('input', () => {
    clear.hidden = !input.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(commitSearch, SEARCH_DELAY_MS);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    commitSearch();
  });
  input.addEventListener('blur', () => {
    if (searchTimer) commitSearch();
  });
  clear.addEventListener('click', () => {
    input.value = '';
    clear.hidden = true;
    commitSearch();
    input.focus();
  });

  const dateRow = fieldRow(t('history.date'));
  const dateChips = chipSet(
    DATE_RANGES,
    DATE_KEYS,
    (value) => onChange({ date: value }),
    t('history.date'),
  );
  const dates = el('div', 'xp-history__dates');
  const from = dateField(t('history.from'), (value) => onChange({ from: value }));
  const to = dateField(t('history.to'), (value) => onChange({ to: value }));
  dates.append(from.wrap, to.wrap);
  dateRow.field.append(dateChips.wrap, dates);

  const mediaRow = fieldRow(t('history.media'));
  const mediaChips = chipSet(
    MEDIA_MODES,
    MEDIA_KEYS,
    (value) => onChange({ media: value }),
    t('history.media'),
  );
  mediaRow.field.appendChild(mediaChips.wrap);

  const containsRow = fieldRow(t('history.contains'));
  const containsChips = chipSet(
    CONTENT_TYPES,
    CONTENT_KEYS,
    (value) => onChange({ [value]: !current[value] }),
    t('history.contains'),
  );
  containsRow.field.appendChild(containsChips.wrap);

  const empty = el('p', 'xp-history__empty', t('history.empty'));
  empty.hidden = true;
  empty.setAttribute('role', 'status');

  body.append(search, dateRow.row, mediaRow.row, containsRow.row, empty);
  root.append(head, body);

  function updateChips(chips, isActiveValue) {
    for (const [value, chip] of chips) {
      chip.setAttribute('aria-pressed', String(Boolean(isActiveValue(value))));
    }
  }

  const api = {
    root,
    locale: getLocale(),
    update(nextState, nextStats) {
      current = nextState;

      updateChips(dateChips.chips, (value) => nextState.date === value);
      updateChips(mediaChips.chips, (value) => nextState.media === value);
      updateChips(containsChips.chips, (value) => nextState[value] === true);
      dates.hidden = nextState.date !== 'custom';

      if (document.activeElement !== from.input) from.input.value = nextState.from;
      if (document.activeElement !== to.input) to.input.value = nextState.to;

      if (document.activeElement !== input) {
        input.value = nextState.query;
        clear.hidden = !nextState.query;
      } else {
        clear.hidden = !input.value;
      }

      const active = isActive(nextState);
      reset.disabled = !active;
      body.hidden = nextState.collapsed;
      root.classList.toggle('is-collapsed', nextState.collapsed);
      toggle.setAttribute('aria-expanded', String(!nextState.collapsed));
      const toggleLabel = t(nextState.collapsed ? 'history.expand' : 'history.collapse');
      toggle.setAttribute('aria-label', toggleLabel);
      toggle.title = toggleLabel;

      const showCount = active && nextStats.total > 0;
      count.hidden = !showCount;
      if (showCount) {
        const text = fmt(t('history.count'), {
          shown: nextStats.shown,
          total: nextStats.total,
        });
        if (count.textContent !== text) count.textContent = text;
      }
      empty.hidden = !(active && nextStats.total > 0 && nextStats.shown === 0);
    },
    destroy() {
      clearTimeout(searchTimer);
      root.remove();
    },
  };

  api.update(state, stats);
  return api;
}
