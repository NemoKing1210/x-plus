import { SETTINGS_KEY } from './constants.js';
import { emit } from './bus.js';
import { Codes, logError } from './debug.js';
import { getFeatures } from './features.js';
import { defaultsOf, normalizeFields } from './schema.js';
import { mergeFeaturePatch } from './settings-merge.js';
import { getValue, setValue } from './storage.js';

/**
 * Single source of truth for user settings.
 *
 * The settings object is `{ [featureId]: featureSettings }`; every feature
 * contributes its own schema via the registry. Settings are normalized on
 * load, save and import, persisted to GM storage and announced on the bus.
 */

/** @type {Record<string, any> | null} */
let settings = null;
/**
 * The last saved (normalized) settings. The docked panel previews edits by
 * replacing `settings` without touching this object, so a quick action and a
 * backup always work on what is actually stored, never on an unsaved draft.
 * @type {Record<string, any> | null}
 */
let persisted = null;

function featureFields() {
  const map = {};
  for (const feature of getFeatures()) {
    // Features without settings (e.g. the settings UI itself) own no section.
    if (Object.keys(feature.fields).length) map[feature.id] = feature.fields;
  }
  return map;
}

/** Fresh defaults for every registered feature. */
export function getDefaults() {
  const out = {};
  for (const [id, fields] of Object.entries(featureFields())) out[id] = defaultsOf(fields);
  return out;
}

/** Normalize a raw (stored / imported / edited) settings blob. */
export function normalizeSettings(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const [id, fields] of Object.entries(featureFields())) {
    out[id] = normalizeFields(fields, source[id]);
  }
  return out;
}

export function loadSettings() {
  settings = normalizeSettings(getValue(SETTINGS_KEY, null));
  persisted = settings;
  return settings;
}

export function getSettings() {
  return settings || loadSettings();
}

export function getFeatureSettings(id) {
  return getSettings()[id];
}

function persist() {
  if (!setValue(SETTINGS_KEY, persisted ?? settings)) {
    logError(Codes.SETTINGS_PERSIST, 'failed to persist settings');
  }
}

/** Cheap identity check first; only serialize when the sections are different objects. */
function sameSection(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

function announce(prev, next) {
  for (const id of Object.keys(next)) {
    if (!sameSection(prev?.[id], next[id])) {
      emit(`settings:${id}`, next[id], prev?.[id] ?? null);
    }
  }
  emit('settings:changed', { prev, next });
}

/** Replace all settings with a normalized copy of `next`, persist, announce. */
export function saveSettings(next) {
  const prev = getSettings();
  settings = normalizeSettings(next);
  persisted = settings;
  persist();
  announce(prev, settings);
  return settings;
}

/**
 * Apply settings to the page **without persisting them** — the live preview of
 * the docked settings panel. Features react exactly as they do on a real save
 * (`settings:<id>`), and `getFeatureSettings()` answers with the preview while
 * it runs, so scans and in-page actions see the same values.
 *
 * The caller keeps a snapshot of the persisted settings and hands it back here
 * to undo the preview (Cancel / close); Save calls `saveSettings`, which
 * persists what is already applied and announces nothing new.
 */
export function previewSettings(next) {
  const prev = getSettings();
  settings = normalizeSettings(next);
  announce(prev, settings);
  return settings;
}

/** A detached copy of the live settings, for restoring after a preview. */
export function snapshotSettings() {
  return JSON.parse(JSON.stringify(getSettings()));
}

/**
 * Shallow-merge a patch into one feature's section (used by in-page actions).
 *
 * The patch is applied to the **persisted** settings and written now; the live
 * object (which may be a preview draft) only takes the new section, so the
 * rest of an unsaved preview stays on screen. Previously this saved the whole
 * draft: Cancel restored the page but storage kept the previewed values.
 */
export function updateFeatureSettings(id, patch) {
  const base = persisted ?? getSettings();
  const next = normalizeSettings(mergeFeaturePatch(base, id, patch));
  const live = getSettings();
  persisted = next;
  persist();
  settings = { ...live, [id]: next[id] };
  announce(live, settings);
  return next[id];
}

/** Settings as pretty JSON for backups (the saved view, not a preview draft). */
export function exportSettings() {
  return JSON.stringify(persisted ?? getSettings(), null, 2);
}

/**
 * Import a JSON backup. Unknown keys are dropped, invalid values fall back to
 * defaults. Throws on malformed JSON.
 */
export function importSettings(json) {
  let parsed;
  try {
    parsed = JSON.parse(json);
  } catch (error) {
    logError(Codes.SETTINGS_IMPORT, 'backup is not valid JSON', { error });
    throw error;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Backup must be a JSON object');
  }
  return saveSettings(parsed);
}
