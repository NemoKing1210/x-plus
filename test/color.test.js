import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bestTextColor,
  contrastRatio,
  ensureContrast,
  isLight,
  mixHex,
  normalizeHex,
  parseHex,
  relativeLuminance,
  rgba,
} from '../src/utils/color.js';

test('hex colors are normalized to lower-case #rrggbb', () => {
  assert.equal(normalizeHex('#ABC'), '#aabbcc');
  assert.equal(normalizeHex('1D9BF0'), '#1d9bf0');
  assert.equal(normalizeHex('  #0f0  '), '#00ff00');
  assert.equal(normalizeHex('#1d9bf0'), '#1d9bf0');
});

test('invalid colors fall back instead of leaking into CSS', () => {
  assert.equal(normalizeHex('#12345'), '#000000');
  assert.equal(normalizeHex('#1d9bf0ff'), '#000000', 'alpha is rejected');
  assert.equal(normalizeHex('red'), '#000000');
  assert.equal(normalizeHex('rgb(1, 2, 3)'), '#000000');
  assert.equal(normalizeHex(null, '#ffffff'), '#ffffff');
  assert.equal(normalizeHex(42, '#123456'), '#123456');
});

test('parseHex / rgba', () => {
  assert.deepEqual(parseHex('#1d9bf0'), { r: 29, g: 155, b: 240 });
  assert.deepEqual(parseHex('#fff'), { r: 255, g: 255, b: 255 });
  assert.equal(parseHex('nope'), null);
  assert.equal(rgba('#1d9bf0', 0.1), 'rgba(29, 155, 240, 0.1)');
  assert.equal(rgba('#000', 2), 'rgba(0, 0, 0, 1)');
});

test('mixing walks between two colors', () => {
  assert.equal(mixHex('#000000', '#ffffff', 0), '#000000');
  assert.equal(mixHex('#000000', '#ffffff', 1), '#ffffff');
  assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(mixHex('#1d9bf0', '#000000', 0.5), '#0f4e78');
});

test('luminance, contrast and light surfaces', () => {
  assert.equal(relativeLuminance('#000000'), 0);
  assert.equal(relativeLuminance('#ffffff'), 1);
  assert.ok(Math.abs(relativeLuminance('#808080') - 0.2159) < 0.001);
  assert.equal(contrastRatio('#ffffff', '#000000'), 21);
  assert.equal(contrastRatio('#123456', '#123456'), 1);
  assert.equal(isLight('#ffffff'), true);
  assert.equal(isLight('#000000'), false);
  assert.equal(isLight('#808080'), false);
});

test('best text color keeps the theme candidate when it reads', () => {
  assert.equal(bestTextColor('#ffffff'), '#0f1419');
  assert.equal(bestTextColor('#000000'), '#e7e9ea');
  // Mid grey: both theme candidates are still readable, so the first one wins.
  assert.equal(bestTextColor('#808080'), '#0f1419');
  for (const background of ['#ffffff', '#000000', '#808080', '#15202b', '#f7f9f9']) {
    assert.ok(contrastRatio(bestTextColor(background), background) >= 4.5, background);
  }
});

test('ensureContrast adjusts only as far as needed', () => {
  // Muted text on a custom dark surface gets lighter, not pure white.
  const muted = ensureContrast('#536471', '#101820', 3);
  assert.ok(contrastRatio(muted, '#101820') >= 3);
  assert.notEqual(muted, '#ffffff');
  assert.ok(contrastRatio(muted, '#101820') < 8, 'still reads as muted');
});

test('ensureContrast darkens or lightens until the minimum is met', () => {
  assert.equal(ensureContrast('#1d9bf0', '#ffffff', 3), '#1d9bf0', 'already readable');
  const yellow = ensureContrast('#ffd400', '#ffffff', 3);
  assert.notEqual(yellow, '#ffd400');
  assert.ok(contrastRatio(yellow, '#ffffff') >= 3);
  const mint = ensureContrast('#7dffb0', '#000000', 3);
  assert.ok(contrastRatio(mint, '#000000') >= 3);
  // A color that cannot keep its hue falls back to readable text.
  for (const background of ['#777777', '#808080', '#8a8a8a']) {
    assert.ok(contrastRatio(ensureContrast('#808080', background, 3), background) >= 3);
  }
});
