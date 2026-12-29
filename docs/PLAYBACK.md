# What Afterglow may play

Finding music and playing music are separate. Search can know any song. Afterglow plays only these kinds, always in its own player:

1. Files in your library.
2. Recordings that their artist or label published under a Creative Commons licence.
3. Recordings from a source the listener connected, such as a music server or Audius. [PROVIDERS.md](PROVIDERS.md) lists every source, its terms and its limits.

Everything else shows as not available, with playable songs next to it. No sound is taken from services that do not allow it.

## How it is decided

`AG.providers.resolve(song)` asks all sources in order. For the first two kinds it uses the following.

`AG.open.resolve({ title, artist }, tracks)` gives `{ playable, playbackType, track }`. `playbackType` is `library` for your own file, which always wins, `authorized` for the open catalogue, or `null`.

| Part | What it does |
| --- | --- |
| `js/open-catalog.js` | The hand-picked catalogue, made by `node scripts/build-open-catalog.mjs --check` |
| `js/open-music.js` | `AG.open`: `tracks`, `search(query, { signal, limit })`, `local(query, limit)`, `related(track, limit)`, `resolve(song, tracks)` |
| `POST /api/discover/playable` | Finds more, with `{ query }` or `{ title, artist }`. `afterglow-proxy.cjs` answers this itself, without n8n |

The answer of `playable` is `{ success, results, provider: { status } }`. A result has `id, title, artist, album, artwork, durationMs, playable, playbackType, hasVideo, hasLyrics, audio, genre, licence, source`. `hasLyrics` is `null` because it has not been looked up. When the source is down the list is empty and `provider.status` says why.

The sound goes straight from its host to the browser. It never passes through n8n or the Afterglow server.

## Catalogue tracks

A catalogue track has the fields of a library track plus `genre`, `moods`, `licence`, `source` and, for videos, `poster` (a wide picture). `moods` come from the tags and genre of the release. Nobody listened to choose them.

Show the artist, the licence with its link and the source with its link somewhere on the song, for example in its options. The licences ask for this.

Covers are kept in `assets/open-*.webp`, at most 800 px and some cropped to a square. The originals are up to 4 MB each.

## Sources and their terms (read on 29 December 2026)

**Internet Archive**, used for the catalogue and for search. Its [terms](https://archive.org/about/terms) give access in general "for scholarship and research purposes only". For material with a declared Creative Commons licence they add that "you may use the content according to the terms and conditions of the applicable license", as far as you trust the person who declared it. The terms say nothing about playing files directly from another page. Search is limited to the `netlabels` collection, where labels publish their own releases, because the open community collection holds many recordings uploaded without permission.

**Wikimedia Commons**, used for one video. Its [reuse page](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia/technical) says hotlinking is allowed but not generally recommended, because files can change, and that the licence still has to be followed.

**Not used**

- **Jamendo.** Not part of this catalogue. It can be switched on as its own source. Its [API terms](https://devportal.jamendo.com/api_terms_of_use) ask for a registered client id and do not allow an app that replicates the overall experience of Jamendo.
- **Openverse.** It allows 10 anonymous searches a day, and most of its music comes from Jamendo.
- **Audius.** Not part of this catalogue, because of 30 songs looked at, none had a Creative Commons licence. Its own licence does allow music players to stream, so it is a separate source.
- **Music videos from Vimeo on Commons.** The licence there was often set by the film maker, who may not own the song.

## Licences

Most tracks do not allow commercial use (NC), and some do not allow changed versions (ND). Afterglow plays them unchanged on a personal page that earns nothing. If Afterglow ever earns money or shows adverts, keep only the tracks whose licence has no NC.

A licence is only as good as the person who declared it. To take a track out, remove it from `scripts/build-open-catalog.mjs` and run the script again.

## For the player

- Songs from both hosts send CORS headers, so `crossOrigin = 'anonymous'` works with Web Audio.
- Videos on the Internet Archive do not send them. With `crossOrigin` set they fail to load, so load those pictures without it. Their sound is the artist's own song file.
- The first bytes can take a few seconds.
