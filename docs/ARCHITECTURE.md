# Architecture

X Plus is a set of independent **features** running on a small **core**. A
feature owns one section of the settings object, may contribute settings tabs
and reacts to a few lifecycle hooks. Everything else — persistence,
normalization, the settings UI, DOM observation, i18n — is shared.

## Repository layout

```text
src/
├── main.js                  # Boot: load settings → init/apply features → start observers
├── core/
│   ├── constants.js         # Identity, storage keys, UI attributes, timings
│   ├── compat/              # DOM compatibility: generation detection, profiles, capability resolver
│   ├── schema.js            # Declarative settings schema: field.bool/enum/int/text/url/color/list/records
│   ├── features.js          # Feature registry (registerFeature, hooks)
│   ├── settings.js          # Load / save / import / export + normalization (single source of truth)
│   ├── bus.js               # Pub/sub: settings:*, scan, navigate, theme
│   ├── scan.js              # One MutationObserver + SPA navigation watch
│   ├── theme.js             # Mirrors X's theme (light | dim | dark) into data-xp-theme
│   ├── storage.js           # Safe GM_getValue / GM_setValue
│   ├── http.js              # GM_xmlhttpRequest as a promise (progress, abort)
│   └── debug.js             # XP-#### error codes, verbose mode
├── i18n/
│   ├── index.js             # t(key, vars), configureLocale, resolveTargetLang
│   ├── meta.js              # Supported locales, flags, aliases
│   └── locales/             # en ru zh es pt de fr ja — flat 'namespace.key' maps
├── features/
│   ├── general/             # UI language, sidebar button, toast settings
│   ├── appearance/          # Theme, accent, background, fonts, glass, reduced motion
│   ├── translate/           # In-place post translation (port of x-translator)
│   ├── screenshot/          # Copy a post to the clipboard as a PNG
│   ├── media/               # Video / GIF / photo download, photo clipboard copy + feed image quality
│   ├── shorts/              # Shorts mode: one post at a time (wheel / arrows), focus + blur
│   ├── interface/           # Declarative clean-up rules (ads, suggestions, menu entries)
│   ├── filter/              # Post filtering: condition catalog, matcher, post facts, engine, tab
│   ├── history/             # Filter card on the Bookmarks / Likes history pages
│   └── settings/            # Settings panel, spec renderer, nav button, Cache / Backup / Updates / About tabs
├── ui/                      # icons, toast, popup menu, scroll lock, bottom-left dock, boot intro
├── utils/                   # dom, html, format, handle, lists, linked-text
└── styles/                  # tokens, base, translate, media, settings, filter, history, appearance (xp- prefix)
```

## Boot sequence

The script runs at `document-start`.

```
loadSettings()                         # normalize stored blob against every feature's schema
initCompat()                           # detect the DOM generation (legacy | modern), pick a profile
applyAppearance(...)                   # forced theme, accent, background, font before the veil
setBootIntroEnabled(...)               # General → Startup intro (off by default; Appearance can suppress it)
startBootVeil()                        # frosted veil before X's first paint (ui/boot.js)
applyRuleStyles()                      # interface hide rules before X paints the feed

whenReady → boot()
  initCompat()                         # re-detect once the document exists
  loadSettings()
  observePageTheme()                   # data-xp-theme follows X (or the theme forced by Appearance)
  runBootIntro(applyFeatures)          # everything below applies under the veil
    on('navigate') → refreshCompat(…, { navigation: true })   # new generation, owners reset
    on('scan')     → refreshCompat() while the generation is unknown
    for feature in features (by order):
        init()                         # once
        apply(cfg, null)               # initial configuration
        on('settings:<id>') → apply(cfg, prev)
    on('scan')     → feature.scan(root)  # debounced DOM changes (shared MutationObserver)
    on('navigate') → feature.navigate(url)
    on('settings:general') → scanNow() when the language changes (re-renders chrome labels)
    startScanning(); startNavigationWatch(); scanNow()
  ← veil lifts, the posts on screen resolve in a wave
```

`startScanning()` coalesces mutation bursts with a 350 ms debounce and a 1 s
upper bound (`SCAN_MAX_WAIT_MS`): X's timeline can mutate faster than the
debounce, and without the bound a new post could never get its buttons until
scrolling stopped. Only an added element outside our UI, or the removal of our
chrome / an enhanced post, counts as a reason to rescan.

`general` has `order: 0`, so the UI language is configured before any other
feature renders text; `appearance` (`order: 28`) sets the forced theme and the
derived `--xp-*` palette, and re-applies on the `theme` event. Hook failures are
isolated and logged (`XP-1010`); one broken feature never blocks the rest.

The initial apply can run under the **boot intro** (`ui/boot.js`, enabled by
`general.bootIntro`, off by default): a frosted veil drawn by
`html[data-xp-booting]` pseudo-elements is put up at document-start so it covers
X's first paint, stays while the features inject their chrome, then lifts and
lets the visible posts fade in with a short stagger. A watchdog drops it if boot
never happens; with the setting off, reduced motion (system or Appearance →
Effects), or a script injected after the page has loaded, `applyFeatures` runs
synchronously without the veil.

## DOM compatibility

X serves two builds of its web client: **legacy** (`data-testid` hooks,
`r-*` atomic classes) and **modern** (`data-slot`, `xds-*`,
`data-engagement-action`). Features never contain X selectors; they ask the
compat layer (`src/core/compat/`) for structure and it answers from a
**profile** that knows the build the page is running.

**Detection.** Each profile carries a `detect(root)` probe (a few cheap
`querySelector`s). `detectGeneration()` walks the profiles in priority order —
modern first — and returns the first match or `unknown`. The result goes on
`<html>` as `data-xp-dom` (plus `data-xp-dom-build` with X's own
`data-app-version`). It is re-detected on boot, on SPA navigation (owner cache
reset) and after a scan while the answer is still `unknown`. A page forced with
`window.__XP_FORCE_DOM__` (or `?force=` on the harness) skips detection.

**Profiles.** `profiles/legacy.js` and `profiles/modern.js` each export
`{ id, detect, api, css }`: `api` implements the capability functions, `css`
holds selector fragments (`article`, `cell`, `primaryColumn`, `trend`, …) for
the CSS that cannot go through JS. A profile may also export `tokens`: the
semantic design variables of its build (`--x-bg-primary`, `--x-fg-brand`,
`--x-font-sans`, …). `getThemeTokens()` returns the active profile's map (or
`{}`), and the Appearance site skin writes over those names — the feature never
contains an X selector.

**Capability kinds.** `kinds.js` names every capability and fixes how the
resolver treats an answer. Features only call `dom.<name>(…)`.

| Kind | Who answers | On an empty answer |
|------|-------------|--------------------|
| `page-list` | every profile | unioned, then deduplicated and nesting removed |
| `page-single` | active profile first, then the others | first non-empty wins |
| `element-single` | the profile that owns the element | owned `null` is final, no fall-through |
| `element-list` | the profile that owns the element | owned `[]` is final; otherwise the first non-empty answer, never unioned |
| `predicate` | the profile that owns the element | owned `false` is final |

`getArticles` returns one canonical article per post. On the modern build a
quote nests its article inside a frame and a repost nests the real post inside
a wrapper `<article>` that only carries the “X reposted” row, so the profile
folds both into the article that owns the post's text and actions.
`getPostRoot(node)` exposes that mapping for one element; `getPostArticle(node)`
stays the nearest article, because quote ownership (translation, quoted media)
depends on it.

**Ownership.** The resolver remembers which profile discovered an element
(`WeakMap`). For element kinds the owner is authoritative: its "nothing here"
is a real answer, so a profile that sees the page differently can never guess
over it. Positive element answers for connected owned elements are cached per
element; the cache lives with the owners and is cleared on navigation. A
negative answer (`null`, `[]`) is **not** cached: X mounts the native translate
bar after a click and media after a lazy load, so the next call must see it.
`undefined` means "not mine — ask the next profile", which is how a profile
answers for markup it does not know.

**Per-scan memoization.** The shared scan runs as an epoch (`getScanEpoch()` in
`core/scan.js`). Inside one scan the resolver answers each page capability once
per root (many features ask `getArticles` / `getNav`), and it reuses a negative
element answer, so "no media yet" costs one lookup for all callers. The epoch
ends with the scan, so the next pass still sees a page that grew. Outside a scan
(click handlers, tests) nothing is memoized.

**CSS unions.** Static rules cannot call functions, so `cssFor(key)` builds
`:is(legacyFragment, modernFragment)` from the profiles' `css` blocks. A
fragment defined by only one profile still matches on both pages (harmless on
the other), and a key no profile knows returns `''` — callers must treat that
as "no rule" rather than emit an empty selector. Fragments must never compose a
`:has()`-carrying fragment inside another `:has()`: CSS forbids nesting and the
browser drops that branch, so wrappers have their own fragments
(`primaryColumnWrapper`, `grokDrawerWrapper`, …). A profile defines such a
fragment only when its markup has the wrapper: the modern column is the `main`
element itself, so it has no `primaryColumnWrapper`; the layout rules size its
grid track (`contentRow`) and the app frame around it (`contentFrame`) instead
of growing a box around the column.

**Generations in features.** A clean-up rule whose target exists in one build
only carries `generations: { modern: false }`: the engine skips it, its switch
is hidden, and a settings section with no applicable rule hides itself
(`ruleApplies` / `groupApplies` in `features/interface/`).

**Diagnostics.** `XP-3001` generation not recognised, `XP-3002` no profile
answered a capability, `XP-3003` a profile function threw, `XP-3004` another
profile answered instead of the active one. In verbose mode
(`xp_debug = 1`) `window.__xpCompat` exposes `{ dom, report(), generation(),
refresh() }`. The recipes for a new capability and a third profile, plus the
per-rule table, live in [DEVELOPMENT.md](DEVELOPMENT.md#dom-generations).

## Settings

Settings are `{ [featureId]: featureSettings }`. Each feature describes its
section once with `field.*` builders (`core/schema.js`):

| Builder | Normalization |
|---------|---------------|
| `field.bool(def)` | must be a boolean |
| `field.enum(values, def)` | must be one of `values` (array or function) |
| `field.int(def, {min,max})` | rounded and clamped |
| `field.text(def, {max,trim})` | string, trimmed, length-capped |
| `field.url(def, {max})` | absolute http(s) URL; anything else falls back to the default |
| `field.color(def)` | opaque `#rrggbb`; `#rgb`, bare hex and upper case are normalized, alpha / `rgb()` / names fall back |
| `field.list(kind, def)` | deduplicated, normalized items (`handle` / `lang` / `text`) |
| `field.record(fields)` | nested object, recursively normalized |

The same schema yields the defaults, the normalizer applied on **load, save
and import** (unknown keys are dropped, invalid values fall back to defaults,
so a corrupt or hostile backup can never put the script in an invalid state),
and the defaults used by Reset. `saveSettings()` persists and emits
`settings:<featureId>` for every changed section plus `settings:changed`.

Feature code reads its section with `getFeatureSettings(id)` (always the live,
normalized object) and changes it with `updateFeatureSettings(id, patch)`.

## Adding a feature

1. Create `src/features/<name>/index.js`:

   ```js
   import { registerFeature } from '../../core/features.js';
   import { field } from '../../core/schema.js';

   registerFeature({
     id: 'example',
     order: 40,
     fields: { enabled: field.bool(true), mode: field.enum(['a', 'b'], 'a') },
     tabs: [{
       id: 'example',
       titleKey: 'example.title',
       badge: (draft) => (draft.example.enabled ? '' : t('common.off')),
       sections: [{
         titleKey: 'example.section',
         controls: [
           { type: 'switch', path: 'enabled', labelKey: 'example.enabled' },
           { type: 'select', path: 'mode', labelKey: 'example.mode',
             options: [{ value: 'a', labelKey: 'example.mode.a' }, …],
             showIf: (section) => section.enabled },
         ],
       }],
     }],
     init() {},                       // once
     apply(cfg, prev) {},             // initial + on every change of settings.example
     scan(root) {},                   // debounced DOM changes
     navigate(url) {},                // SPA navigation
   });
   ```

2. `import './features/<name>/index.js'` in `src/main.js`.
3. Add every user-facing string to **all** locales (`npm run check:i18n`
   fails otherwise).

That is all: the section is persisted, normalized, exported/imported, reset,
and gets its tab in the settings dialog.

## Settings UI

The panel (`features/settings/`) is a **docked rail** on the right: while it is
open the page is pushed left by `body { padding-right }` (the rail width plus a
free gap) and stays scrollable, so every change can be watched on the real
timeline. It never covers the page — there is no modal mode; on small windows
the rail narrows (`dock.js` keeps at least `DOCK_PAGE_MIN` for the content) and
below `DOCK_COMPACT` the tab rail drops its labels. Below `DOCK_FULL` there is
no room for a usable page beside the rail at all, so the panel takes the whole
viewport (`is-full`: no page shift, no resizer) and the page waits behind it.
The left edge is a drag / arrow-key resizer; the width lives in
`SETTINGS_DOCK_KEY`.

**Live preview:** editing the draft applies it to the page at once through
`previewSettings(next)` (`core/settings.js`), which normalizes and announces the
new sections **without persisting**; a debounced preview keeps typing cheap.
`snapshotSettings()` is taken when the panel opens. **Save** calls
`saveSettings(draft)` and persists; **Cancel**, Escape or closing restores the
snapshot. The footer shows a “Previewing — not saved” status while the draft
differs from the baseline. In-page quick actions (`updateFeatureSettings`) and
`exportSettings()` work on the persisted snapshot too, so a preview is never
written to storage or into a backup.

Tabs are collected from the registry (feature `order`, then declaration order).
A tab is either a spec (`sections` → `controls`, rendered by `renderer.js`) or
fully custom (`render(ctx)`).

**Updates** (`settings/updates.js` + `tabs/updates.js`) lists the highlights of
each release, newest first. Only user-visible milestones belong there; fixes and
small changes stay in `CHANGELOG.md`, which the tab links to. An entry marked
`upcoming` shows a chip instead of a date and is skipped by the badge logic, so
the dot appears when the release is actually cut. A tab may declare
`navBadge() → string` (a translated label, `''` for none); the panel puts a dot
on that tab's icon and adds the label to its tooltip. Opening the Updates tab
stores the newest released version in `UPDATES_SEEN_KEY` (userscript storage;
`localStorage` in the harness), which clears the dot until a newer release is
added.

**Search** (`settings/search.js`): the field sits in the panel header, so it is reachable from every tab; the index is built from the tab specs (labels, hints, section titles, select options, color presets), so it covers tabs that were never opened and needs no extra declaration — a new control is searchable as soon as it has a `labelKey`. The renderer tags every control / section with `data-xp-find`; a result opens its tab, scrolls to that node and flashes it (falling back to the section when a `showIf` hides the control).

Control types: `switch`, `select`, `number`, `slider`, `hotkey` (click, then press a key; stores a `KeyboardEvent.code`), `text` / `password` / `url`,
`color` (native swatch + hex field + optional presets), `list` (chips for
handles / languages), `hint`, `button`, `group`, `custom`.
`path` is relative to the feature's section and may be dotted. Any control or
section accepts `showIf(section, root)`; visibility is re-evaluated on every
edit. Tab `badge(draft)` renders a live pill next to the title.

## Features

### appearance

`features/appearance/` turns four groups of choices (theme, accent/background,
font, effects) into CSS. Nothing is stored in the DOM beyond one generated
`<style id="xp-appearance-style">` and three attributes on `<html>`:
`data-xp-skin`, `data-xp-glass` and `data-xp-reduce-motion`; `engine.js` removes
all of them on disable or Cancel, so a previewed change never survives.

- `config.js` holds the option lists, accent presets and font stacks. It is pure
  data: `scripts/check-i18n.mjs` imports it to register the generated keys.
- `palette.js` derives the palette from the **actual surface**.
  `derivePalette()` starts from the theme's `--xp-*` values, applies a tint or a
  custom background, and computes readable `fg`, `fgMuted`, borders, elevated
  surfaces, shadows and the contrast tokens (`--xp-accent-ink`,
  `--xp-on-accent`, `--xp-warn-ink`) from it. `buildAppearanceCss()` emits only
  the declarations a choice actually changes; the neutral default emits nothing.
- `engine.js` reads the theme's own palette with the generated sheet disabled
  (otherwise it would read back its own overrides), forces the theme through
  `core/theme.js` (`data-xp-theme` stays the single source of truth for the
  UI, boot veil and screenshot background), and re-applies on `theme` and
  `navigate`.
- The site skin writes the active profile's `tokens` map (`getThemeTokens()`)
  on `html[data-xp-skin]`, and paints the root's own `background-color` there
  as well: the document is the scroller and X paints the canvas on `:root`
  (black in its dark theme) while `body` is only one viewport tall, so a
  body-only paint leaves everything below the fold in X's colour. The modern
  build repaints fully; a profile without tokens (legacy) still gets the
  canvas and body background, text and optional font.

The `color` settings control (`features/settings/controls.js`) is a native color
input, a hex field and the preset swatches. Presets are not a separate field:
a swatch reads as selected when its hex equals the current value.

### translate

Port of [x-translator](https://github.com/NemoKing1210/x-translator): same
providers (Google, DeepL, Microsoft, OpenAI-compatible, Yandex, LibreTranslate),
cache, display modes, filters and DOM placement logic.

```
scan → findPostTextRoots() → enhancePost(el)
  → button in the tweet header (before Grok / caret; end of the name row in quotes)
  → click / IntersectionObserver (auto mode, max 2 in flight)
      → extractLinkedText()          # links → private-use tokens, emoji <img> → text
      → translateText(text, lang)    # cache(provider|lang|text) → inflight dedupe → provider
      → showResult()                 # panel | replace (button / hover peek / split)
```

| File | Role |
|------|------|
| `controller.js` | Per-post orchestration, click handling, auto queue, `scanPosts()` |
| `placement.js` | Where chrome lives in X's DOM (header slot, toolbar, quote cards) |
| `display.js` | Result panel, in-place replace, split view, hover peek badge |
| `button.js` | Button states (idle / loading / shown) |
| `native.js` | Detection of X's own auto-translation bar |
| `author.js`, `filters.js`, `allowlist.js` | Author handle, blocklists, language filters |
| `post-menu.js` | Entries in a post's ⋮ menu |
| `article.js` | X Articles: header button (shared slot with posts) + progress bar, block extraction (lines / links / bold), per-block translation with retries, panel or in-place display |
| `api.js`, `cache.js`, `providers/` | Translation requests, GM cache with TTL + budget, provider clients |

**New provider:** describe it in `providers/registry.js` (fields + defaults →
the settings schema and UI follow), implement `translateWith<Name>`, wire it
in `api.js`, add its host to `@connect` in `vite.config.js`.

### media

`viewer.js` is independent of downloads: delegated capture-phase listeners (wheel, pointer, dblclick, keys) apply a CSS transform to the `<img>` of X's full-screen photo view (`dom.getViewerImages` / `dom.getViewerStage`) and swap in `name=orig` while zoomed.

`gallery.js` (setting `photoGallery`, off by default) intercepts a primary click on a post photo in the capture phase (a media host of an article; Ctrl / Cmd / Shift / Alt clicks and buttons on the photo are left alone), collects the photos of that post / quote from the DOM (`getMediaHosts`) and shows them in its own full-screen overlay (`styles/gallery.css`) — no route change, no extra requests besides the images (`name=large`, `orig` once zoomed). It owns its keys (`Esc`, `←` `→`, `↑` `↓`, `+` `-` `0`) and closes on navigation. With `photoPostNav` (on by default) `↑` / `↓` call `post-nav.js`: it walks `dom.getArticles(document)` from the current article to the nearest post in that direction whose own photos can be shown (`articlePhotoImages` — video hosts, quotes and sensitive-content photos are skipped), then swaps the slides, the post context and the thumbnail strip in place instead of reopening the viewer. The jump also calls `scrollToPost` (`dom.getPostCell` to the middle of the page, native smooth scroll unless reduced motion is on) and marks `keepPageScroll()`, so releasing the scroll lock leaves the feed at that post instead of jumping back to where the gallery was opened. The same two steps have a chevron-up / chevron-down pill in the bottom control row beside the zoom pill; it is hidden when `photoPostNav` is off or the view has no article (the screenshot preview), and each button is disabled when no post with photos exists in that direction. While the view is up, `pause-videos.js` pauses every playing `<video>` and keeps catching new `play` events with a capture listener; closing resumes only the videos it stopped, never ones the user had paused. `openGalleryView({ slides, label, onClose })` exposes the same overlay to other features; a slide may carry a ready `blob` and `fileName`, so the screenshot preview is saved and copied from memory without fetching its `blob:` URL, and the view is marked external (no article → `↑` / `↓` do nothing) so media settings passes do not close it. Photos of a linked or promoted post have no media block around them on the modern build, so `getMediaHosts` reports the `<img>` itself as the host; `photosOf(host)` (`photos.js`) accepts a host that is the photo, which is what lets such a post open in the gallery at all. Each slide also carries `link` — `linkOf(img)` in `links.js`, the outbound `http(s)` anchor around the photo, never X's own photo permalink or an X hostname — and the top bar shows an accent button naming the destination host when the current slide has one. The `photoGalleryLinks` switch (on by default) decides whether a linked photo opens the gallery: off, the click is left to the browser and X follows the link.

```
click → getTweetId(article)
      → resolveTweetMedia(id)         # memoized 10 min
           1. syndication endpoint    # anonymous, no cookies, no rotating ids
           2. X web GraphQL           # viewer's session; for posts (1) does not return
      → filter by enabled kinds / overlay target
      → buildEntries()                # one per file; "ask" lists every quality
      → picker (popup) or direct download
      → downloadFile()                # GM_xmlhttpRequest blob + progress → <a download>
```

- Only **MP4** renditions are offered (HLS-only videos are reported as such).
- File names come from a template (`{user}` `{id}` `{date}` `{time}` `{n}`
  `{quality}` `{type}` `{text}`), sanitized for every file system.
- The GraphQL fallback is best-effort: the query id rotates with X's web
  client (it is discovered from the loaded bundles, known ids are tried
  first) and missing feature flags reported by the server are filled in once.

### shorts

`engine.js` (setting `enabled`, off by default; switchable from the settings tab and from `dock-switch.js`, the switch in the bottom-left dock `ui/dock.js` next to the shortcut reminder) turns the feed into a post-by-post view on feed pages (anything but `/…/status/…`, messages, settings, Grok). Capture-phase `wheel` / `keydown` listeners step to the neighbouring post cell (`dom.getPostCells` containing `dom.getArticles`) with an own `requestAnimationFrame` tween on `window.scrollTo` that re-reads the target every frame, so X's virtualization and infinite scroll are untouched. One step per wheel gesture (the decaying tail of a trackpad flick is ignored); a post taller than the screen scrolls natively until its edge is visible; wheel and keys are left alone over the sidebar, dialogs / menus / the gallery, text inputs and fullscreen video.

A **unit** is one cell, or the cells of a thread merged by `collect()`, which measures only a window of cells around the active one (X keeps a long tail of posts in the DOM): `threadLines()` looks (by shape, not by class) in the avatar column for a thin empty bar that ends at the avatar (line above) or starts from it (line below); two post cells with no other cell between them (a "show more replies" cell breaks the chain) belong to one unit when the upper one has a line below **or** the lower one a line above. Only the cell's own posts count (`units.js` drops quote embeds, which nest their own `article`), and only its **first** post can carry a line above and its **last** post a line below: X may draw a whole thread inside one cell (a post and its reply in the 2026 modern build), and that inner join must not link the cell to its neighbours. `localStorage.setItem('xp_debug', '1')` logs what each cell's check found (`X Plus · shorts thread lines`). Everything below (active / prev / next / far marks, centring, stepping, the settle timer, the auto-scroll countdown) works on units; the cells of the active unit share one `transform-origin` (`--xp-shorts-oy`) so the joins stay put while it grows.

The nearest unit to the screen middle gets `data-xp-shorts="active"`, the cells before / after it `prev` / `next` and the rest `far` (opacity per setting: `prevOpacity`, `nextOpacity`; `far` follows the fainter one); `styles/shorts.css` scales / blurs / fades the cell's post surface (`dom.getPostSurface`: the article on the legacy build, the card `div` on the modern one, where the article is narrower than the card; never the cell itself: X positions cells with transforms). X clips the feed inside wrappers as wide as the column, and the card scales about its middle, so at anything over 100 % half of the growth hangs outside and is cut off at the sides: `measureClip()` (read-only, with the other layout reads) collects the clipping ancestors the card would cross — those whose gap to the unscaled card is smaller than the overhang; wrappers that still fit it and any real scroller (`auto` / `scroll`) are left alone — `applyClip()` marks them `data-xp-shorts-unclip` and sizes `--xp-shorts-bleed` from the largest overhang, and `styles/shorts.css` gives them `overflow: clip` with that `overflow-clip-margin`. The margin widens what is painted and hit-tested but not what is scrolled: `clip` makes no scroll container, so no horizontal scrollbar appears and X's tab slide stays clipped but for that small bleed. The margin is only honoured when **both** axes are `clip` (with one axis `hidden` the browser ignores it), hence the shorthand. `nav.js` draws the previous / next buttons (setting `buttons`): a fixed, vertically centred pair at the right edge of `dom.getPrimaryColumn` — in the gap before the right column when it is wide enough, over the feed's edge otherwise — hidden while a dialog / menu is open; `engine.js` feeds it the enabled states on every `update()` and, while an overlay is open, looks again every 500 ms: X may close a sheet in place, without adding a node that the shared scan would see, and the buttons must come back.

`autoplay.js` (setting `autoplay`) is the auto-scroll: one `requestAnimationFrame` loop counts `autoDelay` seconds on the current post (restarted whenever the post changes; frames longer than 100 ms are clipped so a background tab does not skip ahead; paused while the pointer is on the controls or an overlay is open; a non-looping `<video>` longer than the delay extends it) and calls the engine's `step()` when the countdown ends. The engine hands in `cell / moving / blocked / step` so the modules do not import each other. Progress goes to `setRing()` (SVG ring on the "next" button, `nav.js`) and/or a fixed bar over the post's top edge, depending on `autoStyle` (`auto` = ring while the buttons are visible, bar otherwise). The pause is a runtime flag (`isAutoPaused`), not a setting, but it is persisted under its own storage key (`SHORTS_PAUSED_KEY`) so it survives leaving the feed for a post page and a reload; switching `autoplay` off and on clears it (a fresh start runs). The play / pause button under the arrows and the `autoKey` hotkey (a `KeyboardEvent.code`, picked with the `hotkey` settings control; handled in `engine.js`'s key handler, only while `autoplay` is on) flip it, and the button starts auto-scroll when the setting is off. With the bar visible, a small chip at its right end shows the pause state and the key and does the same on click.

`videos.js` keeps video playback to the active post: `update()` calls `syncVideos()` with the cells it currently marks, and it pauses every playing `<video>` inside a cell that is not the active one; a capture-phase `play` listener (`startVideos` / `stopVideos`, bound with the mode) pauses a video that X starts in such a cell. Videos paused this way are remembered in a `WeakSet` and resumed when their cell becomes `active` (X does not restart a video that never left the screen); videos paused by the user or by X are left alone, as are videos outside marked cells (media viewer, gallery).

**Contract with other features** (names in `core/constants.js`): the current cell carries `data-xp-shorts="active"`; the cell's card carries `data-xp-shorts-surface` (the element the look settings style); after it has stayed current for 450 ms (`SETTLE_MS`) it also gets `data-xp-shorts-settled` and the bus emits `shorts:settled(cell)`. With `translateOnlyCurrent` on, `<html data-xp-shorts-focus>` tells `translate/controller.js` that automatic translation may only run for a post inside the active + settled cell (`blockedByShorts`, checked in `enqueueAutoTranslate` and `pumpAutoQueue`); `translateInCell` runs on `shorts:active` and `shorts:settled`, because the visibility observer does not fire again for a post that is already on screen. A post that is active but not settled yet may show only a translation that is already at hand (`hasTranslation`: cache, or the in-memory *warm* store of `translate/api.js`), so arriving at a prepared post swaps the text at once while a post flown past still costs nothing. With `translateNext`, the settle timer also emits `shorts:ahead` for the unit after the current one; `prefetchInCell` then calls `prefetchTranslation` (request now, keep the result for one use for up to 5 minutes, show nothing).

**Performance rules** (the mode runs on every scroll of a page X re-renders constantly): `collect()` measures and marks only `WINDOW_CELLS` cells around the active one (`windowAround` in `units.js`), so the cost does not grow with the posts X keeps in the DOM behind and ahead of the viewport; the window slides with the active post, and one update after a native jump (scrollbar, PageDown) or a recycled anchor falls back to the full list, because the window then no longer covers the screen middle; the settled mark lives in a `Set` (no document query on every change of the current post), and `syncVideos()` walks the marked cells instead of the document; layout reads (`getBoundingClientRect`) happen in `collect()` once per update, and marking uses those rects instead of reading again; the clip measurement (`measureClip`, skipped at 100 %) walks only the current post's ancestors in the same read phase; a step hands the units it has already collected to `update()`, so its first frame costs no second layout read; a wheel event that only continues a decision (the tail of a gesture, anything while we scroll) swallows itself without touching layout; scroll-driven re-marking is throttled (`UPDATE_EVERY_MS`) and skipped while our own tween runs; the tween re-measures its target every few frames and on the last one, and eases with smoothstep — half the peak speed of ease-in-out cubic, so a frame the browser drops moves the page less; thread lines are looked for only near the viewport and cached for seconds with jitter (all cells expiring together made a frame-long spike); the overlay check is cached for 200 ms, and repeated every 500 ms only while an overlay is open (so the controls return when it is closed in place); hover on the controls comes from pointer events, not `:hover` queries every frame; the auto-scroll loop skips redundant style writes and re-measures the bar rarely. In CSS the post's `filter` is **never transitioned**: animating a blur while the page scrolls makes the browser re-rasterise the whole post every frame — in the harness that was ~8 dropped frames per 10 steps against ~2 with the blur switching at once — so transform and opacity carry the motion, the blur snaps with the state, posts further away only fade, and only the three posts on screen get `will-change` (a layer per post X keeps in the DOM is memory the GPU pays for). A video is resumed only after the tween lands, so decoding does not start in the first frames of a step. After a step lands, one correction re-centres the post if the layout moved under it (`scheduleRecentre`).

`<html data-xp-shorts-on>` exists only while the mode is engaged on the current page.

### interface

`rules.js` is a list of declarative rules (`group`, `key`, and one of `css`,
`inArticle(article, memo)` or `find(root)`); `engine.js` writes one generated
stylesheet for the enabled rules and marks JS-found targets with
`data-xp-hide~="<rule>"`. Adding a rule = one entry in `RULES` + its label in the
locales; defaults, schema and the settings switch follow.

Speed rules of thumb, fastest first:

1. **`css`** (a selector or a list, `:has()` / `:only-child` with shallow
   child-combinator chains): no JS, instant, no flash. Prefer it whenever the
   target can be expressed that way. Avoid deep `:has()` and nested `:has()`.
2. **`inArticle`**: per-post finder for what CSS cannot find (text, climbing to
   a wrapper). The engine runs it only for posts that were added or changed,
   synchronously inside its own `MutationObserver` callback (before paint, with a
   per-callback time budget) and takes back marks that stop applying, since X
   reuses DOM nodes. Share work between rules through the `memo` map.
3. **`find`**: page-level targets outside posts (menu, sidebar, composer); runs
   in a throttled pass, never on every mutation.

The feature has no `scan` hook on purpose: the shared debounced scan would be
starved by X's constant DOM churn and walks the whole page.

Post appearance (`posts.js`) is pure CSS as well: cards, gap, inner padding,
text scale and avatar shape are emitted for the timeline cell **and** for the
post opened at `/status/<id>`. The opened post is not in a timeline cell — X
renders it directly under the column first, then moves it into a list — so
those rules are scoped to `<html data-xp-post-page>` (set at document-start and
synchronously from the History API hooks, before X paints the route) and use
the `focalPost` / `focalPostSurface` fragments. The modern surface fragment
follows the article's direct parent, because the post page wraps the painted
card block in a `display: contents` box.

Rules take their selectors from the compat layer: `css` entries are built from
`cssFor()` fragments, `inArticle` / `find` call `dom` capabilities. A rule whose
target exists in one build of the site only (the new-posts pill, the floating
drawers) carries `generations: { modern: false }`; the engine skips it, the
settings switch hides itself, and so does a section with no applicable rule.
The per-rule legacy / modern table is in
[DEVELOPMENT.md](DEVELOPMENT.md#clean-up-rules-per-dom-generation).

### filter

`config.js` is the condition catalog: `FIELDS` (author name, @handle, post
text, language, media, attachment, post flags), each with its operators and
value kind; `LIMITS`; the schema (`filterFields`) and `newRule()` /
`newCondition()`. An operator or enum value that is not valid for its field is
blanked by `sanitizeCondition` during normalization, so a half-edited
condition becomes incomplete rather than broad. `match.js` is the pure
matcher: `conditionProblem` marks a condition `incomplete` or `regex` (such a
condition never matches), `compileRules` drops disabled rules and rules with
no complete condition, and `postMatches` hides a post when **any** rule
matches. A rule has one level: its conditions are combined with
`match: 'all' | 'any'`.

`facts.js` reads one post, read-only: the outer author header and text
(quoted posts excluded), language, media kind, attachments and flags. Text is
emoji-aware — X renders emoji, flags included, as `<img alt>` or
`[role="img"][aria-label]`, so plain `textContent` would lose the very thing
users filter by. The focal post of a `/status/` page is never read; promoted,
verified and context flags are scoped to the outer post and its cell. Every
structure is read through `dom` capabilities, never through a selector of its
own.

`engine.js` marks the whole timeline cell (`dom.getPostCell`) with
`data-xp-filtered`; a generated stylesheet hides
`[data-xp-filtered]:not([data-xp-peek])`. It keeps one `MutationObserver` on
the page, processes added posts synchronously before paint within an 8 ms
budget, and re-checks a recycled cell so a stale mark is taken back. With no
complete rules it disconnects and clears every mark. `previewRule(rule)` marks
matches with `data-xp-peek` — which lifts the hide, revealing an already
hidden post — and returns how many are on screen; `clearPreview()` restores
the page.

`settings.js` renders the Filtering tab: rule cards, the all/any mode,
condition rows built from the catalog and a four-second page preview. It
edits the settings draft directly: structural changes rebuild the list
locally, while text edits only update the draft so typing keeps focus.

`field.records(fields, { max, idKey, idPrefix, sanitizeItem })` is the schema
type behind the rule and condition lists: it normalizes and caps nested
objects, generates stable ids where needed, and runs its per-item sanitizer
after normalization.

### history

`config.js` is the catalog: `DATE_RANGES` (presets plus `custom`), `MEDIA_MODES`
(`any`, `photo`, `video`, `media` = a photo or a video, `none`), `CONTENT_TYPES`
(links, polls, quotes, articles — selected ones match as **any of**),
`filterDefaults()`, the schema (`filterFields`) and the literal i18n key maps
that drive the chips. `filter.js` is the pure half: `isHistoryPage` (exact
`/i/history` or a `/i/history/…` child), `statusTimestamp`, `linkTimestamp`,
`parseIsoDate` / `dateWindow` (inclusive **local** calendar days, open-ended
custom bounds, inverted bounds swapped), `normalizeState`, `isActive`,
`compileState` and `matchesFacts`.

**Dates.** The modern History page renders no `<time>` element, so a post's
date comes from its status id. A status id is a snowflake whose top 41 bits are
milliseconds since 2010-11-04; decode it with a division (`Math.floor(id /
2 ** 22)`), never a bitwise shift, which would truncate a 19-digit id to 32
bits. Ids from the pre-snowflake era, malformed ids, ids dated in the future
and posts without a permalink report an unknown date — and a date filter hides
unknown dates rather than guessing. A legacy `<time datetime>` is preferred
when present. A repost links to the original post, so filtering is by the
original's date.

`bar.js` is the card inserted after the page header (`getPageLeadSlot` returns
`{ row, before }`): search, date chips and From/To inputs, media chips and
Contains chips, plus the shown/total count and an empty hint. It is built once
and patched in place, so typing and chip presses never lose focus; the search
is committed after a short debounce. `engine.js` is the same model as the post
filter: only while a filter is active it observes the page, marks the whole
cell (`data-xp-history-hidden`) through `createCellMarks`, reads posts with the
shared `readPost` facts, and hides matching cells with one generated
stylesheet. With no filter it disconnects, clears the marks and leaves the card
alone, so an ordinary History visit costs nothing beyond the card.

`index.js` registers the feature and its minimal settings tab (enable switch,
explanation and Reset); the filter values themselves live in the card.

### screenshot

`button.js` mounts one camera control per top-level post (`dom.getArticles`) into
the tweet header actions row, reusing `findHeaderActionsSlot` /
`mountHeaderButton` from `translate/placement.js`. It is placed after the
Translate wrapper when that feature is on and works independently of it; the
shared debounced `scan` re-mounts it after X re-renders the header and does
nothing while the feature is off (default). A click opens the capture menu
(`menu.js`) unless the `menu` setting is off; then it copies straight away,
honouring `save`.

```
click → openCaptureMenu(article, btn)         # anchored panel, ui/popup.js content mode
      → Copy image       → deliver('copy')     # ClipboardItem inside the menu click
      → Preview          → deliver('preview')  # render → openGalleryView(blob)
      → Save PNG / JPEG  → deliver('save', { format })
      → Copy text / link → navigator.clipboard.writeText
      → quick options    → updateFeatureSettings('screenshot', …)
      → Screenshot settings… → openSettings('screenshot')
```

`menu.js` builds the panel with `el()` and reuses `openPopup({ content })` for
placement, outside-click / Escape / scroll dismissal and initial focus, so the
X-handler suppression stays in one place. Option changes persist immediately
and keep the panel open; action rows close it first and then capture, which
keeps the clipboard write inside the user gesture. The panel shows the post
handle, the current scale / background, six actions, background swatches
(including an `<input type="color">`), a scale segmented control and an
action-row switch.

```
capturePost(article, overrides)               # modern-screenshot
      → dom.getPostSurface(article)               # the rounded card, or the article
      → ensureCaptureFonts()                      # fonts.js, see below
      → clone → computed styles / fonts / images embedded
      → [data-xp-ui] filtered out; poster-less <video> filtered
      → PNG or JPEG blob
```

`copy.js`'s `deliver(article, btn, action, options)` is the single action
runner: `copy` starts `ClipboardItem({ 'image/png': blobPromise })` inside the
click and falls back to a download; `preview` renders a PNG and opens it in the
photo gallery (`openGalleryView`) so the result can be checked, zoomed, saved
or copied before anything leaves the page; `save` downloads the chosen format;
`text` and `link` use `navigator.clipboard.writeText`. File names follow the
format (`.png` / `.jpg`).

`modern-screenshot` clones the article and renders it through an SVG
`foreignObject`. X's CDNs send `access-control-allow-origin: *` and x.com's CSP
allows `data:`/`blob:` images, so the library's own fetch embeds avatars and
photos; `fetchFn` is the escape hatch if that ever breaks. Fonts are different:
the library reads `@font-face` rules from `document.styleSheets`, but X's CSS
lives on `abs.twimg.com` cross-origin and the browser hides those rules
(`SecurityError`), so the capture silently fell back to system fonts and
re-broke every line under the fixed height. `fonts.js` closes that gap before
the render: it collects the hrefs of unreadable stylesheets, fetches them (the
same CDN CORS allows it), extracts the `@font-face` blocks, resolves their
relative URLs and mirrors them into one same-origin `<style data-xp-fonts>`.
The renderer then finds Chirp like any other same-origin rule and embeds it as
a data URL. The mirror is added once per page and the fetch is bounded, cached
and non-fatal: if it fails the capture still renders, just with system fonts.

The rendered element is `dom.getPostSurface(article)`: on the modern design the
rounded card around the article carries the padding (the article inside it is
narrower), so rendering the article alone lost the padding and put the text on
the image edges; on the legacy design the article is the card. The opened post
also keeps a `display: contents` wrapper between the cell and the card, and
`getPostSurface` descends through it: the wrapper paints nothing and renders an
empty image. The optional action-row trim is measured from the same surface.

`capture.js` resolves the canvas background through `background.js`: `theme`
(default) uses the first opaque page color from `<body>`/`<html>` or above the
article and falls back to the theme's own color (`#ffffff` / `#15202b` /
`#000000`), so a transparent PNG can never be produced by accident; white,
black, transparent and a custom CSS color are also available. The scale comes
from the `scale` setting (`auto` clamps the device pixel ratio to 2–3×). When
the action row is turned off, that row is filtered out and the capture height
is trimmed to its top edge, so the image has no empty gap. JPEG uses
`image/jpeg` at quality 0.92 and, because it has no alpha channel, a
transparent choice falls back to the theme color (`ensureOpaque`). `overrides`
lets the menu use its per-action choices without waiting for a settings
round-trip. Poster videos come from their poster, and a video without one is
filtered out (the renderer would wait for a `seeked` event that never fires)
while its player container keeps a sized block. The render is raced against a
timeout so a stuck renderer still ends in the error toast. The live post is
never mutated.

| File | Role |
|------|------|
| `button.js` | Mount / place / bind the header control; remove all on disable |
| `menu.js` | Capture popover: actions, quick options, settings shortcut |
| `capture.js` | Clone preparation and `domToBlob` options |
| `background.js` | Pure background color parsing / fallbacks (unit-tested) |
| `copy.js` | Action runner: clipboard, download, text / link, toasts, file naming |
| `preview.js` | Render → full-screen gallery preview (`openGalleryView`, blob in memory) |
| `naming.js` | Pure scale / format / file-name rules (unit-tested) |
| `config.js` | Settings access, scoped `t()`, DOM markers, limits |

## Conventions

- Vanilla ES modules, no frameworks. GM APIs are imported from `$`.
- Every element we create uses the `xp-` class prefix and the `data-xp-ui`
  attribute (via `el()`), so scans ignore it; enhanced post text carries
  `data-xp-post`. Storage keys use the `xp_` prefix.
- Features never contain X selectors: they call `dom` from `core/compat` and
  build CSS with `cssFor()`. X knowledge lives in the profiles
  (`core/compat/profiles/`), one per build of the site — see "DOM
  compatibility" above.
- Colors come from `styles/tokens.css` (`var(--xp-*)`), which follows X's
  theme (light / dim / lights-out).
- Errors carry stable `XP-####` codes (`core/debug.js`); verbose traces via
  `localStorage.setItem('xp_debug', '1')`.
