import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/**
 * `restoreFeedImages()` used to scan the whole document (`img[data-xp-img-orig]`)
 * on every DOM scan, including in the default quality where nothing was ever
 * upgraded. That is one full-document attribute query per mutation burst for no
 * work; the scan should only pay for it after an upgrade actually happened.
 */

const source = readFileSync(new URL('../src/features/media/feed-images.js', import.meta.url), 'utf8');

function bodyOf(name) {
  const match = source.match(new RegExp(`function ${name}\\([^)]*\\) \\{([\\s\\S]*?)\\n\\}`));
  return match?.[1] ?? '';
}

test('restoring is skipped until an image was upgraded', () => {
  assert.match(source, /let upgraded = false/);
  const body = bodyOf('restoreFeedImages');
  assert.match(body, /if \(!upgraded\) return;/, 'the restore pass is gated');
  assert.ok(
    body.indexOf('if (!upgraded) return;') < body.indexOf('querySelectorAll'),
    'the gate comes before the document query',
  );
});

test('an upgrade marks the flag so the next restore runs', () => {
  const body = bodyOf('upgradeFeedImages');
  assert.match(body, /upgraded = true/);
});
