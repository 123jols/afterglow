# How Afterglow is put together

No build step and no npm packages. `index.html` loads classic scripts (not modules, so it also opens from `file://`), each adding to `window.AG`.

| File | What it does |
| --- | --- |
| `js/catalog.js` | `AG.catalog`: demo tracks, the wanted songs, artists, the song index |
| `js/match.js` | `AG.match`: names. Works in the browser and in Node |
| `js/tags.js` | `AG.tags`: reads tags, duration and cover art from files. Browser and Node |
| `js/library.js` | `AG.library`: every track, storage, importing, matching, duplicates |
| `js/player.js` | `AG.player`: sound, video, the three modes, queue. No page markup |
| `js/app.js`, `css/app.css` | Pages, controls, routing |
| `js/studio.js`, `css/studio.css` | The Admin page: `AG.studio.mount(element)`, `unmount()` |
| `server.cjs` | Local server: serves the app, scans and stores media in `media/` |

One page, never reloaded. Routes: `#/`, `#/artist/<name>`, `#/player`, `#/admin`, plus the old `#admin`, `#player` and `#<track id>`.

## A track

`{ id, title, artist, album, year, trackNo, duration, added, hidden, store, art, profile, audio, video, canvas, lines, colors, sound, videoOffset, scene, files }`

- `store`: `demo`, `browser` (IndexedDB) or `server` (files in `media/` or a watched folder).
- `art`, `profile`, `audio`, `video`, `canvas`: a key, or `null`. Never use a key as an address: call `await AG.library.url(track, 'audio')`.
- `lines`: `[{ time, text, end?, words?: [{ time, text }] }]` or `null`, read by `AG.lyrics.parse(source)`. `lyrics` holds words without times. `colors`: three hex colours from the artwork, strongest first, or `null`.
- `sound`: `audio` when the song file is the sound and the video runs silently next to it, `video` when the video's own sound is used in Video mode.
- `videoOffset`: seconds to add to the song's time to get the video's time. Music videos often start with extra footage.
- `files`: `{ audio: { name, size, hash }, … }`, used to find duplicates.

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
- `colors(imageUrl)`: three colours. `align(track)`: `{ offset, confidence }` by comparing the song with the video's sound.

## AG.player

- `current`, `queue`, `playing`, `time`, `duration`, `mode` (`video`, `canvas`, `audio`), `shown` (what is really on screen after falling back), `shuffle`, `repeat`.
- `play(track, queue?)`, `toggle()`, `pause()`, `next()`, `prev()`, `seek(seconds)`, `setMode(mode)`, `setVolume(0..1)`, `add(track)`, `playNext(track)`, `move(from, to)`, `removeAt(index)`.
- `on(event, fn)`: `track`, `state`, `time`, `mode`, `queue`, `error`.
- `levels()`: `{ bass, mid, treble, energy, hit }`, 0 to 1, for visual effects. `attach([video, video])` moves the picture to other elements.
- One deck makes sound at a time. The picture is always muted and follows the sound.
