import { registerFeature } from '../../core/features.js';
import { t } from '../../i18n/index.js';
import { filterDefaults, filterFields } from './config.js';
import { navigate, scan, sync } from './engine.js';
import { isActive } from './filter.js';

/**
 * History filters: a filter card on `x.com/i/history` and `/i/history/likes`.
 * The engine owns the page, so there is no debounced work beyond the shared
 * `scan` hook that re-mounts the card when X re-renders the header.
 */
registerFeature({
  id: 'history',
  order: 36,
  fields: filterFields,
  tabs: [
    {
      id: 'history',
      titleKey: 'history.title',
      badge(draft) {
        const cfg = draft.history;
        if (!cfg?.enabled) return t('common.off');
        return isActive(cfg) ? t('history.badgeActive') : '';
      },
      sections: [
        {
          titleKey: 'history.sectionMain',
          descKey: 'history.sectionMainDesc',
          controls: [
            {
              type: 'switch',
              path: 'enabled',
              labelKey: 'history.enabled',
              hintKey: 'history.enabledHint',
            },
            { type: 'hint', textKey: 'history.tabHint' },
            {
              type: 'button',
              labelKey: 'history.reset',
              onClick(ctx) {
                Object.assign(ctx.section, filterDefaults());
                ctx.changed();
              },
            },
          ],
        },
      ],
    },
  ],

  apply(cfg) {
    sync(cfg);
  },

  scan() {
    scan();
  },

  navigate() {
    navigate();
  },
});
