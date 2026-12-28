# Afterglow

A browser music player with artist pages, full-screen music videos, timed lyrics and your own local library. It comes with five original instrumental demos and a music video for Midnight Drive.

## Run it

Open `index.html` in Chrome or Edge, or run `node server.cjs` and visit [the local player](http://127.0.0.1:3000/). On Windows, double-click `Start-Afterglow.bat`. No npm packages are needed.

## Add music

Choose **Admin**, then drop songs, music videos, canvas loops, covers, artist photos and `.lrc` lyrics anywhere on the page. Afterglow reads the tags, matches each video with its song and works out the timing between them. **Edit track** changes everything by hand.

- **With the local server** files are kept in `media/` next to the app, which Git ignores. You can also list folders to scan. Files in those folders are read where they are and never changed.
- **Without the server** files are kept in the current browser profile. Clearing site data removes them, so keep your originals.

The Collection list in Admin shows which of the five starting songs still need a song or video file. No commercial recordings come with Afterglow.

## Watch and listen

**Video** fills the screen with the music video, **Canvas** plays a short silent loop and **Audio** shows the artwork over a scene. One source makes sound at a time and the picture follows it. Lyrics come from `.lrc` files, with word timing where the file has it.

## Develop

`docs/ARCHITECTURE.md` explains the parts. `node --test` runs the tests. `js/player.js`, `library.js`, `match.js`, `tags.js` and `lyrics.js` are also used by [my portfolio](https://github.com/123jols/portfolio); run `node scripts/sync-afterglow.mjs` there after changing them.

## Catalog

The Ariana Grande fan index includes song metadata and links to external services. No commercial music or videos are bundled. Catalog references include [the song index](https://en.wikipedia.org/wiki/List_of_songs_recorded_by_Ariana_Grande), [Apple Music](https://music.apple.com/us/artist/ariana-grande/412778295/full-albums) and [the artist's store](https://shop.arianagrande.com/).

DM Sans is distributed under the [SIL Open Font License](OFL.txt).
