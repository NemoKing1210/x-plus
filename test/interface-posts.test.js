import test from 'node:test';
import assert from 'node:assert/strict';
import { POST_PAGE_ATTR } from '../src/core/constants.js';
import { postsCss, POSTS_PEEK_ATTR } from '../src/features/interface/posts.js';
import { cssFor } from '../src/core/compat/index.js';

const live = `html:not([${POSTS_PEEK_ATTR}])`;
const postPage = `${live}[${POST_PAGE_ATTR}]`;

test('cards colour the post surface, not the inner article', () => {
  const css = postsCss({ cards: true, cardStyle: 'filled', cardRadius: 16, cardOpacity: 50 });
  const rule = css.split('\n').find((line) => line.includes('border-radius:16px!important'));
  assert.ok(rule, 'a card rule is emitted');
  assert.ok(
    rule.startsWith(`html:not([${POSTS_PEEK_ATTR}]) ${cssFor('primaryColumn')} ${cssFor('postSurface')}{`),
    `card rule targets the surface: ${rule}`,
  );
});

test('cards keep the per-generation radius off the cell itself', () => {
  const css = postsCss({ cards: true, cardStyle: 'outline', cardRadius: 8, cardOpacity: 100 });
  assert.ok(!css.includes(`${cssFor('cell')}{border-radius`), 'no radius on the cell');
});

test('the gap moves the card itself on the modern build', () => {
  const css = postsCss({ gap: 10 });
  const rule = css.split('\n').find((line) => line.includes('margin-top:5px!important'));
  assert.ok(rule, `a margin gap rule is emitted: ${css}`);
  assert.ok(
    rule.startsWith(`html:not([${POSTS_PEEK_ATTR}]) ${cssFor('primaryColumn')} ${cssFor('postGapMargin')}{`),
    `gap rule targets the surface: ${rule}`,
  );
});

test('the legacy gap still pads the wrapper inside the cell', () => {
  const css = postsCss({ gap: 10 });
  const rule = css.split('\n').find((line) => line.includes('padding-top:5px!important'));
  assert.ok(rule, `a padding gap rule is emitted: ${css}`);
  assert.ok(
    rule.startsWith(`html:not([${POSTS_PEEK_ATTR}]) ${cssFor('primaryColumn')} ${cssFor('postGapPad')}{`),
    `gap rule targets the legacy wrapper: ${rule}`,
  );
});

test('no gap rule pads the modern surface it would sit inside the card', () => {
  const css = postsCss({ gap: 10 });
  assert.ok(!css.includes(`${cssFor('cell')} div:has(`), 'no cell-scoped padding rule is emitted');
});

test('the modern card target follows the article, not the display:contents wrapper', () => {
  // The post page inserts `li[data-index] > div.contents > div(padded) > article`:
  // `> div:has(article)` selected the unpainted contents box there.
  assert.ok(cssFor('postSurface').includes('li[data-index] div:has(> article)'));
  assert.ok(!cssFor('postSurface').includes('li[data-index] > div:has(article)'));
});

test('cards also colour the surface of the opened post', () => {
  const css = postsCss({ cards: true, cardStyle: 'filled', cardRadius: 16, cardOpacity: 50 });
  const focal = `${postPage} ${cssFor('primaryColumn')} ${cssFor('focalPostSurface')}`;
  const rule = css
    .split('\n')
    .find((line) => line.startsWith(`${focal}{`) && line.includes('background-color:var(--xp-elevated)'));
  assert.ok(rule, `a focal card rule is emitted: ${css}`);
  assert.ok(css.split('\n').includes(`${focal}{margin-left:8px!important;margin-right:8px!important}`));
});

test('the opened post gets the inner padding, text scale and avatar shape', () => {
  const css = postsCss({ padding: 8, textScale: 120, avatarShape: 'square' });
  const focal = `${postPage} ${cssFor('primaryColumn')} ${cssFor('focalPost')}`;
  assert.ok(css.includes(`${focal} > div{padding:8px!important}`), `padding rule: ${css}`);
  assert.ok(css.includes(`${focal} ${cssFor('tweetText')}{zoom:1.2}`), `text scale rule: ${css}`);
  assert.ok(
    css.includes(`${focal} ${cssFor('avatar')},${focal} ${cssFor('avatar')} *{border-radius:0!important}`),
    `avatar rule: ${css}`,
  );
});

test('the gap moves the surface of the opened post too', () => {
  const css = postsCss({ gap: 10 });
  const focal = `${postPage} ${cssFor('primaryColumn')} ${cssFor('focalPostSurface')}`;
  assert.ok(css.includes(`${focal}{margin-top:5px!important;margin-bottom:5px!important}`), `gap rule: ${css}`);
});

test('the opened-post rules only apply on a post page', () => {
  const css = postsCss({ cards: true, cardStyle: 'outline', cardRadius: 16, cardOpacity: 100 });
  const focusRules = css
    .split('\n')
    .filter((line) => line.includes(cssFor('focalPost')) || line.includes(cssFor('focalPostSurface')));
  assert.ok(focusRules.length > 0, 'focal rules are generated');
  for (const rule of focusRules) {
    assert.ok(rule.startsWith(postPage), `route-scoped rule: ${rule}`);
  }
});

test('a post preview applies to the opened post as well', () => {
  const css = postsCss({ cards: true, cardStyle: 'outline', cardRadius: 16, cardOpacity: 100 }, true);
  assert.ok(css.includes(`html[${POST_PAGE_ATTR}] ${cssFor('primaryColumn')} ${cssFor('focalPostSurface')}{`));
});
