/**
 * Pure merge used by `updateFeatureSettings` (quick actions such as the post
 * menu, the Shorts switch and the screenshot menu).
 *
 * Kept free of imports so the rule is unit-tested directly: a patch must be
 * merged into the *persisted* settings object, never into the settings dock's
 * unsaved preview draft. Otherwise Cancel would leave the previewed values in
 * storage and a backup would export them.
 */

export function mergeFeaturePatch(base, id, patch) {
  const source = base && typeof base === 'object' ? base : {};
  return { ...source, [id]: { ...(source[id] || {}), ...(patch || {}) } };
}
