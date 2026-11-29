import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/**
 * The photo viewer listens on `document` in the capture phase, so its input
 * handlers run for every wheel tick, pointer press and key press on the whole
 * site. Looking up the viewer images before knowing that a viewer is open turned
 * an ordinary feed scroll into several full-document image queries and rect
 * reads per wheel event. The cheap "is the viewer open?" gate must come first.
 */

const source = readFileSync(new URL('../src/features/media/viewer.js', import.meta.url), 'utf8');

function bodyOf(name) {
  const match = source.match(new RegExp(`function ${name}\\([^)]*\\) \\{([\\s\\S]*?)\\n\\}`));
  return match?.[1] ?? '';
}

test('viewer input handlers bail out before touching the document', () => {
  for (const name of ['onWheel', 'onPointerDown', 'onDoubleClick']) {
    const body = bodyOf(name);
    assert.match(body, /viewerOpen\(\)/, `${name} checks viewerOpen()`);
    const gate = body.indexOf('viewerOpen()');
    const query = body.indexOf('imageAt(');
    assert.ok(query === -1 || gate < query, `${name} gates before imageAt()`);
  }
});

test('keys only zoom while a viewer is open', () => {
  const body = bodyOf('onKeyDown');
  assert.match(body, /viewerOpen\(\)/);
  assert.doesNotMatch(body, /viewerImages\(/, 'no image query per key press');
});

test('dragstart looks up the viewer images only when a viewer is open', () => {
  const body = bodyOf('onDragStart');
  assert.match(body, /viewerOpen\(\)/);
  const gate = body.indexOf('viewerOpen()');
  const query = body.indexOf('viewerImages(');
  assert.ok(query === -1 || gate < query);
});

test('a scan records once whether the viewer is present', () => {
  const body = bodyOf('syncPhotoViewer');
  assert.match(body, /viewerPresent\s*=/, 'the scan stores the viewer presence');
  assert.equal(
    (body.match(/viewerImages\(/g) || []).length,
    1,
    'the scan queries the viewer images once per run',
  );
});
