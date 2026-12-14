import test from 'node:test';
import assert from 'node:assert/strict';
import { CENTER_CSS, FEED_TABS_STATIC_CSS, MENU_CENTER_CSS, contentWidthCss } from '../src/features/interface/layout-css.js';
import { postsCss } from '../src/features/interface/posts.js';
import { ACTION_BAR_CSS, drawerCss } from '../src/features/interface/rules.js';

/**
 * `:has()` cannot be nested inside another `:has()`: the browser drops the
 * inner argument, and a composed selector silently stops matching the build
 * whose fragment carries the `:has()`. Generated CSS must stay flat.
 */
function hasNestedHas(selector) {
  const stack = [];
  for (let i = 0; i < selector.length; i += 1) {
    if (selector.startsWith(':has(', i)) {
      if (stack.includes('has')) return true;
      stack.push('has');
      i += 4;
      continue;
    }
    if (selector[i] === '(') stack.push('paren');
    else if (selector[i] === ')') stack.pop();
  }
  return false;
}

const selectorOf = (rule) => {
  const brace = rule.indexOf('{');
  return brace === -1 ? rule : rule.slice(0, brace);
};

/** Every selector prelude in generated CSS, looking inside `@media` too. */
function preludesOf(css) {
  return css.split('\n').flatMap((line) => {
    const body = line.startsWith('@media') ? line.slice(line.indexOf('{') + 1) : line;
    return body.split('}').map(selectorOf).filter(Boolean);
  });
}

test('the nested-:has() detector catches the shape that broke the modern rules', () => {
  assert.equal(hasNestedHas('div:has(> :is(main:not(:has([data-testid="primaryColumn"]))))'), true);
  assert.equal(hasNestedHas('div:has(> :is([data-testid="primaryColumn"], main))'), false);
  assert.equal(hasNestedHas(':is(main:not(:has([data-testid="x"])), [data-testid="x"])'), false);
});

test('generated wrapper selectors never nest :has()', () => {
  const selectors = [
    ...preludesOf(contentWidthCss(600)),
    ...preludesOf(MENU_CENTER_CSS),
    ...preludesOf(CENTER_CSS),
    ...ACTION_BAR_CSS,
    ...drawerCss('grokDrawer'),
    ...drawerCss('chatDrawer'),
  ];

  for (const selector of selectors) {
    assert.equal(hasNestedHas(selector), false, `nested :has() in ${selector}`);
  }
});

test('post appearance selectors never nest :has()', () => {
  const css = postsCss({
    cards: true,
    cardStyle: 'filled',
    cardOpacity: 50,
    gap: 10,
    padding: 8,
    textScale: 120,
    avatarShape: 'square',
  });
  for (const rule of css.split('\n')) {
    const flat = selectorOf(rule);
    if (!flat) continue;
    assert.equal(hasNestedHas(flat), false, `nested :has() in ${flat}`);
  }
});

test('content width sizes the modern column through its grid track', () => {
  const css = contentWidthCss(1000);
  // The column is a grid item inside a track X sizes from
  // `--x-main-column-width` (600px). Sizing `main` alone leaves that track in
  // place, so the extra width overflows it and paints over the right column:
  // the rule must widen the track too.
  assert.match(
    css,
    /@media \(min-width:1024px\)\{div:has\(> main:not\(\[role="main"\]\)\)\{grid-template-columns:minmax\(0,1000px\) minmax\(350px,1fr\)!important\}/,
  );
  // The app frame caps the layout at 1280px around a 600px column. A wider
  // column needs the same extra room or the right column is squeezed out.
  assert.match(
    css,
    /div:has\(> div > div > main:not\(\[role="main"\]\)\)\{--x-main-column-width:1000px!important;max-width:calc\(1000px \+ 680px\)!important\}/,
  );
  // The column may never exceed its parent (the modern track, the legacy
  // wrapper). `100vw` would let it run under the right column again.
  assert.match(css, /max-width:100%!important/);
  assert.doesNotMatch(css, /max-width:100vw!important/);
  // The legacy wrapper rules are untouched.
  assert.match(css, /div:has\(> \[data-testid="primaryColumn"\]\)\{width:auto/);
});

test('a hidden right column frees its modern grid track', () => {
  const hidden = contentWidthCss(1000, { sidebar: false });
  assert.match(hidden, /grid-template-columns:minmax\(0,1000px\) 0!important/);
  assert.doesNotMatch(hidden, /minmax\(350px,1fr\)/);
  // The legacy column is sized the same way either way.
  assert.match(hidden, /width:1000px!important;max-width:100%!important/);
});

test('content width removes the cap inside the modern column too', () => {
  // X wraps the feed in a container capped by `--x-timeline-max-width` (600px);
  // widening `main` alone leaves the posts at that width.
  const css = contentWidthCss(750);
  assert.match(css, /:is\(\[class\*="x-timeline-max-width"\], \.r-1ye8kvj\)\{max-width:none!important\}/);
});

test('centring leaves the box around the modern column alone as well', () => {
  assert.doesNotMatch(CENTER_CSS, /:has\(> main\)/);
  assert.match(CENTER_CSS, /div:has\(> \[data-testid="primaryColumn"\]\)\{width:auto[^}]*flex-grow:0/);
});

test('un-sticking the feed tabs keeps the sticky element positioned', () => {
  // On the modern build the sticky element is X's page header, and its frosted
  // backdrop is `position: absolute` with `height: calc(100% + …)`. A `static`
  // header stops being that backdrop's containing block: the backdrop then
  // sizes against the viewport and shades the whole timeline until a scroll.
  assert.match(FEED_TABS_STATIC_CSS, /\[data-xp-sticky\]\{position:relative!important\}/);
});
