# Afterglow

A music player for the browser: a home page made from what you play, search, playlists, mixes, music videos, live lyrics in six styles and a look you choose yourself. It opens with five original instrumental songs and 76 songs whose artists share them under Creative Commons licences.

## Run it

Open `index.html` in Chrome or Edge, or run `node server.cjs` and visit [the local player](http://127.0.0.1:3000/). On Windows, double-click `Start-Afterglow.bat`. No npm packages are needed.

## Add music

In the library, choose **Add music** or drop files anywhere. Songs, videos, covers and `.lrc` lyrics stay in this browser on this device. Clearing site data removes them, so keep your originals.

## Manage

Run the local server and open `/manage`. It asks for the password in `.env` (`AFTERGLOW_ADMIN_PASSWORD`), or for the code shown in the server window if there is none. Files added there are kept in `media/`, which Git ignores. You can also list folders to scan; files in them are read where they are and never changed. The listener app has no link to this page, and the server refuses its pages, scripts and actions without a sign-in.

## Watch and listen

**Video** fills the screen with the music video, **Canvas** plays a short silent loop and **Audio** shows the artwork over a scene. One source makes sound at a time and the picture follows it. Lyrics come from `.lrc` files, with word timing where the file has it.

## Develop

`docs/ARCHITECTURE.md` explains the parts. `node --test` runs the tests. `js/player.js`, `library.js`, `match.js`, `tags.js` and `lyrics.js` are also used by [my portfolio](https://github.com/123jols/portfolio); run `node scripts/sync-afterglow.mjs` there after changing them.

## Catalog

The Ariana Grande fan index includes song metadata and links to external services. No commercial music or videos are bundled. Catalog references include [the song index](https://en.wikipedia.org/wiki/List_of_songs_recorded_by_Ariana_Grande), [Apple Music](https://music.apple.com/us/artist/ariana-grande/412778295/full-albums) and [the artist's store](https://shop.arianagrande.com/).

DM Sans, Newsreader, Archivo, Bodoni Moda and Instrument Serif are distributed under the [SIL Open Font License](OFL.txt).
