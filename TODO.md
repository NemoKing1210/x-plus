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

### Done ✓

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
