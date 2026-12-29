# How Afterglow is put together

No build step and no npm packages. `index.html` loads classic scripts (not modules, so it also opens from `file://`), each adding to `window.AG`.

| File | What it does |
| --- | --- |
| `js/catalog.js` | `AG.catalog`: demo tracks, the wanted songs, artists, the song index |
| `js/match.js` | `AG.match`: names. Works in the browser and in Node |
| `js/tags.js` | `AG.tags`: reads tags, duration and cover art from files. Browser and Node |
| `js/library.js` | `AG.library`: every track, storage, importing, matching, duplicates |
| `js/publish.js` | `AG.publish`: reads, checks and writes the public music of Joelito OS. Browser and Node |
| `js/player.js` | `AG.player`: sound, video, the three modes, queue. No page markup |
| `js/afterglow-api.js` | `AG.discover`: asks the Afterglow server about music that is not in the library |
| `js/search.js` | `AG.find`: what somebody means by a search, the order of the answers, suggestions while typing. Shared with Joelito OS |
| `js/quick.js` | `AG.quick`: fast song facts from Apple's public search, kept for a while |
| `js/open-catalog.js`, `js/open-music.js` | `AG.open`: openly licensed music and what may be played. See `PLAYBACK.md` |
| `js/ui.js` | `AG.ui`: icons, covers, sheets, messages, the timeline |
| `js/listener.js` | `AG.me`: favorites, playlists, follows, history, preferences, mixes, forgiving search. Everything stays in this browser |
| `js/pages.js`, `css/app.css` | `AG.pages`: every page of the listener app |
| `js/now.js`, `css/now.css` | `AG.now`: the player bar, the full player, lyrics, queue |
| `js/app.js` | Routing, keys, adding files, start |
| `manage.html`, `signin.html`, `js/manage.js` | The private side. Served only after a sign-in |
| `js/studio.js`, `css/studio.css` | The Manage page: `AG.studio.mount(element)`, `unmount()`, `edit(id)`, `review(files)`. Holds the library, the track editor and the Joelito OS page |
| `afterglow-proxy.cjs` | Passes known questions to n8n and adds the key from `.env`; answers `playable` itself. Also runs as a Vercel function in the portfolio |
| `server.cjs` | Local server: serves the app, scans and stores media in `media/`, writes the public music into the portfolio folder |

One page, never reloaded. Routes: `#/`, `#/search/<words>`, `#/library/<part>`, `#/liked`, `#/artist/<name>`, `#/album/<artist>/<title>`, `#/song/<artist>/<title>`, `#/playlist/<id>`, `#/mix/<id>`, `#/mood/<name>`, `#/genre/<name>`, `#/profile`, `#/settings`, `#/playing`. The old `#/player` and `#/find` still lead to the right page.

## A track

`{ id, title, artist, album, year, trackNo, duration, added, hidden, store, art, profile, audio, video, canvas, lines, colors, sound, videoOffset, scene, files, show, rights, tint, effect, instrumental, published }`

- `store`: `demo`, `open` (openly licensed, played straight from its host), `browser` (IndexedDB) or `server` (files in `media/` or a watched folder). A listener's own files always go to `browser`; only the Manage page (`AG.catalog.manage`) writes to `server`.
- `art`, `profile`, `audio`, `video`, `canvas`: a key, or `null`. Never use a key as an address: call `await AG.library.url(track, 'audio')`.
- `lines`: `[{ time, text, end?, words?: [{ time, text }] }]` or `null`, read by `AG.lyrics.parse(source)`. `lyrics` holds words without times. `colors`: three hex colours from the artwork, strongest first, or `null`.
- `sound`: `audio` when the song file is the sound and the video runs silently next to it, `video` when the video's own sound is used in Video mode.
- `videoOffset`: seconds to add to the song's time to get the video's time. Music videos often start with extra footage.
- `files`: `{ audio: { name, size, hash }, … }`, used to find duplicates.
- `show`, `rights`, `tint`, `effect`, `instrumental`, `published`: see Publishing.

## AG.library

- `ready` (promise), `mode` (`server` or `browser`), `tracks` (all, demos last), `on('change', fn)` / `off`.
- `url(track, kind)`: promise of an address, or `null`.
- `save(track, files = {}, onProgress)`: creates or updates. `files` is `{ audio: File, … }`; a value of `null` removes that part. Resolves to the saved track.
- `remove(id)`. Server files in `media/` go to `media/.trash`. Files in watched folders are never touched, only hidden from the library.
- `importFiles(files, { artist, onItem, onProgress })`: the whole pipeline for any mix of songs, videos, canvas loops, covers, artist photos and `.lrc`. Resolves to `{ added, updated, duplicates, skipped, unmatched }`.
- `wanted()`: `[{ ...song, track, audio, video }]`, with `audio` and `video` true only when a real file is there.
- `scan()`, `folders()`, `setFolders(list)`: server only. `scan()` resolves to counts and `problems`.
- `save()` rejects a file that is already there with `error.duplicate`. Demo songs accept only `lines` and `hidden`.
- `AG.catalog.guest = true` (Joelito OS) skips the server and never asks for permanent storage.
- `portfolio`: `get()`, `choose(path)`, `write({ base, manifest, files }, onProgress)`. Server only.
- `colors(imageUrl)`: three colours. `align(track)`: `{ offset, confidence }` by comparing the song with the video's sound.

## AG.player

- `current`, `queue`, `playing`, `time`, `duration`, `mode` (`video`, `canvas`, `audio`), `shown` (what is really on screen after falling back), `shuffle`, `repeat`.
- `play(track, queue?)`, `toggle()`, `pause()`, `next()`, `prev()`, `seek(seconds)`, `setMode(mode)`, `setVolume(0..1)`, `add(track)`, `playNext(track)`, `move(from, to)`, `removeAt(index)`.
- `on(event, fn)`: `track`, `state`, `time`, `mode`, `queue`, `end`, `error`. `equalize([5 gains] or null)`.
- `levels()`: `{ bass, mid, treble, energy, hit }`, 0 to 1, for visual effects. `attach([video, video])` moves the picture to other elements.
- One deck makes sound at a time. The picture is always muted and follows the sound.

## Music discovery

`AG.discover` → `POST /api/discover/<name>` on `server.cjs` → `afterglow-proxy.cjs` → n8n. The browser never sees n8n or the key. Names: `health`, `search`, `song`, `lyrics`, `artist`, `album`, `video`, `recommendations`, and `charts` (Apple Music's daily list of the most played songs of a country, kept for six hours, asked without n8n), `playable`, which the server answers without n8n.

- Set `N8N_WEBHOOK_BASE` and `N8N_WEBHOOK_KEY` in `.env` (see `.env.example`). Without them search uses Apple's public facts and the open catalogue. Listeners never see a technical message.
- Answers are data. They are shown with `textContent`, and links must be `https`.
- A song gets a Play button in lists only when `AG.open.resolve` finds a recording that may be played here. Other songs can show the artist's official video on their own page (`js/video.js`): YouTube's own visible player, started by the listener, never covered, paused when hidden. Its sound and picture are never taken out of it. On this computer, use `localhost` for these videos: YouTube refuses label videos on `127.0.0.1`. Managing music only works on `127.0.0.1`.
- The lyrics button asks once for a song without lyrics. What it finds is kept for this visit only; an `.lrc` file always wins.
- Whether lyrics are shown is a switch in the n8n lyrics workflow (`lyricsDisplay`). It is off until the owner decides they have the right to show them.

## Publishing

Three collections stay apart:

1. The private library (`media/`, watched folders, or IndexedDB). Nothing leaves it by itself.
2. The public collection of Joelito OS: `assets/data/music.js` and the files in `assets/os/music/` of the portfolio repository.
3. What visitors import into their own browser. Afterglow never sees it.

A track holds what the public version needs: `show` (it belongs in Joelito OS, off by default), `rights` (the owner's statement "I made this or have permission to share it publicly"), `tint` (accent colour, `null` takes it from the cover), `effect` (desktop effect or `null`), `instrumental`. `published` is `{ id, … }`: the public id and the hash of each file last sent, so the next publish updates that entry and sends only files that changed. A new song file, video, canvas loop or cover clears `rights`. The statement is the owner's; Afterglow does not check it.

The flow in Manage, Joelito OS:

1. Load the present collection: from the portfolio folder (server mode) or by choosing `music.js` (browser mode). Songs already there stay until they are taken out.
2. Songs, playlists, the featured playlist and project soundtracks are a plan, kept in `localStorage` (`ag:joelito`). Nothing is written.
3. Review lists every file that becomes public, with sizes and warnings. A song without `rights`, without a song file, or with a file over 100 MB blocks publishing. Over 50 MB, no cover, no lyrics (unless instrumental) and unusual formats only warn.
4. Server mode writes into the portfolio folder. Browser mode gives a `.zip` with the same relative paths; it cannot delete, so the page lists the files to delete by hand.
5. The owner looks at the changes, commits and pushes. Afterglow never runs git.

`AG.publish`:

- `parse(text)`: reads the manifest with a strict reader. It is data and is never evaluated. Throws on anything unexpected.
- `write(manifest)`: the same format including the comments at the top, read back and compared before it is returned.
- `check(manifest)`: ids, paths, colours, effects, references. Refuses private fields: file names, hashes, folders, plain lyrics, `rights`. Fields it does not know are kept.
- `songs(base, tracks, removed)`, `look(track)`, `planOf(manifest)`, `build(…)`: from the library and the plan to `{ manifest, files, report, blocked, gone, drop, changed }`.
- `peaks(blob)`: 120 loudness steps, 0 to z. `cover(blob)`: webp, at most 900 px. `zip(entries)`: a store-only archive.

Artist photos and tracks that only have a video are not published.

Server routes, local only and behind the same `Origin` and `X-Afterglow` checks as the rest:

| Route | What it does |
| --- | --- |
| `GET api/publish` | The chosen folder and its manifest |
| `PUT api/publish/folder` | Choose the folder. It must hold `assets/data/music.js` and `assets/os/music.js` |
| `POST api/publish` | Write. `base` must still be the text on disk, otherwise 409 |
| `GET api/publish/cover/<name>` | A cover the manifest lists |

It writes only `assets/data/music.js` and `assets/os/music/<safe-id>.<ext>`, through temporary files that are swapped in, and puts everything back if a step fails. It never overwrites or deletes a file the old manifest did not list. The old manifest and any replaced or deleted files go to `media/.published/<time>/`.

## Search ranking

`AG.find.explore(words)` asks Apple's catalog once, compares a second country when the best title is not in the chart, and scores every song. The weights are `AG.find.weights`; change them with `AG.find.use({ title: .4 })`.

| Signal | Weight | Where it comes from |
| --- | --- | --- |
| title | .35 | the words that match, with small typing mistakes and forms such as "u" and "you" |
| popularity | .25 | place in the daily chart, otherwise Apple's own order |
| artist | .15 | the artist was typed too, or stands in the chart |
| original | .10 | not a remix, live version, karaoke or tribute, unless that was asked for |
| playback | .10 | a full recording is here |
| personal | .05 | favorites, follows and genres of this device; never sent anywhere |

A signal nobody can know is left out and the rest counts for more. No listener or play counts are shown, because no source gives them. YouTube's results are asked only when somebody opens the videos, and keep YouTube's order.

## Audio only (December 2026)
Afterglow plays sound. There is no YouTube and no music video in the listening pages; `js/video.js` and the `video` question are gone. Notes above about video modes describe what is left in `js/player.js` until its rebuild is finished.
- `js/providers.js` (`AG.providers`): where a song may be played from; see `docs/PROVIDERS.md`. Extra stores: `cloud` (the listener's own server or link) and `audius` (off until switched on; its tracks are not kept between visits). File keys `dir:` (a connected folder) and `web:` (an address). `AG.library.disk`, `addLink` and `touch` serve them.
- `js/song-words.js` (`AG.songWords`): the words of a song, or the reason why there are none. `js/open-lyrics.js` is made by `scripts/build-open-lyrics.mjs`.
- `search` asks Apple's public search first and n8n only when that fails. Limits: `N8N_MAX_PER_MINUTE`, `N8N_MAX_PER_DAY`.
