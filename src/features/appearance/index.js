import { on } from '../../core/bus.js';
import { getGeneration } from '../../core/compat/index.js';
import { registerFeature } from '../../core/features.js';
import { field } from '../../core/schema.js';
import { getFeatureSettings } from '../../core/settings.js';
import { t } from '../../i18n/index.js';
import {
  ACCENT_PRESETS,
  BACKGROUND_MODES,
  DEFAULT_ACCENT,
  FONT_MODES,
  THEMES,
} from './config.js';
import { applyAppearance } from './engine.js';

/** DOM generation the appearance was last applied for (see `navigate`). */
let lastAppliedGeneration = null;

/** Number of choices that differ from the neutral defaults. */
function badge(draft) {
  const cfg = draft.appearance;
  if (!cfg.enabled) return t('common.off');
  const active = [
    cfg.theme !== 'auto',
    cfg.accent !== DEFAULT_ACCENT,
    cfg.background !== 'theme',
    cfg.font !== 'default',
    cfg.glass,
    cfg.reduceMotion,
  ].filter(Boolean).length;
  return active ? String(active) : '';
}

const accentPresets = ACCENT_PRESETS.map((preset) => ({
  value: preset.color,
  labelKey: `appearance.preset.${preset.id}`,
}));

const whenEnabled = (section) => section.enabled;
const whenCustomBackground = (section) => section.enabled && section.background === 'custom';
const whenCustomFont = (section) => section.enabled && section.font === 'custom';

registerFeature({
  id: 'appearance',
  order: 28,

  fields: {
    enabled: field.bool(true),
    theme: field.enum(THEMES, 'auto'),
    accent: field.color(DEFAULT_ACCENT),
    background: field.enum(BACKGROUND_MODES, 'theme'),
    backgroundCustom: field.color('#15202b'),
    font: field.enum(FONT_MODES, 'default'),
    fontCustom: field.text('', { max: 120 }),
    siteFont: field.bool(false),
    glass: field.bool(false),
    reduceMotion: field.bool(false),
  },

  tabs: [
    {
      id: 'appearance',
      titleKey: 'appearance.title',
      badge,
      sections: [
        {
          titleKey: 'appearance.sectionTheme',
          descKey: 'appearance.sectionThemeDesc',
          controls: [
            {
              type: 'switch',
              path: 'enabled',
              labelKey: 'appearance.enabled',
              hintKey: 'appearance.enabledHint',
            },
            {
              type: 'select',
              path: 'theme',
              labelKey: 'appearance.theme',
              hintKey: 'appearance.themeHint',
              options: THEMES.map((value) => ({ value, labelKey: `appearance.theme.${value}` })),
              showIf: whenEnabled,
            },
          ],
        },
        {
          titleKey: 'appearance.sectionColors',
          descKey: 'appearance.sectionColorsDesc',
          controls: [
            {
              type: 'color',
              path: 'accent',
              labelKey: 'appearance.accent',
              hintKey: 'appearance.accentHint',
              presets: accentPresets,
              showIf: whenEnabled,
            },
            {
              type: 'select',
              path: 'background',
              labelKey: 'appearance.background',
              hintKey: 'appearance.backgroundHint',
              options: BACKGROUND_MODES.map((value) => ({
                value,
                labelKey: `appearance.background.${value}`,
              })),
              showIf: whenEnabled,
            },
            {
              type: 'color',
              path: 'backgroundCustom',
              labelKey: 'appearance.backgroundCustom',
              hintKey: 'appearance.backgroundCustomHint',
              showIf: whenCustomBackground,
            },
          ],
        },
        {
          titleKey: 'appearance.sectionType',
          descKey: 'appearance.sectionTypeDesc',
          controls: [
            {
              type: 'select',
              path: 'font',
              labelKey: 'appearance.font',
              hintKey: 'appearance.fontHint',
              options: FONT_MODES.map((value) => ({ value, labelKey: `appearance.font.${value}` })),
              showIf: whenEnabled,
            },
            {
              type: 'text',
              path: 'fontCustom',
              labelKey: 'appearance.fontCustom',
              hintKey: 'appearance.fontCustomHint',
              showIf: whenCustomFont,
            },
            {
              type: 'switch',
              path: 'siteFont',
              labelKey: 'appearance.siteFont',
              hintKey: 'appearance.siteFontHint',
              showIf: whenEnabled,
            },
          ],
        },
        {
          titleKey: 'appearance.sectionEffects',
          descKey: 'appearance.sectionEffectsDesc',
          controls: [
            {
              type: 'switch',
              path: 'glass',
              labelKey: 'appearance.glass',
              hintKey: 'appearance.glassHint',
              showIf: whenEnabled,
            },
            {
              type: 'switch',
              path: 'reduceMotion',
              labelKey: 'appearance.reduceMotion',
              hintKey: 'appearance.reduceMotionHint',
              showIf: whenEnabled,
            },
          ],
        },
      ],
    },
  ],

  init() {
    // A theme flip recomputes the derived palette and the forced theme keeps
    // `auto` following X while an explicit choice ignores the page.
    on('theme', () => applyAppearance(getFeatureSettings('appearance')));
  },

  apply(cfg) {
    applyAppearance(cfg);
    lastAppliedGeneration = getGeneration();
  },

  navigate() {
    // X may have swapped its design system (modern ↔ legacy) on navigation.
    // Within the same generation the palette and the sheet are still valid;
    // re-reading computed styles and rewriting it on every route was wasted work.
    const generation = getGeneration();
    if (generation === lastAppliedGeneration) return;
    applyAppearance(getFeatureSettings('appearance'));
    lastAppliedGeneration = generation;
  },
});
