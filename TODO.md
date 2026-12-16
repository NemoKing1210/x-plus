# X Plus — TODO

Planned, in-progress and recently finished work for X Plus. The format follows
the [todo.md spec](https://github.com/todomd/todo.md): each section is a Kanban
column, `- [ ]` is an open task, `- [x]` is done, and the completed column is
named with `✓`. Metadata sits at the end of a title — `~estimate #scope @owner
yyyy-mm-dd` — and sub-tasks are two-space-indented checkboxes. Two trailing
spaces keep every task on its own line on GitHub.

How to take a task, plan it and close it: [AGENTS.md](AGENTS.md#tasks-and-todomd).
Bug reports and feature discussion live in
[GitHub Issues](https://github.com/NemoKing1210/x-plus/issues); mirror anything
you are about to work on here.

### Todo

- [ ] Live pass with the rebuilt script installed ~2h #test @NemoKing1210  
  - [ ] Install in Tampermonkey, Violentmonkey and ScriptCat: every feature boots, the settings entry appears  
  - [ ] Home → post → replies → back: no duplicate buttons, no stale owners, no new `XP-3002`  
  - [ ] Promoted post, native translate bar, Following/Explore tabs, narrow layout, light / dim / lights-out  
  - [ ] Layout settings (`Content width`, `Sidebar right`, `Center content`, `Hide menu`) change only the feed and menu, not the whole row or the sidebar footer  
  - [ ] `Hide handles` and `Who to follow (sidebar)` on the modern build touch only the handle rows and the module, not the post text or the whole right column  
  - [ ] Photo viewer, X Article, composer, post menu and Shorts on the live modern build  
- [ ] Review UI strings in all eight locales ~1d #i18n @NemoKing1210  
  - [ ] `npm run check:i18n` reports no missing or unused keys  
  - [ ] Native speakers confirm the machine-translated strings  
- [ ] Test the built script in every supported manager and X theme ~1d #test @NemoKing1210  
  - [ ] Tampermonkey, Violentmonkey and ScriptCat install and run  
  - [ ] Light, dim and lights-out themes render the injected UI correctly  
- [ ] Cover every photo of a modern photo grid in the media overlay ~2h #media  
  - [ ] `getMediaHosts` reports one host per media block, so a three-photo grid gets one overlay and `photoIndex` always picks photo 1  
  - [ ] Place one button per photo image (or resolve the clicked image) so each photo downloads its own file and `n` token  
  - [ ] The gallery already enumerates images per host (`photoAt`); reuse that lookup in `media/ui.js`  
  - [ ] Verify on the `/modern` harness grid: photos 1, 2 and 3 download with the right names  
- [ ] Trim the scan-time work left by the audit ~2h #perf  
  - [ ] `translate/post-menu.js` still resolves the menu list (and, for a menu without known words, every article) on each 40 ms mutation burst; keep the resolved handle for the open menu and only run the article fallback when no menu was known before  
  - [ ] `interface/engine.js` runs the page-level rule pass on additions outside posts; it is throttled but still runs while the feed scrolls — skip it during a scroll and run one pass when it settles  
  - [ ] Measure `media/ui.js` and the translate post pass on a long feed with the harness Performance panel before changing them: both still walk every post in the document per scan

### In Progress

- [ ] Add a filter block to the History pages ~4h #history @NemoKing1210 2026-12-12
  - [ ] Why: `x.com/i/history` and `x.com/i/history/likes` are plain post lists with no way to narrow them; a long bookmark / like history cannot be searched by date or content
  - [ ] Outcome: a compact, collapsible filter card between the page header and the list; filters by post date (presets and a custom range), media (photos / videos / any media / none), attachments (links, polls, quotes, articles) and free text over post text or author; shows the match count, remembers filters, resets in one click, works in all themes and locales
  - [ ] Where: new `src/features/history/` (`config.js`, `filter.js`, `bar.js`, `engine.js`, `index.js`), `src/styles/history.css`, a `getPageLeadSlot` capability in both compat profiles, i18n locales, `scripts/check-i18n.mjs`, the harness routes, tests and docs
  - [ ] Post date comes from the status snowflake id (`Math.floor(id / 2 ** 22) + 1288834974657` — a plain division, never a bitwise shift, which truncates a 19-digit id to 32 bits), because the modern page has no `<time>` element; a legacy `<time datetime>` is preferred when present; pre-2010, malformed and future ids and posts without a permalink have no reliable date and never match a date range; a repost is dated by the original post
  - [ ] Hide the whole timeline cell with `data-xp-history-hidden`, reuse `readPost` (`filter/facts.js`) and `createCellMarks` (`filter/cell-marks.js`), and process added posts before paint through the shared `onRecords`
  - [ ] Only observe and count while a filter is active; clear marks, disconnect and remove the bar when leaving the routes or turning the feature off
  - [ ] Done when: `npm run ci` is green, the harness pages exercise every control in light / dim / dark and at phone width, and the slot + post structure are confirmed on real x.com with all eight locales present

### Done ✓

- [x] Open linked photos in the gallery with an accent link button ~2h #media @NemoKing1210 ✓ 2026-12-16
  - [x] Reported: on <https://x.com/NiceCloudLLC/status/2133141612188602586> the promo photo is wrapped in an outbound link and has no media block, so the gallery never opened and a click sent the page to the destination site
  - [x] Cause: `modern.getMediaHosts` falls back to reporting the `<img>` itself as the media host; `photoAt` / `collect` read photos with `host.querySelectorAll(PHOTO_IMG)`, which is empty for an `<img>` host, so no slide was collected
  - [x] `photosOf(host)` (`photos.js`) accepts a host that is the photo, used by `photoAt`, `feedPhotoImages`, `articlePhotoImages` and the gallery's `collect`; `isBlurred` walks past the photo to the post when the host is the photo, so a sensitive-content blur on a wrapper is still honoured
  - [x] `links.js` (`linkOf`, `PHOTO_PERMALINK`) resolves the outbound `http(s)` anchor per photo and skips X photo permalinks and X hostnames; each slide carries `link`
  - [x] The gallery's top bar gained an accent `↗ host` pill (`.xp-gallery__link`, `--xp-accent` / `--xp-on-accent`, hidden when the slide has no link or the switch is off, `target=_blank rel=noopener`); `photoGalleryLinks` (default on) gates both the interception in `onClick` and the pill, so off leaves the click to X
  - [x] `mediaHostAt` also accepts a click on the anchor wrapping an image host; three strings in all eight locales; settings switch under the gallery toggle; harness gained a linked-photo post and a plain photo post on both fixtures
  - [x] Verified: harness (modern + legacy) opens the gallery with the pill and no navigation, ordinary photos show no pill, the switch off follows the link, the screenshot preview has no pill, phone width (390 px) fits; on real x.com the 0.17.10 build fails on that photo (the bug) while the built `linkOf`/`photosOf` logic resolves `nicecloud.com` and the photo host correctly; CSP blocks injecting the rebuilt bundle into x.com, so the live end-to-end click was confirmed on the harness only
  - [x] `npm run ci` green (436 tests), root artifacts rebuilt at 0.17.10 with the new behaviour in `[Unreleased]`

- [x] Fix post screenshots on the opened post page ~30m #screenshot @NemoKing1210 2026-12-16 ✓ 2026-12-16
  - [x] Reported: taking a screenshot of a post stopped working
  - [x] Cause: on the opened `/status/<id>` page X renders `li[data-index] > div.contents > card > article`; `getPostSurface` returned the cell's first child (`div.contents`, `display: contents`, 0×0), and `modern-screenshot` produced an empty 54-byte PNG (the menu opened, the preview stayed blank and the saved image was invalid); the timeline has no such wrapper, so captures there still worked
  - [x] `modern.getPostSurface` now descends through `display: contents` wrappers to the painted card, matching the CSS `focalPostSurface` rule; `test/compat-profiles.test.js` pins the wrapped shape
  - [x] Verified live on x.com: the opened post produced an empty 54-byte image before the fix; unwrapping the `contents` box produced a valid 1468×1798 PNG, and the rebuild carries the fix; `npm run ci` green (419 tests) and the root artifacts rebuilt at 0.17.10
- [x] Fix Content width painting over the right column ~1h #interface @NemoKing1210 2026-12-14 ✓ 2026-12-14
  - [x] Reported: increasing Content width makes the right column overlap the feed on the new X design
  - [x] The column is a grid item in a track X sizes from `--x-main-column-width` (600px); setting `main`'s width left that track in place, so the extra width overflowed it and painted over the right column (reproduced live: 18px at 1000px, 418px at 1400px), and the 1280px app frame never grew to make room
  - [x] `contentWidthCss` sizes the track (`minmax(0, width)`) and grows the app frame by the same amount (`width + 680px`), so the rail and the right column keep their room; the column is capped at `100%` of its parent instead of the viewport
  - [x] The modern profile gained flat `contentRow` / `contentFrame` fragments (no nested `:has()`, no match on legacy markup); hiding the right column frees its track in the generated rules
  - [x] Verified on real x.com at 750 / 1000 / 1200 / 1400 with the right column in flow, pinned and hidden: zero overlap and `scrollWidth` equal to the viewport; with the column hidden the feed reaches the full chosen width
  - [x] Tests pin the track, the frame, the hidden-sidebar variant and the parent cap; docs, changelog and README badges updated; `npm run ci` green (418 tests) and the root artifacts rebuilt at 0.17.9
- [x] Clear the hover-peek badges from a real iterable ~15m #translate @NemoKing1210 2026-12-14 ✓ 2026-12-14
  - [x] `translate/display.js` declares `peekUiByPost` as a `WeakMap`, but `prunePeekBadges()` iterated `peekUiByPost.keys()` — a `WeakMap` has no `keys()`, so every scan threw a `TypeError` and the rest of `scanPosts()` (the auto-queue re-check and the button relabel) was skipped; seen on the harness with 10 posts (`__errs`)
  - [x] The weak registry stays, and a tracked `Set` of the posts with an open badge gives `prunePeekBadges()` something to iterate; showing adds and hiding removes, so the set only holds posts whose badge is open
  - [x] `test/translate-peek.test.js` pins the iterable and the add / delete symmetry; the harness reports no `peekUiByPost` error at boot or after 400 cells are added, and `npm run ci` is green
- [x] Keep Shorts mode smooth after a long scroll ~1h #shorts @NemoKing1210 2026-12-14 ✓ 2026-12-14
  - [x] Reported: after scrolling through the feed in Shorts mode for a while, stepping became laggy; X keeps a long tail of posts in the DOM, and every ~10 Hz update measured, marked and blurred all of them
  - [x] `collect()` now measures and marks only `WINDOW_CELLS` cells around the active one (`windowAround` in `units.js`); the window slides with the active post, and a native jump (scrollbar, PageDown) or a recycled anchor falls back to the full list because the window no longer covers the screen middle
  - [x] Settled cells are cleared from a tracked `Set` instead of `document.querySelectorAll` on every change of the current post
  - [x] `syncVideos()` walks the cells `update()` currently marks, not `document.querySelectorAll`; the `play` guard is unchanged
  - [x] `test/shorts-units.test.js` covers the window bounds and `test/shorts-window.test.js` pins the bounded collect, the set-based settle clear and the windowed video sync; `npm run ci` green, version 0.17.8
- [x] Keep the post appearance on the opened post ~2h #interface @NemoKing1210 2026-12-10 ✓ 2026-12-10
  - [x] Reported: opening a post from the timeline drops the card / gap / padding / text scale applied to the feed, sometimes for a moment (a flash) and sometimes for good
  - [x] Cause: every `postView` rule is scoped to the timeline cell (`li[data-index]`) and the modern surface fragment `li[data-index] > div:has(article)`; the opened post is first rendered directly under the column (no cell), and once X settles it into a list the extra `div.contents` wrapper makes that fragment point at a `display: contents` box that paints nothing (confirmed live: `pushState` lands ~274 ms before the article exists, and the settled wrapper measures 0×0)
  - [x] Fix with CSS only: a `<html data-xp-post-page>` route marker set at document-start and synchronously on History API / popstate navigation, profile `focalPost` / `focalPostSurface` fragments, and a modern surface fragment that follows the article's direct parent
  - [x] Covered with tests: `postsCss` emits the focal rules only under the marker (and not for the peek preview), the modern surface skips the `contents` wrapper, no nested `:has()`, and `isPostPage` / `syncPostPage` track `/status/<id>` and its sub-routes
  - [x] Checked on real x.com with the generated CSS injected: the focal card, tint, 16 px radius and 8 px margins are already there at 50 ms (before the list settles) and unchanged at 1.6 s; feed cells still paint 8 surfaces, none on a `contents` box
  - [x] `npm run ci` green (378 tests) and the root artifacts rebuilt at 0.17.5; a pass with the installed build stays in the Todo column above

- [x] Stretch the settings panel to the full screen on narrow windows ~1h #settings @NemoKing1210 2026-12-03
  - [x] Reported: on a narrow window the docked rail squeezed the page into an unusable sliver, so the settings panel should take the whole screen
  - [x] `dock.js` gained `DOCK_FULL` (720) and `useFullDock()`; below it the panel spans the viewport (`is-full`: width 100% of the fixed dock, no page shift, no resizer) instead of narrowing further
  - [x] The compact rail is derived from the effective width, so the full panel keeps its tab labels down to 400px and drops them only below that
  - [x] The stale `xp-dialog-in` scale on `.xp-settings` in `motion.css` is gone: it fought the dock's own slide-in transform and off-centred the full panel
  - [x] `test/settings-dock.test.js` pins the threshold and the full-mode CSS; `npm run ci` green and the root artifacts rebuilt
  - [x] Checked in the harness at 400, 500, 600, 719, 720, 730, 760 and 900px in the dark theme: the mode switches at 720, the panel is flush to the window and the page is no longer shifted there

- [x] Give X Plus its own icon across the site, userscript and READMEs ~30m #site @NemoKing1210 2026-12-03
  - [x] Redraw `site/src/assets/favicon.svg` as a legible X and plus at favicon sizes and use it in the userscript metadata
  - [x] Add the shared icon to the generated header of all eight READMEs
  - [x] Run root CI and site checks, and inspect the icon at favicon and README sizes

- [x] Add a project website with a localized landing and full documentation ~1d #site @NemoKing1210 2026-12-03
  - [x] `site/` (Eleventy) builds `/{locale}/` and `/{locale}/docs/` in all eight languages
  - [x] The docs are generated from the localized READMEs with canonical anchors; the landing links to every feature
  - [x] `.github/workflows/pages.yml` deploys `site/_site`; the `site` CI job builds it on PRs
  - [x] Pages source is documented as GitHub Actions; READMEs carry the Website badge
  - [x] `npm run ci` and `cd site && npm test && npm run build` are green

- [x] Fix X Plus controls on reposted posts on the modern build ~1h #compat @NemoKing1210 2026-12-01
  - [x] Reported: on a repost the screenshot button sat in a toolbar after the card, the nested post had no controls, and media / filtering ignored it
  - [x] Cause: X wraps a repost in a wrapper `<article>` (the “X reposted” row) around the real post article; modern `getArticles` dropped the nested article, so every article-based feature worked on the empty wrapper
  - [x] `getArticles` now returns the canonical post of each cell (a wrapper folds into the post it nests, a quote stays out); the new `getPostRoot` capability exposes the same mapping, screenshot nesting and the filter's `topLevelArticle` use it, and the interface mutation pass re-checks the owning post
  - [x] Shorts reads the canonical list (`cellPosts` no longer drops a nested post), and the screenshot pass removes a fallback toolbar left beside a wrapper
  - [x] Follow-up report: X also renders a repost as one article, with the “X reposted” row sharing the post's article; the context link came first in document order and was taken for the author name, so the header slot was lost again and the author handle read as the reposter's — `getAuthorHeader` now only accepts a name link in the block that holds the post avatar
  - [x] `test/compat-profiles.test.js`, `test/filter-articles.test.js`, `test/screenshot-nesting.test.js` and `test/shorts-units.test.js` cover the mapping (the flattened repost included); the `/modern` harness has a card for each repost shape; `npm run ci` green; ships as 0.17.4

- [x] Stop posts without a header row from growing a column of screenshot buttons ~45m #screenshot @NemoKing1210 2026-11-29
  - [x] Reported: some posts (promoted, photo, thread) kept adding “Screenshot post” buttons until a full block of copies filled the space under the post
  - [x] Cause: the fallback called `ensureToolbar(article)`, but that helper re-places its bar after a *text root*; it adopted Translate's in-post toolbar and moved it out, Translate rebuilt its own on the next scan, and the camera button then lived outside the article, so `ensureButton` mounted another one every scan
  - [x] The fallback now anchors to `dom.getPostText(article)` (the article itself only when the post has no text), `findExistingButton` reuses the control mounted in the shared toolbar, and `removeDuplicates` drops stacked copies and the stray toolbars left after the post
  - [x] The fallback control handles clicks from a capture listener on the toolbar: Translate's own capture handler stops the event before it reaches the button
  - [x] `test/screenshot-lookup.test.js` plus the source checks cover the lookup; harness `/legacy` and `/modern` keep one camera button per post after repeated scans, including the cleanup and no-text cases
  - [x] `npm run ci` green and the root artifacts rebuilt; ships as 0.17.3

- [x] Stop a quoted post from growing a column of Translate buttons ~30m #translate @NemoKing1210 2026-11-29
  - [x] Reported: in some posts a Translate button kept appearing until a vertical stack of copies filled the quote
  - [x] Cause: on the new X design a quote frame wraps an `<article>` of its own; `getTranslateButton` compared each candidate with the article around the *scope* (the frame answers the outer post) instead of the article around the *text root* (the quoted one), so the quote’s own button failed the ownership check and `ensureButton` mounted a new one on every scan
  - [x] `buttonBelongsToArticle` now takes the article of the text root, and `getTranslateButton` keeps the first match, removing any duplicates an earlier pass or version left in the same post
  - [x] `test/translate-ownership.test.js` covers the new-design quote and the legacy case; harness `/modern` after 8 s shows exactly one button per text root (the quote previously had three), `/legacy` one per text root too
  - [x] `npm run ci` green and the root artifacts rebuilt; ships as 0.17.2

- [x] Keep the post's font in screenshots ~1h #screenshot @NemoKing1210 2026-11-29
  - [x] X keeps its Chirp `@font-face` rules in a cross-origin stylesheet (`abs.twimg.com`), so `modern-screenshot` could not read them, fell back to system fonts, re-broke every line at different positions and clipped or padded the capture under the fixed height
  - [x] New `screenshot/fonts.js` mirrors the unreadable stylesheets' `@font-face` blocks into one same-origin `<style data-xp-fonts>` before the render, resolving relative URLs; fetched once per page, bounded at 4 s and non-fatal
  - [x] `capturePost` awaits it inside the existing capture deadline; `test/screenshot-fonts.test.js` covers rule parsing, URL resolution, sheet selection, dedupe and the injected style
  - [x] Reproduced on a standalone page with the real cross-origin Chirp stylesheet: before the mirror the capture wrapped differently from the page, after it matched line for line
  - [x] Reproduced on a live x.com post: the modern article sits inside a padded 16px card (`dom.getPostSurface`), so the capture had no padding and the text touched the edges; `capturePost` now renders the surface (the article is still the legacy card) and trims the action row relative to it
  - [x] ARCHITECTURE and CHANGELOG `[0.17.1]` updated; `npm run ci` green and the root artifacts rebuilt

- [x] Full performance and reliability audit ~4h #perf @NemoKing1210 2026-11-29
  - [x] Scanner: bounded debounce (`SCAN_MAX_WAIT_MS` 1 s), removals of our chrome and additions inside enhanced posts are relevant, per-scan epochs let the compat resolver share page answers and negative element lookups
  - [x] Photo viewer input only queries the page while the viewer is open; Shorts caches the chrome nodes, collects the timeline once per step, ignores input inside our own UI and skips the idle autoplay stop
  - [x] Removed the always-on `backdrop-filter` from the dock pills, the Shorts toolbar and the reveal animation; the interface page pass no longer reruns for removals inside posts; feed-image restore is gated on an actual upgrade
  - [x] Translate: a failed automatic post retries after a minute instead of being marked done, stopping clears the queue flags, a fallback placement moves back into the header when it appears, only on-screen posts are re-queued, relabelling happens on locale/settings changes only, the peek badge self-cleans and a removed result panel no longer claims a translation
  - [x] Settings: quick actions and export use the persisted snapshot, a failed backup file read shows a toast, and a theme event can no longer undo the appearance being applied
  - [x] Filter: a shared thread cell stays hidden while any post matches; the rule preview writes all marks before reading layout
  - [x] Screenshot: the camera button falls back under the post when there is no header row, follows the UI language and asks `dom` for nesting
  - [x] The fifth toast no longer freezes the tab; every fix has a test (`npm test`: 346), `npm run ci` green

- [x] Add on-screen previous / next post buttons to the photo gallery ~45m #media @NemoKing1210 2026-11-29
  - [x] The bottom control row now holds a chevron-up / chevron-down pill beside the zoom pill (`xp-gallery__postnav`, `xp-gallery__pbtn`), built with `iconButton` and the existing `chevronUp` / `chevronDown` icons
  - [x] Both buttons call the same `goPost(±1)` as the keys, so they get the slide swap, the smooth post scroll and the video handling for free; tooltips / labels carry the shortcuts
  - [x] `updatePostNav()` hides the pill when `photoPostNav` is off or the view has no article (screenshot preview), and disables each button when `neighbourPost` finds no post with photos in that direction; it runs on open and after every post step
  - [x] Three strings (`galleryPostNav`, `galleryPostPrev`, `galleryPostNext`) in all eight locales; READMEs, ARCHITECTURE and CHANGELOG `[Unreleased]` updated
  - [x] Harness on both builds: buttons enabled / disabled at the ends, next → single-photo post, previous → grid, hidden with the setting off, layout checked in a screenshot; `npm run test` (313), `check:readmes`, `build` and `verify:artifacts` green

- [x] Smooth-scroll the timeline to the post reached with ↑ / ↓ in the gallery ~30m #media @NemoKing1210 2026-11-29
  - [x] `scrollToPost` in `post-nav.js` scrolls the target post's cell (`dom.getPostCell`, falling back to the article) to the middle of the page with `behavior: 'smooth'`; `gallery.js` drops to `'auto'` when `prefers-reduced-motion` is set
  - [x] `keepPageScroll()` in `ui/scroll-lock.js` lets the open lock adopt the new offset; the gallery calls it in `destroy()` only after a post step, so a gallery that did not move still restores the pre-open position
  - [x] `test/media-post-nav.test.js` covers the cell / article target, the smooth and reduced-motion options and a missing target; `test/scroll-lock.test.js` covers the kept offset and the no-lock case
  - [x] READMEs, ARCHITECTURE and CHANGELOG `[Unreleased]` updated; `npm run ci` green and the root artifacts rebuilt
  - [x] Harness: `↓` moved the document from 0 to ~1.6k with the post centred, `↑` centred the grid post again, and closing kept the offset instead of jumping back

- [x] Pause every video while the photo gallery is open ~30m #media @NemoKing1210 2026-11-29
  - [x] `pause-videos.js` pauses every video that is playing when the gallery opens and remembers it; a capture-phase `play` listener pauses any video X starts while the overlay is up
  - [x] Closing the gallery resumes only the videos this pause stopped that are still connected and still paused; videos the user had paused stay paused, and the listener is removed
  - [x] `gallery.js` holds one release function for the view's lifetime and calls it in `destroy()`, so settings passes, navigation and Escape all restore playback
  - [x] `test/media-pause-videos.test.js` covers pause, restore, a late `play`, user-paused videos and disconnected / ended ones
  - [x] READMEs, ARCHITECTURE and CHANGELOG `[Unreleased]` updated; `npm run ci` green and the root artifacts rebuilt
  - [x] Harness: a fake playing video is paused on open and played on close, and a `play` event dispatched while the gallery is up is paused at once

- [x] Switch posts with ↑ / ↓ in the photo gallery ~2h #media @NemoKing1210 2026-11-29
  - [x] `post-nav.js` walks `dom.getArticles(document)` from the article the gallery opened on to the nearest post in the pressed direction whose own photos can be shown; the first / last post stops quietly
  - [x] `photos.js` gained `articlePhotoImages` (own media hosts only — video hosts, quoted posts and sensitive-content photos are skipped) and owns the moved `isBlurred` helper
  - [x] `gallery.js` keeps the article and post context in its state, rebuilds the thumbnail strip in place and swaps slides / counter / preview on `ArrowUp` / `ArrowDown` with the zoom reset; `←` / `→` still browse the current post, and an external `openGalleryView` preview has no article so nothing moves
  - [x] New `photoPostNav` field (default on) and its Media → Photo viewer switch (shown with the gallery); strings in all eight locales
  - [x] `test/media-post-nav.test.js` covers direction, skipped posts, quote / video hosts and the ends; `test/media-photos.test.js` covers `articlePhotoImages`
  - [x] Both harness fixtures gained a single-photo post after the grid; verified `↓` grid → single photo and `↑` back, the boundaries, `←` / `→` in the new post, and that turning the switch off leaves `↓` without effect
  - [x] READMEs, ARCHITECTURE and CHANGELOG `[Unreleased]` updated; `npm run ci` green and the root artifacts rebuilt

- [x] Add an Appearance tab: themes, accent presets, backgrounds, fonts and effects ~1d #appearance @NemoKing1210 2026-11-29
  - [x] New `field.color` + pure `src/utils/color.js` (hex normalize, mix, luminance, contrast, on-accent text; `ensureContrast` adjusts only as far as needed so muted text stays muted)
  - [x] `features/appearance` (`order: 28`): theme (auto/light/dim/dark, forced through `core/theme.js`), accent presets + picker, theme/tint/custom background with readable text, font stacks (UI + optionally X), glass surfaces, reduced motion
  - [x] Site skin through X's `--x-*` tokens from the modern compat profile (`getThemeTokens()`); body fallback for the legacy build; one generated style + three `<html>` attributes, fully removed on disable/cancel
  - [x] `color` settings control (native swatch, hex field, preset swatches) in the renderer/search, `palette` icon, `tokens.css` contrast tokens (`--xp-accent-ink`, `--xp-on-accent`, `--xp-warn-ink`), existing accent text and halos moved onto them
  - [x] Strings in all eight locales, updates item, READMEs, ARCHITECTURE, DEVELOPMENT harness notes, CHANGELOG `[Unreleased]`
  - [x] Unit tests (color, palette, engine, forced theme, CSS, profiles); harness `?theme=` + `?settings=` seeds; headless checks on legacy + modern, light/dim/dark; `npm run ci` green

- [x] Keep auto-translated replies translated when X re-renders them ~1h #translate @NemoKing1210 2026-11-29
  - [x] Reported: opening a post showed the replies translated, but by default the original was shown with a “Show original” button (the button said the post was translated while the text was X's again)
  - [x] Cause: X replaces the reply text root / its content while the request is in flight (conversation pages render and re-render replies); the translation was painted onto a detached or changed node, the button kept `data-xp-state="shown"`, and `enqueueAutoTranslate` then treated the post as done
  - [x] `runTranslate` records the text length and drops the run when the node is gone or its text changed, resetting the button and re-queueing the node on screen
  - [x] `resetStaleButton`/`postShowsTranslation` in `controller.js` reconcile a “shown” button with the text it belongs to on every pass; the button and toolbar now follow the current text root through a `WeakMap` instead of the element captured when the listener was bound
  - [x] `npm run ci` green and the root artifacts rebuilt; harness: translate a post, swap its text root for a fresh one and add a node to trigger a scan — the post is translated again instead of staying original

- [x] Add an Updates page with per-release highlights and a new-content dot ~3h #settings @NemoKing1210 2026-11-29
  - [x] `settings/updates.js` holds the ordered `RELEASES` list (version, optional date, `upcoming` flag, i18n item keys); only milestones a user notices go there, fixes and small changes stay in `CHANGELOG.md`
  - [x] New Updates tab (`tabs/updates.js`) renders a card per version — version, date or “Upcoming” chip, highlight bullets — plus a hint and a link to the full changelog
  - [x] The tab declares `navBadge()`; `panel.js` puts a dot on its rail icon (and adds “New” to the tooltip) while a released version newer than the stored one is listed, and refreshes the badges after the tab renders
  - [x] Opening the tab stores the newest **released** version in `xp_updates_seen_v1` (userscript storage, `localStorage` in the harness), so the dot stays off until a newer release ships; an `upcoming` block never marks itself seen, so the dot still appears when that version is released
  - [x] Strings in all eight locales, `updates` added to the i18n checker’s namespaces, `test/settings-updates.test.js` covers version ordering, first run, seen/unseen and the upcoming rule
  - [x] README tab lists, alt texts and the settings screenshot, ARCHITECTURE, CHANGELOG `[Unreleased]`; `npm run ci` green and the root artifacts rebuilt; verified in the harness (dark and light, full and compact rail, first run shows the dot, opening the tab clears it, the seen value is stored, a lower stored value brings it back)

- [x] Settings as a docked side panel with live preview ~1d #settings @NemoKing1210 2026-11-29
  - [x] The panel is a full-height rail on the right; the page is pushed by `body` padding (rail width + 16px gap) and stays scrollable, so the timeline can be watched while a setting changes
  - [x] `previewSettings(next)` normalizes and announces settings without persisting; edits apply after a 120 ms debounce, **Save** persists, **Cancel** / Escape / close restores the snapshot taken on open, and the footer shows “Previewing — not saved”
  - [x] Never an overlay: `dock.js` keeps at least 600px for the page and shrinks the rail down to 340px, below 400px the tab rail drops its labels (`is-compact`); no scrim, scroll lock or focus trap
  - [x] Resizable from the left edge by drag or arrow keys (Home / End); the width is persisted in `xp_settings_dock_v1`, kept through window resizes and never lets the panel touch the content
  - [x] `<div role="complementary">` instead of `<aside>`, navigation buttons with `aria-current` instead of `role="tab"`: X's own sidebar and feed-tab CSS no longer repaint the panel
  - [x] Escape closes only when no visible X dialog or menu is open (`isVisible()`); `/` and Ctrl / Cmd + K focus the search, which now sits in the panel header between the title and the close button (results replace the tab content)
  - [x] The tab rail marks the active tab with a soft accent pill that slides between tabs (`moveInk()` follows `offsetTop`/`offsetHeight`, so it works in the compact rail too); no bold on selection, a small icon pop and a fade-and-rise on the tab content
  - [x] `test/settings-dock.test.js` pins the clamp, the page minimum and the dock CSS; `npm run ci` green; harness checked at 1920, 1440 and 1024 in the dark, dim and light themes
  - [x] New English screenshot, ARCHITECTURE and all eight READMEs updated, changelog entry under Unreleased

- [x] Stop the feed from reloading when the gallery closes ~1h #media @NemoKing1210 2026-11-29
  - [x] The modal scroll lock fixed the body (`position: fixed` + `top: -scrollY`), which collapsed the document from ~13 000px to one screen; X's virtualised timeline dropped its cells and refetched on unlock
  - [x] The lock now only hides the viewport's overflow (`html`, not `body`): the document keeps its height and scroll offset, so nothing behind the overlay is reloaded — and hiding the body's overflow under the locked root collapsed it just the same
  - [x] Verified live: with the old lock the document went 13 835 → 1 000px, 13 → 9 cells and new requests on close; with the CSS-only lock the height, the cells and the request count stay put through open → wheel → Esc, and X's own wheel scrolling leaves the page alone while our dialog is open
  - [x] Unit tests pin the CSS (no body rule, no fixed positioning) and the counted lock (root class only, offset restored only if something moved it); harness: gallery opens, wheel zooms without scrolling the page, closing clears the class
  - [x] Changelog, version 0.16.8 and README badges updated

- [x] Stop the grown Shorts post from being cut off at the sides ~1h #shorts @NemoKing1210 2026-11-29
  - [x] X clips the timeline inside a `relative overflow-hidden` wrapper as wide as the column; the card scales about its middle, so at 120 % a 734px card became 881px and lost ~66px per side
  - [x] `measureClip()` collects, with the other layout reads, the clipping ancestors the card would cross (gap smaller than the overhang; scrollers skipped), `applyClip()` marks them `data-xp-shorts-unclip` and sizes `--xp-shorts-bleed`
  - [x] `shorts.css` gives the marked wrappers `overflow: clip` plus `overflow-clip-margin`: the margin widens paint and hit-testing only, and `clip` makes no scroll container, so no horizontal scrollbar appears and X's tab slide stays clipped but for that bleed; the margin is only honoured with both axes `clip`
  - [x] Wrappers that still fit the card are left alone, nothing is marked at 100 % or with the mode off, and marks / the variable are cleared in `clearMarks()`
  - [x] Modern harness fixture gained X's clipping wrapper (`.feed-clip`, cards inset 8px); verified at 120 %: one mark, bleed 55px, the card paints and hits 40px outside the wrapper, `scrollWidth` unchanged against the mode off; legacy fixture unchanged (no wrapper, no marks)
  - [x] Verified the same geometry on the live modern page (wrapper 750px, card 734 → 881, bleed 70px, hits outside the wrapper, no horizontal scrollbar); CSS test pins the rule; changelog, version 0.16.7, docs and READMEs updated
- [x] Make the Shorts look settings affect the whole post card on the modern build ~1h #shorts @NemoKing1210 2026-11-29
  - [x] `scale`, `blur`, `prevOpacity` and `nextOpacity` styled the `<article>`, but on X's 2026 design the rounded card is the cell's inner `div` and the article inside it is narrower, so the card stayed put and only its content grew / faded
  - [x] New `dom.getPostSurface(article)` capability: the article on the legacy build, the cell's direct-child card on the modern one
  - [x] The engine marks each unit cell's card with `data-xp-shorts-surface`; `styles/shorts.css` applies the effects to that mark and no longer to `article:not(article article)`
  - [x] Quote embeds stay out by construction (the surface is the cell's own card, not a nested article); profile and CSS tests pin it; docs, changelog and version 0.16.6 updated
  - [x] `npm run ci` green and root artifacts rebuilt; verified in the harness on both fixtures (`/legacy` and `/modern`): the card carries the scale / fade / blur, the article keeps `transform: none`, steps re-mark the new card, hidden non-post cells stay untouched, and the marks clear when the mode is off
- [x] Turn the screenshot button into a capture menu ~6h #screenshot @NemoKing1210 2026-11-27
  - [x] The camera click now opens an anchored popover instead of capturing at once: copy image, preview in the photo gallery, save PNG, save JPEG (quality 0.92, transparent falls back to the theme colour), copy post text and copy post link
  - [x] Preview renders the post to a PNG and opens it in the full-screen gallery (`openGalleryView`), where the in-memory blob can be zoomed, saved or copied without re-fetching; the view is marked external so media settings scans do not close it
  - [x] Quick appearance options persist immediately while the menu stays open — background (theme / white / black / transparent / custom colour) and scale (auto / 1× / 2× / 3×) — plus the action-row switch and a shortcut into Settings → Screenshot
  - [x] `ui/popup.js` gained a custom-content mode (`content`, `className`, `role="dialog"`, first-control focus) on top of the existing placement, outside-click, Escape, scroll and X-handler dismissal; the media menu is unchanged
  - [x] New `screenshot/menu.js`; `copy.js` reduced to one `deliver(article, btn, action, { format })` runner that keeps the clipboard write inside the click gesture; `capture.js` accepts per-action overrides
  - [x] New “Open the capture menu on click” switch (default on); turning it off restores one-click capture and shows the existing “Save as a file” switch
  - [x] `naming.js` resolves `.jpg`/`.png`; unit tests cover the extension helper, `ensureOpaque` and `toHexColor`
  - [x] Strings in all eight locales, READMEs, `CHANGELOG.md` `[Unreleased]` and `docs/ARCHITECTURE.md` updated; `npm run ci` green; harness checked on legacy and `/modern` (all actions, persistence, dismissal, keyboard, three themes, narrow width)
- [x] Bring the Shorts toolbar back after a post's Share sheet closes ~0.5h #shorts @NemoKing1210 2026-11-27
  - [x] Opening the Share sheet puts a dialog on screen, so `update()` hides the toolbar by design; X closes the sheet in place, which adds no node, so the shared scan never ran and the buttons stayed hidden until the next scroll
  - [x] While an overlay is open, the engine now re-reads it every 500 ms (dropping the 200 ms cache) and updates, so the controls return whether the sheet was hidden or removed; the poll stops once no overlay is open
  - [x] The harness now mounts a Share dialog from the share button and closes it in place; checked there: the toolbar hides on open and returns after both an in-place close and a removed sheet, and the next button still steps
  - [x] Changelog, version, README badges and the root artifacts updated to 0.16.5
- [x] Give the post header buttons breathing room ~0.25h #interface @NemoKing1210 2026-11-27
  - [x] The Translate and Screenshot wrappers (`.xp-header-action`) sat edge to edge — 20px buttons with 34px hover discs — so the icons nearly touched
  - [x] `translate.css` spaces adjacent header wrappers by 8px, the smallest gap that keeps a hover disc off the neighbouring button
  - [x] Verified in the harness `/modern` with both features on: wrappers 28px apart, icons visibly separated, quote rows unchanged; released as 0.16.4
- [x] Fix Shorts pulling the next post into a post-and-reply card ~1h #shorts @NemoKing1210 2026-11-27
  - [x] X's 2026 build draws a post and its reply inside one cell; `threadLines()` read the first post's inner line below as a link to the next cell, so the unrelated post after the card became part of the unit and was highlighted with it
  - [x] Only the cell's first post can carry a line above and only its last post a line below; `shorts/units.js` drops quote embeds, so the inner join no longer links neighbours
  - [x] Unit test pins the cell-post selection; ARCHITECTURE updated; released as 0.16.3
  - [x] Verified on the live modern Following feed (no multi-cell units; a card with two posts stays one unit) and in the harness with a grouped card injected: the post after it stays `next`
- [x] Fix Content width leaving X's 600px timeline cap on the new design ~0.5h #interface @NemoKing1210 2026-11-27
  - [x] The column grew to the chosen width, but the posts stayed inside X's `max-w-[var(--x-timeline-max-width,600px)]` wrapper, so 750px looked like ~550px
  - [x] The modern profile now exposes that wrapper as `contentCap`, so `contentWidthCss` drops its max-width like the legacy atomic cap
  - [x] Verified live at 750px: `main` 750px, timeline wrapper 748px, article 716px, no horizontal scroll
  - [x] Unit tests pin the fragment and the generated rule; docs and changelog updated, released as 0.16.2
- [x] Add a clean-up switch for the profile hover card ~0.5h #interface @NemoKing1210 2026-11-27
  - [x] `chrome.hoverCard` hides the mini profile card X opens on hover on both DOM generations
  - [x] Legacy target is the floating container (`hoverCardParent` / `HoverCard`); modern target is the Base UI portal recognised by the profile's follower links, or its banner in a card without them
  - [x] Verified on the live modern page: the generated selector hides the open card and leaves an open post menu alone
  - [x] Switch sits under Interface → Floating panels; label and hint in all eight locales; docs, READMEs and changelog updated
  - [x] Unit tests pin the fragments; `npm run ci` green and root artifacts rebuilt
- [x] Ship user-visible fixes as patch releases ~0.5h #chore @NemoKing1210 2026-11-27
  - [x] `AGENTS.md`, `CONTRIBUTING.md` and `docs/DEVELOPMENT.md`: a `fix` / `perf` change moves the patch version with the change, a feature waits in `[Unreleased]` for the next minor
  - [x] The Shorts smoothness fix is the first one shipped this way (`0.16.1`, README badges and root artifacts rebuilt)
- [x] Make Shorts steps smooth when the feed scrolls ~2h #shorts @NemoKing1210 2026-11-27
  - [x] Measured the step in the harness: animating `filter: blur()` cost ~8 dropped frames per 10 steps, against ~2 when the blur snaps
  - [x] The post transition animates only transform and opacity; the blur switches with the state, and `will-change` no longer reserves a filtered layer
  - [x] The tween eases with smoothstep (half the peak speed of ease-in-out cubic) and assigns `scrollTop` directly
  - [x] A step reuses the units it collected, the nav pulse restarts on the next frame instead of forcing a layout in the input handler, videos resume after the tween lands, and the auto-scroll bar is not rewritten while hidden
  - [x] Unit test pins the non-animated filter; architecture notes and changelog updated; `npm run ci` green
  - [x] Released as 0.16.1 with the rebuilt root artifacts
- [x] Fix the timeline shading from the un-stuck feed tabs ~1h #interface @NemoKing1210 2026-11-26  
  - [x] With “Scroll the feed tabs with the page” on, the modern build shaded the whole timeline at the top of the page until the next scroll  
  - [x] The marked element is X's page `<header>`; setting it to `position: static` dropped it as the containing block of its absolutely positioned frosted backdrop, which then sized against the viewport  
  - [x] The tabs are un-stuck with `position: relative` instead: same flow, but the header keeps its position for its backdrop; verified on the live page (backdrop 1059px → 0)  
  - [x] Unit test pins the relative rule; changelog and docs updated, `npm run ci` green  
- [x] Fix the defects the DOM compatibility audit found ~3h #compat @NemoKing1210 2026-11-26  
  - [x] CSS wrappers no longer nest `:has()`: the action-bar and drawer wrappers match the modern build again, and the content column is sized without growing the box around it, so the centred feed keeps its place  
  - [x] Negative capability answers are no longer cached, so a native translate bar or media block mounted after the first scan is still found  
  - [x] `element-list` answers stay with the owning profile instead of being unioned with the other generation  
  - [x] The modern nav / column / sidebar fragments exclude the legacy markup, and the modern sidebar excludes dialogs  
  - [x] Feed tabs are `/home`-only and the tab block, not the sticky header, is hidden; the “Show N posts” rule is marked legacy-only  
  - [x] Shorts styles only the top-level article; the DOM API excludes the legacy wrapper `<main>`; documented profile fallbacks are implemented  
  - [x] Filtering resolves the focal post once per pass; unused compat exports, the duplicated Shorts hotkeys and the dead spec references are removed  
  - [x] Unit tests for every fix, docs and changelog updated, `npm run ci` green  
- [x] Restyle the Shorts controls as one toolbar ~1h #shorts @NemoKing1210 2026-11-26  
  - [x] Previous / next / auto-scroll share one glass pill with equal 40px targets and the progress ring inside it  
  - [x] Tooltips show the hotkeys (K / J and the auto-scroll key), and a key or wheel step flashes the matching button in place  
  - [x] The ring is hidden while the countdown is paused or off, so an empty circle never sits around the next button  
- [x] Fix the defects the live modern pass reported ~4h #compat @NemoKing1210 2026-11-26  
  - [x] The logo above the home menu is hidden without touching the nav column; post headers are rebuilt from the display-name link on the `<header>`-less markup  
  - [x] The permalink without a `<time>` element resolves media downloads and screenshot names again  
  - [x] Card radius, fill and dividers apply to the cell's hover surface, not the narrower article inside it  
  - [x] “Discover more” and “Who to follow” blocks are found without `role="heading"`, including the cell that also holds the first recommended post  
  - [x] The X Plus menu row keeps its icon and pill, and rows flattened by the earlier build are rebuilt  
  - [x] The account switcher below the nav and the profile row are matched again  
  - [x] Post spacing moves the card on the modern build instead of padding inside it  
  - [x] Unit tests for each fix, the modern fixture mirrors the live post shape, docs and changelog updated, `npm run ci` green  
- [x] Restore every feature on X's 2026 DOM with versioned compatibility profiles ~2d #compat @NemoKing1210 2026-11-26 ✓ 2026-11-26  
  - [x] `core/compat` resolver, generation detection, report, CSS unions and `XP-3001..XP-3004` diagnostics  
  - [x] Legacy and modern DOM profiles with every capability implemented  
  - [x] Feature modules migrated to `dom.*`; no X selectors left outside the profiles  
  - [x] Modern harness fixture, docs, changelog and a full verification pass  
- [x] Cut the next release once `[Unreleased]` has user-visible changes ~1h #chore @NemoKing1210 2026-11-22  
  - [x] Bump `version` in `package.json` and move the `[Unreleased]` notes under it  
  - [x] Run `npm run ci` and `npm run readmes`; commit the rebuilt root artifacts  
- [x] Let photos be saved or copied to the clipboard ~2h #media @NemoKing1210 2026-11-22  
  - [x] Save / Copy menu on the photo button and in the multi-file picker; copy button in the gallery  
  - [x] PNG conversion with clipboard-image support detection; errors surface as toasts  
- [x] Add `TODO.md` and document the task workflow in `AGENTS.md` 2026-11-22  
