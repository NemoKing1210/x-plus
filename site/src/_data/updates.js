import { RELEASES } from '../../../src/features/settings/updates.js';
import { TRANSLATIONS } from '../../../src/i18n/locales/index.js';

/**
 * The Updates page on the site reads the same release list the settings tab
 * uses, so a highlight is written once. Only the translated strings are
 * prepared here; the template formats the date and exposes it in a
 * `<time datetime>`, so the browser shows the reader's own date format.
 */
export default Object.fromEntries(
  Object.entries(TRANSLATIONS).map(([locale, strings]) => {
    const text = (key) => strings[key] ?? TRANSLATIONS.en[key] ?? key;
    return [
      locale,
      {
        title: text('updates.title'),
        hint: text('updates.hint'),
        upcoming: text('updates.upcoming'),
        changelog: text('updates.changelog'),
        releases: RELEASES.map((release, index) => ({
          version: release.version,
          upcoming: Boolean(release.upcoming),
          date: release.date || '',
          latest: index === 0,
          items: release.items.map(text),
        })),
      },
    ];
  }),
);
