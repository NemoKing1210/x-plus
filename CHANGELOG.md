# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- History filters: a card on `x.com/i/history` and `x.com/i/history/likes` narrows the list by post date (presets and a custom range), media (photos, video, any media or none), attachments (links, polls, quotes, articles) and free text over post text and author, with a live “shown of total” count and one-click reset
- A project website at <https://nemoking1210.github.io/x-plus/>: a localized landing page and the full documentation in all eight languages
- Photo gallery: a photo wrapped in a link (a promoted or product post) opens in the gallery instead of following the link, with an accent button at the top that names the destination site and opens it; the new “Open linked photos in the gallery” switch (on by default) turns both the interception and the button off

### Changed

- X Plus has its own icon for the userscript, website and READMEs.
- Appearance: the palette now applies to X itself whenever the tab is on, so the “Apply colors to X” switch is gone
- Settings: on a narrow window the panel now spans the whole screen instead of squeezing the page into a sliver next to it; the page waits behind it, and the panel keeps the docked, page-previewing layout whenever there is room beside it

## [0.17.10] - 2026-12-16

### Fixed

- Post screenshots work again on the opened post page: X wraps the post card in a `display: contents` box inside its timeline cell, and the capture targeted that box, which paints nothing, so the image came out empty; the capture now descends through the wrapper to the rounded card

## [0.17.9] - 2026-12-14

### Fixed

- Content width no longer paints over the right column on the new X design: the column now grows inside the grid track X lays it in, and the 1280px app frame grows by the same amount, so the rail and the right column keep their room at every width; hiding the right column frees its track for the feed

## [0.17.8] - 2026-12-14

### Fixed

- Shorts mode stays smooth on a long session: the engine now measures, marks and blurs only a window of posts around the current one instead of every cell X keeps in the DOM, clears settled marks from a tracked set instead of re-querying the document, and pauses videos from the marked window only, so stepping no longer gets heavier the further the feed is scrolled
- Translation no longer aborts its post pass on every scan: the hover-peek badge cleanup iterated a `WeakMap` (which cannot be iterated), so the `TypeError` skipped the re-queue of on-screen posts and the button relabel that follow it

## [0.17.7] - 2026-12-14

### Changed

- The published userscript is readable rather than minified, so Greasy Fork accepts it: `x-plus.user.js` still bundles the sources but keeps its whitespace and names, and a separate `x-plus.user.min.js` is built for direct installs — both share `@name` and `@namespace`, so installing one replaces the other; only `x-plus.user.js` belongs on Greasy Fork

## [0.17.6] - 2026-12-11

### Fixed

- “Hide the site logo” hides the logo on the current X build again: the logo glyph no longer carries the `data-icon` name the rule looked for, and X keeps a second, hidden logo mounted for narrow windows, so only that invisible copy was marked; every logo anchor is marked now
- Cancel and Save in the docked settings panel no longer undo changes made from the page while it was open (a quick action from a post menu, for example), and Save writes only the sections actually edited
- Media downloads retry after X answers with an empty result instead of reusing it until the page is reloaded

## [0.17.5] - 2026-12-10

### Fixed

- The post opened from the timeline keeps its post appearance — cards, gap, inner padding, text scale and avatar shape — from the first frame instead of losing it or flashing it in late: X renders the opened post outside a timeline cell and wraps the painted card block in a `display: contents` box, so the cell-scoped rules missed it or styled a box that paints nothing

## [0.17.4] - 2026-12-01

### Fixed

- Reposts on the new X design get their X Plus controls again: X nests the real post inside a wrapper article that only carries the “X reposted” row, so the screenshot camera fell back to a stray toolbar after the card, the media download button was missing from the action row and filters saw no text; the post inside the wrapper is now the post X Plus works on, with its own header, actions and text
- A repost that X renders as a single article (the “X reposted” row above the post) keeps its controls in the author row again: the context link was taken for the author name, so the camera and Translate buttons fell back to a toolbar under the text and the post was attributed to the reposter; the author block is now found from the post's avatar

## [0.17.3] - 2026-11-29

### Fixed

- A post with no header actions row no longer sprouts an endless column of “Screenshot post” buttons: the fallback control hangs off the post's text root like Translate's, reuses the control already mounted in the shared toolbar, and drops the copies left behind after the post by earlier versions

## [0.17.2] - 2026-11-29

### Fixed

- A quoted post keeps a single Translate button again instead of filling its header with copies: on the new X design the quote wraps an article of its own, so the button-ownership check rejected the quote’s own control on every scan and mounted another one; copies stacked by the previous version are removed on the next pass

## [0.17.1] - 2026-11-29

### Fixed

- Post screenshots keep the post's real font again: X keeps its Chirp `@font-face` rules in a cross-origin stylesheet that the renderer cannot read, so the capture fell back to system fonts, re-broke every line at different positions and clipped or padded the image; the rules are now mirrored into the page so the capture embeds Chirp and matches what the post looks like
- Post screenshots include the rounded card and its padding on the new X design instead of the narrower article inside it, so the text no longer touches the image edges

## [0.17.0] - 2026-11-29

### Added

- Photo gallery: `↑` / `↓` open the previous / next post on the page that has photos without closing the viewer, and the new “Previous / next post with ↑ / ↓” switch under Media → Photo viewer turns it off
- Photo gallery: moving to another post with `↑` / `↓` smooth-scrolls the timeline to that post (instant with reduced motion) and keeps that position on close, so the feed is left where the last photo came from
- Photo gallery: a chevron-up / chevron-down pill above the thumbnails steps to the previous / next post with photos — the same action as `↑` / `↓`, disabled at the ends and hidden when the feature is off
- Photo gallery: videos behind the overlay pause while it is open — including ones X starts meanwhile — and play again on close; videos the user had paused stay paused
- Appearance tab: a theme (auto / light / dim / dark) that the X Plus interface follows even when X is in another one, nine accent presets plus a color picker and hex field, a background of the theme, an accent tint or any color, five font choices with an optional custom stack, glass panels and reduced motion — with readable text, borders and button ink derived from the actual surface; “Apply colors to X” (off by default) repaints X itself through its design tokens on the current build and falls back to background, text and font on the older one
- Settings open as a docked panel on the right that pushes the page aside instead of covering it: every switch, rule and slider is applied to the live timeline at once and the footer marks it “Previewing — not saved”, **Save** keeps the changes and **Cancel** puts the previous settings back; the panel is resizable (drag or arrow keys), remembers its width, keeps a free gap to the content and drops the tab labels when it has to narrow; the settings search moved into the panel header
- The settings tab rail marks the active tab with a soft accent pill that slides between tabs (the label keeps its weight, so the text no longer jumps), the tab icon gives a small pop and the tab content fades in with a short rise
- Settings → **Updates** lists the highlights of every release — new features and other changes worth knowing about — with the full changelog one click away; a dot on the tab marks a release the user has not opened yet, and the seen release is remembered in userscript storage
- Screenshot capture menu: the camera button now opens a popover to copy the post as an image, preview it in the photo gallery, save it as PNG or JPEG, copy its text or link, and change the background, scale and action row on the spot; a “Screenshot settings…” shortcut opens the full tab
- A “Profile hover card” clean-up switch hides the mini profile card X opens when a name or avatar is hovered
- Works with the new X design, with backward compatibility for the previous one: every feature detects which build of the site is running and adapts, so translation, media, screenshots, Shorts, filtering, clean-up and the settings entry keep working through the roll-out

### Changed

- About: the author’s avatar is gone; the name, handle, email and repository link stay
- Screenshot: the camera button opens the capture menu by default; the new “Open the capture menu on click” switch restores one-click copying
- Shorts: the previous / next / auto-scroll controls are one glass toolbar with equal hit targets and roomier spacing, the auto-scroll ring fits inside it, and the tooltips show the hotkeys; the ring disappears while the countdown is paused or off, and a key press flashes the matching button in place

### Fixed

- On the new X design, the floating Grok and chat panels, the “What is happening?” composer and the vertically centred left menu are hidden / placed by their switches again
- Hiding the logo no longer hides the whole left menu on post pages of the new design, and the logo above the home menu is hidden again
- Translation, screenshot and media buttons sit in the post header on the new design, where posts have no `<header>` element
- Media downloads and screenshot names on the new design resolve the post from its permalink, which no longer carries a `<time>` element
- Post cards, dividers, padding and spacing apply to the block X rounds and colours on the new design, not the narrower article inside it
- “Discover more” under a post’s replies and the “Who to follow” module in the feed are hidden again when the section heading has no `role` and shares a cell with the first recommended post
- The X Plus row in the left menu keeps its icon and hover pill on the new design instead of showing a bare label
- The account switcher and the profile row in the left menu are hidden / found again on the new design, where the switcher sits below the nav and the profile row shows a glyph instead of your avatar
- Post spacing is visible again on the new design: the cards move apart instead of padding the inside of the card
- Content width and centred content apply on the new design again, and the centred layout no longer pulls the legacy menu out of its column
- Hiding the reply / repost / like row leaves no empty row behind on either design
- Shorts no longer scales and blurs a quoted post twice, so quotes keep their place inside the focused post
- “Hide feed tabs” on the new design only affects the home timeline and leaves the profile header alone
- A native translation notice or media block that X mounts after the post was first read is hidden / gets its download button on the next scan
- The “Show N posts” switch is hidden on the new design instead of staying on and doing nothing
- “Scroll the feed tabs with the page” no longer dims and blurs the whole timeline on the new design until the next scroll: the un-stuck page header keeps its position for X’s frosted backdrop
- Post action buttons (translate, screenshot, download) no longer go missing while the timeline keeps mutating: a rescan can no longer be postponed forever, removals of our chrome re-mount it, and a button placed under the post moves back into the header row when X mounts it late
- Scrolling is smoother: the photo viewer only looks for its photo while the viewer is open, the fixed dock pills and the Shorts toolbar no longer blur the feed behind them, the clean-up engine no longer re-runs its page-wide rules for every post text re-render, and Shorts stops re-reading the page chrome on every wheel tick and every scan
- Automatic translation retries a post after a failed request instead of marking it done forever, stopping and restarting the mode no longer leaves posts stuck as “queued”, the result panel stops claiming a translation after X removes it, and the hover-peek language badge cleans up when its post leaves the page
- Quick actions in the settings panel and “Backup → Export” now use the saved settings, not an unsaved preview draft, so a quick toggle can no longer persist or export previewed values
- The fifth toast no longer freezes the tab: the oldest toast is dismissed with a bounded loop instead of waiting forever for an asynchronous removal
- Filtering: a timeline cell shared by several posts stays hidden while any of them matches, and the rule preview no longer forces a layout for every matching post
- The screenshot camera button also appears on posts without a header actions row and follows a UI language change
- Feed images are no longer restored on every scan when no image was ever upgraded

## [0.16.9] - 2026-11-29

### Fixed

- Automatic translation no longer leaves the original text on a post or reply that X re-renders while the translation is in flight (opening a post, loading its replies): a translation of text that is no longer there is dropped and the post on screen is translated again, instead of showing the original behind a “Show original” button that marks the post as done

## [0.16.8] - 2026-11-29

### Fixed

- Closing the photo gallery or the settings panel no longer reloads the feed: the scroll lock used to fix the body in place, which collapsed the document height, so X's virtualised timeline threw its cells away and fetched the feed again. The lock now only hides the viewport's overflow, so the page keeps its height and scroll offset, and nothing behind the overlay reloads

## [0.16.7] - 2026-11-29

### Fixed

- Shorts mode no longer cuts the grown post off at the sides: X clips the feed inside a wrapper as wide as the column, so at any scale over 100 % the card lost its edges. The wrappers the card would cross now get an `overflow-clip-margin` sized from the growth, which widens what is painted and hit-tested but not what is scrolled — no horizontal scrollbar appears and the rest of the timeline stays clipped. Below 100 % and with the mode off nothing is touched

## [0.16.6] - 2026-11-29

### Fixed

- Shorts mode scales, blurs and fades the whole post card on the new X design instead of only the content inside it: the look settings now act on the block X rounds and colours, so the card grows together with its text and media, and the neighbour opacity no longer leaves an opaque card behind

## [0.16.5] - 2026-11-27

### Fixed

- The Shorts toolbar comes back after a post's Share sheet is closed: opening the sheet hid it by design, but X closes the sheet in place without adding a node, so no rescan ran and the buttons stayed hidden until the next scroll

## [0.16.4] - 2026-11-27

### Fixed

- The Translate and Screenshot buttons in the post header keep a gap between them instead of sitting edge to edge, and their hover discs no longer reach over the neighbouring button

## [0.16.3] - 2026-11-27

### Fixed

- Shorts mode no longer pulls the next post into the current one when X shows a post and its reply in one card: the reply's inner thread line was read as a link to the following cell, so that unrelated post was highlighted and stepped over together with the card

## [0.16.2] - 2026-11-27

### Fixed

- Content width widens the posts on the new X design too: the setting removed the column's own limit but left X's 600px timeline cap in place, so a wide column still showed a narrow feed

## [0.16.1] - 2026-11-27

### Changed

- Shorts: stepping between posts no longer stutters — the neighbours' blur switches with the post instead of being re-rasterised every frame of the scroll, the motion eases more gently, and a video starts once the step has landed

## [0.16.0] - 2026-11-22

### Added

- Media download: photos can be copied to the clipboard as PNG — a Save / Copy choice on the photo button and in the multi-file picker, plus a copy button in the gallery; browsers without clipboard image support keep the copy option disabled
- Photo gallery: the thumbnail strip scrolls horizontally with the mouse wheel

## [0.15.0] - 2026-11-15

### Changed

- The startup intro is off by default; enable it with General → Startup intro (takes effect after X reloads)

## [0.14.0] - 2026-11-15

### Added

- Filtering: hide posts with custom rules — conditions on the author name, @handle, text, language, media, attachments and flags, combined with AND/OR inside a rule and OR between rules, with a live “Test on this page” preview
- Screenshots: a camera button next to “Translate” copies the post — theme, translated text, media, quote and action row included — to the clipboard as a PNG, with a file download when the browser cannot copy images (off by default); the background, image scale, action row and copy-or-save behavior are configurable, and the page theme is used by default so the image is never transparent

## [0.13.0] - 2026-11-12

### Added

- A short intro plays when the script starts: the page is briefly covered by a dark blurred veil while X Plus applies its settings, then the posts on screen resolve in a wave instead of the clean-up and the injected buttons snapping into place

## [0.12.1] - 2026-11-12

### Fixed

- Interface: “Center the feed on the screen” no longer adds a horizontal scrollbar

## [0.12.0] - 2026-11-12

### Added

- Interface: the “Who to follow” block that X inserts into the timeline can be hidden (Feed → Hide)

## [0.11.0] - 2026-11-12

### Changed

- Shorts mode: auto-scroll waits for the video to actually finish — a late start, buffering or seeking no longer make it jump early
- Shorts mode: pausing the video pauses the auto-scroll countdown, and pausing auto-scroll (button or hotkey) pauses the video; resuming brings both back
- Timeline scanning and the translation cache do less repeated work, so long feeds stay responsive while scrolling and auto-translating
- Interface hide rules are applied before the page first paints; hidden elements no longer flash on load
- The settings and confirmation dialogs keep keyboard focus inside the dialog and focus it when opened

### Fixed

- Shorts mode: a video started by hand stays playing while the countdown is paused, and turning auto-scroll off resumes every video it paused
- Media: switching the timeline photo quality back to "default" (or turning media off) restores X's original image renditions
- Media: GIFs are controlled by the GIF switch even when X serves them as looping videos
- Translation: a post whose text X replaces (edit, "show more") is translated again instead of keeping stale text; emoji-only posts no longer make provider requests

## [0.10.0] - 2026-11-12

### Changed

- Shorts mode: videos play only in the current post — a video that X starts in a neighbouring post is paused at once, a video is paused when you move away from its post and plays again when you come back
- Shorts mode: a paused auto-scroll stays paused after opening a post and coming back or reloading the page; switching auto-scroll off and on again starts it running

## [0.9.0] - 2026-10-20

### Added

- Shorts mode (Shorts tab in settings, or the switch next to the `Ctrl + M` reminder at the bottom left): browse the feed one post at a time like YouTube Shorts (a post and its replies joined by a thread line count as one) — the wheel or `↑` / `↓` (`J` / `K`, `Space`) jumps to the previous / next post and centres it, the current post grows a little and the posts around it are blurred; ↑ / ↓ buttons beside the post work with the mouse; auto-scroll can move to the next post by itself after a set time (waits for longer videos, pauses over the buttons) with a progress ring on the “next” button or a bar over the post, selectable in settings; a key (`P` by default, changeable in settings) pauses and resumes it; automatic translation can be limited to the current post (after it stays in the middle for a moment) to save API requests, with the next post translated in advance and shown only when you get to it; size, blur, the opacity of the previous / next post and transition speed are adjustable
- Translation settings: “Hide translation errors” (on by default) — a failed translation no longer shows “Translation failed. Try again.”, the post just stays untranslated; turn it off to see the message again

## [0.8.0] - 2026-10-18

### Added

- Settings: search across all tabs — type a word (any part of a name, hint or option), pick a result with the mouse or `↑` / `↓` + `Enter`, and the dialog opens the right tab, scrolls to the setting and highlights it; `/` or `Ctrl` / `Cmd` + `K` focuses the search, `Esc` clears it

## [0.7.0] - 2026-10-18

### Added

- Media settings → Photo viewer: “Open photos in the X Plus gallery” — a click on a post photo opens a fast full-screen gallery instead of X’s photo page, so replies and the timeline are not loaded; browse all photos of the post (thumbnails, `←` / `→`, swipe), zoom (also out, below the fitted size) and pan, download a photo or open the original, close with `Esc`

## [0.6.1] - 2026-10-18

### Changed

- Interface hide rules are much faster and no longer flash: simple ones are pure CSS, the rest run only for posts that appeared or changed, before the browser paints, instead of rescanning the whole page every few hundred milliseconds

## [0.6.0] - 2026-10-18

### Added

- Interface settings: the “Post appearance” section is now **Post** and gathers everything about a single post, including its hide switches
- Interface settings → Post: hide avatars (the avatar shape is locked while they are hidden), quoted posts, images, videos, link previews, articles, the “Source language” notice, @handles and the action bar (reply, repost, like, share)

## [0.5.0] - 2026-10-18

### Added

- Interface settings: hide “Discover more” and the recommended posts below the replies on a post’s page
- Interface settings: new “Post appearance” section — posts as cards (outline, filled or shadow, corner radius), space between posts, inner padding, hide dividers, text size and avatar shape, all with a live preview
- Interface settings: hide the floating “Show new posts” button and the “Show N posts” row at the top of the timeline

## [0.4.0] - 2026-10-18

### Added

- Interface settings: hide the Home and X Plus entries in the left menu
- Ctrl + M opens (and closes) the settings from anywhere on X, with a faint translucent reminder in the bottom left corner of the screen (both can be switched off in General → Interface)
- Interface settings: option to hide the whole left menu; its separate switches are greyed out while it is on (X Plus settings stay available from the userscript manager menu)
- Interface settings: hide the floating Grok panel and the floating Chat panel in the bottom right corner separately
- Interface settings: option to hide the whole right column; its separate block switches and the “right column at the screen edge” option are greyed out while it is on
- Interface settings: hide the search box in the right column; the right-column rules now go top to bottom like the page
- Interface settings: hide the feed tabs (For you / Following …) or stop them floating at the top so they scroll with the page
- Interface settings: hide the “What is happening?” post box above the timeline (the compose dialog still works)

### Changed

- Settings preview now outlines the affected block for layout options too (content width, centring, menu and right column placement, menu centring, floating feed tabs)

### Fixed

- Hiding a right-column block (Premium, trends, who to follow, footer links) no longer leaves an empty bordered frame, and the footer links rule matches X's absolute links again

### Removed

- Interface setting “Messages drawer”

## [0.3.0] - 2026-10-18

### Changed

- Interface tab regrouped by place — Feed, Left menu, Right column, Other — each with a “Layout” part and a “Hide” part, with section descriptions and a hint for every non-obvious switch
- Left menu “Hide” list now matches the real menu and its order: Explore, Notifications, Chat, Calls, Grok, History, Creator Studio, Premium, Follower requests, Profile, More (entries X does not show there — Communities, Lists, Bookmarks, Jobs, Verified Orgs — were removed)

### Added

- Interface settings: hide the site logo, the Post button and the account menu in the left menu
- Interface settings: option to centre the left menu items vertically
- Photo viewer: zoom and move photos in the full-screen view — mouse wheel zooms towards the cursor, drag pans, double click toggles zoom, `+` / `-` / `0` keys, pinch and drag on touch screens, a zoom indicator with reset, and the original-quality photo is loaded while zoomed (Media tab → Photo viewer); zooming out and moving at any scale are supported, and an optional subtle grid behind the photo makes transparent and dark images easier to see
- Interface settings: adjustable width of the central content column: a slider plus presets (default, narrow, wide, wider, full width)
- Interface settings: option to move the left navigation menu to the left edge of the screen
- Interface settings: option to move the right column (search, trends, suggestions) to the right edge of the screen
- Interface settings: option to centre the feed exactly in the middle of the screen
- Interface settings: live preview: hovering a setting fades out the dimming and blur behind the dialog and outlines the element on the page that the setting hides (hidden elements are shown while previewing); layout options preview their layout, and a note appears when there is nothing to show on the current page
- Smooth animations: translated text un-blurs and rises into place, the result panel and split view fade in with a shimmer, and the settings dialog, confirmations, popups and toasts animate in (disabled with the system “reduce motion” setting)

## [0.2.1] - 2026-10-17

### Fixed

- The Translate button of an X Article now lands in the header of the article's own post, before the Grok summary button: posts embedded inside the article (each with its own Grok / ⋮) are ignored, and the Grok button is found by its position even when it is labelled in another UI language (e.g. "Составить сводку")

[0.2.1]: https://github.com/NemoKing1210/x-plus/releases/tag/v0.2.1

## [0.2.0] - 2026-10-17

### Added

- **X Articles translation**: a Translate button in the header of the article page next to Grok (a bar above the body when no header is found), or automatic translation on open; title, paragraphs, headings, list items and captions are translated block by block with the configured provider, keeping links, line breaks and bold / italic lines; shown under each block or in place (button / hover peek / split); embedded posts are left untouched; respects the account blocklist, language filters and the cache; works with both the signed-out (Tailwind) and signed-in (draft-js) article markup; new **Translate articles** switch
- Blocks are retried with a growing pause and translated two at a time, so public endpoints that throttle bursts do not break long articles

[0.2.0]: https://github.com/NemoKing1210/x-plus/releases/tag/v0.2.0

## [0.1.0] - 2026-10-17

First release.

### Added

- Feature architecture: features register themselves (`registerFeature`) with a declarative settings schema, optional settings tabs and `init` / `apply` / `scan` / `navigate` hooks; one schema yields defaults, normalization (load / save / import) and the settings UI
- Settings dialog generated from tab specs, with draft editing, live `showIf` visibility, tab badges, Reset / Cancel / Save and a **Backup** tab (JSON export / import)
- **Translation** (port of x-translator): Translate control on posts, replies and quoted posts; button or automatic mode with optional account allowlist; panel or in-place display with *Show original*, hover peek and split view; Google, DeepL, Microsoft, OpenAI-compatible, Yandex and LibreTranslate providers; account blocklist, source-language allow / block lists, native auto-translate detection, post ⋮ menu entries; cache with TTL, usage meter and size budget
- **Media download**: videos, GIFs and photos from the action bar and optionally from buttons over the media; quality rules (best, 1080 / 720 / 480p, smallest, ask), original or large photos, multi-file handling, file name templates, progress toast; anonymous syndication source with a GraphQL fallback for restricted posts
- Optional larger photo renditions in the timeline
- **Interface** clean-up rules: promoted posts, view counts, verified badges, Grok buttons, Who to follow, trends, Premium offers, footer links, left-menu entries and the messages drawer
- Notifications (toasts) with position and duration settings
- UI in 8 languages: English, Russian, Chinese, Spanish, Portuguese, German, French, Japanese
- `npm run check:i18n` (all locales must contain every used key) and a local harness (`npm run harness`) for manual testing

[Unreleased]: https://github.com/NemoKing1210/x-plus/compare/v0.17.10...HEAD
[0.17.10]: https://github.com/NemoKing1210/x-plus/compare/v0.17.9...v0.17.10
[0.17.9]: https://github.com/NemoKing1210/x-plus/compare/v0.17.8...v0.17.9
[0.17.8]: https://github.com/NemoKing1210/x-plus/compare/v0.17.7...v0.17.8
[0.17.7]: https://github.com/NemoKing1210/x-plus/compare/v0.17.6...v0.17.7
[0.17.6]: https://github.com/NemoKing1210/x-plus/compare/v0.17.5...v0.17.6
[0.17.5]: https://github.com/NemoKing1210/x-plus/compare/v0.17.4...v0.17.5
[0.17.4]: https://github.com/NemoKing1210/x-plus/compare/v0.17.3...v0.17.4
[0.17.3]: https://github.com/NemoKing1210/x-plus/compare/v0.17.2...v0.17.3
[0.17.2]: https://github.com/NemoKing1210/x-plus/compare/v0.17.1...v0.17.2
[0.17.1]: https://github.com/NemoKing1210/x-plus/compare/v0.17.0...v0.17.1
[0.17.0]: https://github.com/NemoKing1210/x-plus/compare/v0.16.9...v0.17.0
[0.16.9]: https://github.com/NemoKing1210/x-plus/compare/v0.16.8...v0.16.9
[0.16.8]: https://github.com/NemoKing1210/x-plus/compare/v0.16.7...v0.16.8
[0.16.7]: https://github.com/NemoKing1210/x-plus/compare/v0.16.6...v0.16.7
[0.16.6]: https://github.com/NemoKing1210/x-plus/compare/v0.16.5...v0.16.6
[0.16.5]: https://github.com/NemoKing1210/x-plus/compare/v0.16.4...v0.16.5
[0.16.4]: https://github.com/NemoKing1210/x-plus/compare/v0.16.3...v0.16.4
[0.16.3]: https://github.com/NemoKing1210/x-plus/compare/v0.16.2...v0.16.3
[0.16.2]: https://github.com/NemoKing1210/x-plus/compare/v0.16.1...v0.16.2
[0.16.1]: https://github.com/NemoKing1210/x-plus/compare/v0.16.0...v0.16.1
[0.16.0]: https://github.com/NemoKing1210/x-plus/compare/v0.15.0...v0.16.0
[0.15.0]: https://github.com/NemoKing1210/x-plus/compare/v0.14.0...v0.15.0
[0.14.0]: https://github.com/NemoKing1210/x-plus/compare/v0.13.0...v0.14.0
[0.13.0]: https://github.com/NemoKing1210/x-plus/compare/v0.12.1...v0.13.0
[0.12.1]: https://github.com/NemoKing1210/x-plus/compare/v0.12.0...v0.12.1
[0.12.0]: https://github.com/NemoKing1210/x-plus/compare/v0.11.0...v0.12.0
[0.11.0]: https://github.com/NemoKing1210/x-plus/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/NemoKing1210/x-plus/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/NemoKing1210/x-plus/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/NemoKing1210/x-plus/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/NemoKing1210/x-plus/compare/v0.6.1...v0.7.0
[0.6.1]: https://github.com/NemoKing1210/x-plus/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/NemoKing1210/x-plus/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/NemoKing1210/x-plus/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/NemoKing1210/x-plus/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/NemoKing1210/x-plus/compare/v0.2.1...v0.3.0
[0.1.0]: https://github.com/NemoKing1210/x-plus/releases/tag/v0.1.0
