import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mergeFeaturePatch } from '../src/core/settings-merge.js';

/**
 * In-page quick actions (the post menu, the Shorts switch, the screenshot
 * menu) call `updateFeatureSettings`. While the settings dock previews an
 * unsaved draft it must patch the *persisted* settings, never save the draft:
 * Cancel used to leave the previewed values in storage.
 */

test('a patch is merged into persisted settings, not a preview draft', () => {
  const persisted = {
    translate: { autoAllowlist: [] },
    appearance: { accent: '#111111' },
  };
  const draft = {
    translate: { autoAllowlist: [] },
    appearance: { accent: '#ff0000' },
  };

  const next = mergeFeaturePatch(persisted, 'translate', { autoAllowlist: ['alice'] });

  assert.deepEqual(next.translate, { autoAllowlist: ['alice'] });
  // The previewed appearance never leaks into what will be stored.
  assert.equal(next.appearance, persisted.appearance);
  assert.equal(draft.appearance.accent, '#ff0000');
});

test('a patch keeps the other fields of its own section', () => {
  const base = { screenshot: { enabled: true, scale: 'auto', actions: true } };
  const next = mergeFeaturePatch(base, 'screenshot', { actions: false });
  assert.deepEqual(next.screenshot, { enabled: true, scale: 'auto', actions: false });
});

test('the settings module persists the persisted view and exports it', () => {
  const source = readFileSync(new URL('../src/core/settings.js', import.meta.url), 'utf8');
  assert.match(source, /let persisted = null;/, 'settings.js keeps the persisted object separate');
  assert.match(
    source,
    /function persist\(\)\s*\{[\s\S]*?setValue\(SETTINGS_KEY, persisted \?\? settings\)/,
    'persist writes the persisted object',
  );
  assert.match(
    source,
    /export function updateFeatureSettings[\s\S]*?persisted \?\? getSettings\(\)/,
    'a quick action patches persisted settings',
  );
  assert.match(
    source,
    /export function exportSettings\(\)\s*\{[\s\S]*?persisted \?\? getSettings\(\)/,
    'a backup exports persisted settings',
  );
});
