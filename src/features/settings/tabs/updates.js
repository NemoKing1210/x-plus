import { REPO_URL, UPDATES_SEEN_KEY } from '../../../core/constants.js';
import { getValue, setValue } from '../../../core/storage.js';
import { getLocale, t } from '../../../i18n/index.js';
import { el } from '../../../utils/dom.js';
import { newestVersion, RELEASES, unseenReleases } from '../updates.js';

/**
 * Updates tab: the highlights of each release, newest first. Opening the tab
 * marks the newest release as seen, which clears the dot on the rail until a
 * newer release is added to the release list.
 */

/** GM storage is synchronous and this is read on every rail badge refresh. */
let seenCache = null;
const seenVersion = () => {
  seenCache ??= String(getValue(UPDATES_SEEN_KEY, '') || '');
  return seenCache;
};

/** `2026-11-22` → "22 Nov 2026" in the UI language; UTC keeps the day stable. */
function formatDate(date) {
  if (!date) return '';
  try {
    return new Intl.DateTimeFormat(getLocale(), {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
      year: 'numeric',
    }).format(new Date(`${date}T12:00:00Z`));
  } catch {
    return date;
  }
}

function releaseCard(release, { latest }) {
  const card = el('section', `xp-release${latest ? ' is-latest' : ''}`);

  const head = el('header', 'xp-release__head');
  head.appendChild(el('h4', 'xp-release__ver', `v${release.version}`));
  if (release.upcoming) {
    head.appendChild(el('span', 'xp-release__tag', t('updates.upcoming')));
  } else if (release.date) {
    const time = el('time', 'xp-release__date', formatDate(release.date));
    time.dateTime = release.date;
    head.appendChild(time);
  }

  const items = el('ul', 'xp-release__items');
  for (const key of release.items) items.appendChild(el('li', 'xp-release__item', t(key)));

  card.append(head, items);
  return card;
}

function render() {
  const root = el('div', 'xp-updates');
  root.appendChild(el('p', 'xp-updates__hint', t('updates.hint')));

  RELEASES.forEach((release, index) => {
    root.appendChild(releaseCard(release, { latest: index === 0 }));
  });

  const link = el('a', 'xp-updates__link', t('updates.changelog'));
  link.href = `${REPO_URL}/blob/main/CHANGELOG.md`;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  root.appendChild(link);

  // Reading the page counts as seeing every released version. The upcoming
  // block is deliberately not stored, so it still gets its dot when it ships.
  const newest = newestVersion();
  if (seenVersion() !== newest) {
    setValue(UPDATES_SEEN_KEY, newest);
    seenCache = newest;
  }
  return root;
}

export const updatesTab = {
  id: 'updates',
  titleKey: 'updates.title',
  /** Rail dot while a release newer than the last visit is listed. */
  navBadge: () => (unseenReleases(seenVersion()).length ? t('updates.new') : ''),
  render,
};
