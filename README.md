# X Plus

<!-- xp:readme -->
<p align="center">

<img src="https://raw.githubusercontent.com/NemoKing1210/x-plus/main/site/src/assets/favicon.svg" width="72" height="72" alt="X Plus">

</p>

<p align="center">

[![CI](https://github.com/NemoKing1210/x-plus/actions/workflows/ci.yml/badge.svg)](https://github.com/NemoKing1210/x-plus/actions/workflows/ci.yml)
[![Website](https://img.shields.io/badge/website-nemoking1210.github.io-1d9bf0?style=for-the-badge&labelColor=0f1419)](https://nemoking1210.github.io/x-plus/)
[![Install userscript](https://img.shields.io/badge/Install-userscript-0f1419?style=for-the-badge&labelColor=1d9bf0)](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/x-plus.user.js)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)](https://github.com/NemoKing1210/x-plus/blob/main/LICENSE)
[![Version](https://img.shields.io/badge/version-0.17.10-green?style=for-the-badge)](https://github.com/NemoKing1210/x-plus/blob/main/CHANGELOG.md)

</p>

<p align="center">

**English** · [Русский](https://github.com/NemoKing1210/x-plus/blob/main/README.ru.md) · [中文](https://github.com/NemoKing1210/x-plus/blob/main/README.zh.md) · [Español](https://github.com/NemoKing1210/x-plus/blob/main/README.es.md) · [Português](https://github.com/NemoKing1210/x-plus/blob/main/README.pt.md) · [Deutsch](https://github.com/NemoKing1210/x-plus/blob/main/README.de.md) · [Français](https://github.com/NemoKing1210/x-plus/blob/main/README.fr.md) · [日本語](https://github.com/NemoKing1210/x-plus/blob/main/README.ja.md)

</p>
<!-- /xp:readme -->

A userscript for [X](https://x.com) that adds **in-place post translation**,
**video / GIF / photo download**, a set of **interface clean-ups** and a full
**appearance editor** — all configurable from one settings panel that follows
X's light / dim / lights-out theme.

It works with both the current X design and the previous one: the script
detects which layout the page is running and adapts automatically.

> Not affiliated with X Corp. / Twitter.

## Screenshots

Captured with the built userscript in a real, signed-in x.com session.

![X Plus settings panel with the General, Translation, Screenshot, Media, Shorts, Appearance, Interface, Filtering, Cache, Backup, Updates and About tabs](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots/settings-panel.png)

| | |
|---|---|
| ![A Russian post translated in place, with Show original and the camera button](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots/translation.png)<br>**Translation** — in place, with *Show original*, the camera button and the image kept in place | ![Shorts mode with the current post centred and its neighbours blurred](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots/shorts.png)<br>**Shorts** — one post at a time, arrow buttons, blurred neighbours |
| ![The download picker listing 1080p, 720p, 360p and 270p renditions with their bitrates](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots/media-download.png)<br>**Media download** — every rendition with its bitrate, or best / a resolution cap / smallest | ![The Filtering tab with rules and conditions](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots/filtering.png)<br>**Filtering** — a rule builder with conditions on author, text, language, media and flags |
| ![The Appearance tab with a violet accent, a tinted background and the colors applied to X](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots/appearance.png)<br>**Appearance** — themes, accent presets, backgrounds, fonts and effects, for X Plus and optionally for X itself | |

Also: X Articles translated paragraph by paragraph, a post copied to the
clipboard as a PNG, photos in the fast gallery, and every clean-up rule
previewed by hovering it.

## Install

1. Install a userscript manager — [Tampermonkey](https://www.tampermonkey.net/),
   [Violentmonkey](https://violentmonkey.github.io/) or
   [ScriptCat](https://scriptcat.org/).
2. Install from the raw URL (the script updates itself from `main`):

```
https://raw.githubusercontent.com/NemoKing1210/x-plus/main/x-plus.user.js
```

| Manager | Path |
|---------|------|
| Tampermonkey | Dashboard → **Utilities** → **Install from URL** |
| Violentmonkey | Dashboard → **+** → **Install from URL** |
| ScriptCat | **Install from URL** with the raw URL |
| Manual | Open `x-plus.user.js`, copy it, create a new script and paste |

Open the settings from the **X Plus** entry in X's left menu or from the
userscript manager's menu command.

## Features

### Translation

Same engine as [x-translator](https://github.com/NemoKing1210/x-translator):

- **Translate** control in the header of every post, reply and quoted post
- **X Articles**: the Translate button in the article header (next to Grok) translates it paragraph by paragraph (title, lists and captions included) — links, line breaks and bold headings survive; shown under each paragraph or in its place
- Modes — on button click, or **automatic** as soon as a post is visible
  (optionally only for selected accounts)
- Display — **replace** the text in place (default), or a separate panel with *Show
  original*, *peek original on hover* or a *split* original + translation view
- Providers — Google (no key), DeepL, Microsoft, OpenAI-compatible, Yandex,
  LibreTranslate
- Per-account blocklist, source-language allow / block lists, skip posts that
  X already auto-translated, entries in the post's ⋮ menu
- Translation errors (“Translation failed. Try again.”) are hidden by default — a switch
  brings them back
- Link- and emoji-aware: URLs and hashtags survive translation intact
- Local cache with TTL, usage meter and soft size budget

### Screenshots

- Camera button next to **Translate** in the post header opens a capture menu
- **Copy image** puts the post — as it appears on the page, including the current
  theme, translated text, media, quote and action row — on the clipboard as a PNG
- **Preview** opens the result in the built-in photo gallery first — zoom in,
  then save or copy from there
- **Save image** downloads the post as PNG or JPEG (JPEG is lighter; a
  transparent background becomes the theme color)
- **Copy text** and **Copy link** grab the post’s text or permalink
- Quick options right in the menu: background (page theme, white, black,
  transparent or any color), image scale (auto, 1×, 2×, 3×) and the action row;
  changes persist
- **Screenshot settings…** opens the full tab; the menu itself can be turned off,
  so one click copies straight away (and *Save as a file* downloads the PNG)
- Videos and GIFs are captured as their poster frame
- When the browser cannot put images on the clipboard (Firefox), the PNG is
  saved as a file instead
- Off by default

### Media download

- Button in the post's action bar and (optionally) over each video / photo
- Videos, GIFs and photos; quoted posts included
- Video quality: best, up to 1080 / 720 / 480p, smallest, or **ask every time**
  (picker lists every rendition with its bitrate)
- Photos in original or large quality; each photo can be saved or copied to the clipboard as PNG; several files → ask or download all
- File name template: `{user}` `{id}` `{date}` `{time}` `{n}` `{quality}`
  `{type}` `{text}`
- Progress toast; works without a login via X's public syndication endpoint
  and falls back to your session for posts it does not return
- Optional larger photos while browsing the timeline; switching back to "default" (or turning media off) restores X's own renditions
- Photo gallery (opt-in): a click on a post photo opens a fast full-screen gallery instead of X's photo page — no replies or timeline are loaded; all photos of the post with thumbnails (the strip scrolls with the wheel), `←` / `→` (also `↑` / `↓` or the buttons above the thumbnails for the previous / next post with photos, which the page follows with a smooth scroll), swipe, zoom, download, copy to the clipboard and open-original; videos behind the gallery pause while it is open (Ctrl / Cmd / Shift-click still opens X's viewer)
- Linked photos (opt-in): a photo wrapped in a link (a promoted or product post) also opens in the gallery instead of following the link, and the top bar gets an accent button naming the destination site that opens the link; the switch is on by default
- Photo viewer zoom: wheel, drag, double click, `+` / `-` / `0`, pinch on touch screens

### Shorts mode

Browse the feed one post at a time, like YouTube Shorts (opt-in).

- The mouse wheel or `↑` / `↓` (also `J` / `K`) jumps to the previous / next post and centres it (`Space` goes forward, `Shift` + `Space` back)
- Automatic translation (Translation → automatic mode) can be limited to the current post — it starts after the post has stayed in the middle for a moment, so posts you scroll past cost no API requests; the next post can be translated in advance (one request, nothing is shown until you get to it) so the swap is instant (on by default; the Translate button still works everywhere)
- Videos play only in the current post: the ones in the neighbouring posts stay paused, and a video is paused when you move away from its post (it plays again when you come back)
- Round ↑ / ↓ buttons beside the current post step to the previous / next post with the mouse
- Posts joined by a thread line (a reply under its post, a self-thread) count as one post: they are highlighted, centred and stepped over together
- The current post grows a little, the posts around it are blurred; size, blur, the opacity of the previous / next post and transition speed are adjustable
- Auto-scroll (opt-in): moves to the next post by itself after a set time (1–60 s); a video longer than that keeps its post until it has actually played to the end (a late start, buffering or a seek cannot make the jump early), and the countdown waits while the pointer is on the arrow buttons. Pausing the video pauses the countdown, and pausing auto-scroll pauses the video; resuming brings both back. Progress is a ring around the “next” button, or a bar over the top of the post when the buttons are hidden — the indicator can be switched in settings; the play / pause button sits under the arrows, and a key (`P` by default, changeable in settings) pauses and resumes it — next to the bar a small chip shows the key; a pause is remembered, so it stays in place after opening a post and coming back or reloading the page (turning auto-scroll off and on again starts it running)
- Turn it on in settings (Shorts tab) or with the switch next to the `Ctrl + M` reminder at the bottom left
- Works in feeds (Home, profiles, search, lists), not on a post page; a post taller than the screen scrolls normally until its edge is reached

### Interface

Toggle-based clean-up rules: promoted posts, view counts, verified badges,
Grok buttons, the post box and feed tabs, the *Who to follow* block X inserts
into the timeline, the right column (search, Premium offer, trends,
*Who to follow*, footer links), left-menu entries (logo, Explore,
Notifications, Chat, Calls, Grok, History, Creator Studio, Premium, Post button,
account menu …) and the floating Grok / Chat panels and the mini profile card
that opens when you hover a name or avatar.
Hover a setting to preview it: the dimming and blur fade out
and the affected element on the page behind it is outlined (shown
if it is currently hidden).

When the startup intro is enabled in General, a short intro frosts the page
while the settings are applied, then lets the posts on screen fade in one after
another — the clean-up and the injected controls never snap into place. It is
off by default and follows the `prefers-reduced-motion` preference.

A separate **Post** section styles a single post and its parts: posts as cards (outline,
filled or shadow, adjustable corner radius), space between posts, inner padding,
no dividers, text size, avatar shape (circle, rounded or square) and hiding of
avatars, quoted posts, images, videos, link previews, articles, the “Source language” notice, @handles, the action bar, view counts, verified badges and the Grok button.

### Appearance

Make X Plus — and optionally X itself — look the way you want.

- **Theme:** Auto (follow X), Light, Dim or Dark; the choice applies to the
  X Plus interface immediately, even when X is in another theme
- **Accent:** nine presets plus a color picker and a hex field; hover, soft
  highlights, borders and the text on filled buttons are derived from it so they
  stay readable
- **Background:** the theme's own, a tint of the accent, or any color — text,
  muted text, borders and elevated surfaces adapt to it
- **Fonts:** match X, system UI, serif, monospace or your own font stack, for
  X Plus and optionally for X
- **Effects:** glass (blurred) panels, menus and toasts, and reduced motion for
  the X Plus interface
- **Whole-page styling:** the palette is applied to X itself, through its design
  tokens on the current X build and as background, text and font on older builds
- Every choice previews live in the docked panel; **Cancel** restores the
  previous look, and turning the tab off removes every trace

### Filtering

A rule builder for hiding posts you do not want to see, separate from the
Interface clean-up.

- Each post is hidden when it matches **any** rule; inside a rule, conditions
  are combined with **all** (AND) or **any** (OR)
- Conditions on the author name, @handle, post text, language, media (photo,
  video or GIF), attachments (link card, quoted post, poll, article) and
  flags (promoted, verified author, repost / pinned context)
- Text operators: contains / does not contain, whole word, starts / ends with,
  exactly / not exactly, empty / not empty, regular expression
- Emoji-aware: a flag or emoji in an author name or post text is matched as you
  see it
- **Test on this page** outlines and counts the matching posts — including ones
  already hidden — before you save
- Hiding happens live while you scroll and takes the whole post cell away, so no
  empty gap stays behind; the focal post on a post page is never hidden
- Master switch and a switch per rule

### History filters

A filter card on your **Bookmarks** (`x.com/i/history`) and **Likes**
(`x.com/i/history/likes`) pages, between the page header and the list.

- **Date:** any time, today, the last 7 / 30 / 90 days, this year, or a custom
  From–To range (inclusive, in your local calendar)
- **Media:** photos, video, any media, or posts without media
- **Contains:** links, polls, quotes or articles — a post matching any selected
  kind is kept
- **Search:** every term must appear in the post text, the author name or the
  @handle
- The card counts the loaded posts it is showing out of the total, collapses to
  its header, and **Reset** clears every filter in one click; filters persist
  until you change them, and the feature has its own switch in Settings →
  History
- Dates come from the post itself: the current page shows no timestamp, so the
  card reads the creation time encoded in X's post id; posts from before 2010
  have no such date and a date filter leaves them out

### Settings

- Open / close them with **Ctrl + M** (a faint reminder sits in the bottom left corner;
  switch it off in General), the left-menu entry or the userscript manager menu
- Tabs: **General · Appearance · Translation (incl. provider) · Screenshot ·
  Media · Shorts · Interface · Filtering · History · Cache · Backup · Updates · About**;
  the panel docks on the right and pushes the page aside, so every change shows
  up at once — **Save** keeps it and **Cancel** restores what you had; on a
  narrow window the panel takes the whole screen instead of squeezing the page
- UI languages: English, Русский, 中文, Español, Português, Deutsch, Français,
  日本語 (or automatic)
- Notifications: on / off, corner, display time
- **Backup:** export / import all settings as JSON, reset to defaults
- **Updates:** the highlights of every release, with a dot on the tab when
  something new has arrived since your last visit

## Limitations

- Article translation keeps links, line breaks and bold / italic **lines**; bold or italic words inside a sentence are rendered as plain text in the translation.
- Only **MP4** renditions can be saved. Videos that X publishes as an HLS
  stream only are reported as not downloadable.
- The GraphQL fallback for restricted posts depends on X's internal API and may
  break when X changes it; the primary (syndication) path does not.
- X changes its markup often. If a button, hiding rule or placement stops
  working, the selectors to adjust are listed in
  [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#verifying-x-selectors).
- Translation requests go to the provider you pick (Google by default) from
  your browser. API keys stay in your userscript storage — they are included in
  the JSON export, keep that file private.

## More Plus scripts

The same approach — one settings panel, the same look — for other sites.

| Script | What it does | Install |
| --- | --- | --- |
| [Steam Plus](https://github.com/NemoKing1210/steam-plus) | Translation and a settings panel for the Steam Store and Community. | [Install](https://raw.githubusercontent.com/NemoKing1210/steam-plus/main/steam-plus.user.js) |
| [YouTube Plus](https://github.com/NemoKing1210/youtube-plus) | Hides the clutter and improves the player. | [Install](https://raw.githubusercontent.com/NemoKing1210/youtube-plus/main/youtube-plus.user.js) |
| [GitHub Plus](https://github.com/NemoKing1210/github-plus) | A settings panel and a fullscreen gallery for images in rendered Markdown. | [Install](https://raw.githubusercontent.com/NemoKing1210/github-plus/main/github-plus.user.js) |
| [Letterboxd Plus](https://github.com/NemoKing1210/letterboxd-plus) | External film ratings and interface improvements. | [Install](https://raw.githubusercontent.com/NemoKing1210/letterboxd-plus/main/letterboxd-plus.user.js) |
| [Backloggd Plus](https://github.com/NemoKing1210/backloggd-plus) | Extra game information and a richer interface. | [Install](https://raw.githubusercontent.com/NemoKing1210/backloggd-plus/main/backloggd-plus.user.js) |

## Development

```bash
npm install
npm run build      # build + refresh x-plus.user.js / x-plus.user.min.js / x-plus.meta.js
npm run ci         # i18n + README checks + build + verify artifacts
npm run harness    # mock x.com page for manual testing
```

Architecture, how to add a feature / provider / clean-up rule, and the release
checklist: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md),
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md), [AGENTS.md](AGENTS.md).

## License

[MIT](LICENSE)
