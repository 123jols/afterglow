# Where the music comes from

Read from the official pages on 29 December 2026. "Not verified" means the official page did not say, or could not be read.

## In short

**Most commercial recordings cannot be played in full by a free, independent player.** No free service was found that lets one play them. The labels license them to subscription services, and those services keep the sound inside their own players. Afterglow does not work around this. A song it may not play stays visible, says so, and is never replaced by another recording.

These ways do work for such a song:

1. Your own file, added to the library.
2. Your own music folder. Afterglow looks through it by itself.
3. Your own music server.

## The seven requested songs

Looked for: the original, uploaded by the artist or label, full length, with permission.

| Song | Length | Audius | Internet Archive | ccMixter |
|---|---|---|---|---|
| the cure, Olivia Rodrigo | 4:57 | No | No | No |
| drop dead, Olivia Rodrigo | 3:45 | No | No | No |
| Wet the Bed, Chris Brown | 4:26 | No | No | No |
| Into You, Ariana Grande | 4:04 | No | No | No |
| Die For You, The Weeknd | 4:20 | No | No | No |
| positions, Ariana Grande | 2:52 | No | No | No |
| Snooze, SZA | 3:22 | No | No | No |

Audius had remixes, mashups, an AI cover and copies from unverified accounts. The Internet Archive had uploads without a licence, or with a false one. Afterglow plays none of these. Jamendo, SoundCloud, Audiomack, Spotify, Apple Music and Tidal need a key or an account, so they could not be asked.

## Used by Afterglow

| Source | Full songs | Cost | Needs | State |
|---|---|---|---|---|
| Your library | Yes | Free | Nothing | On |
| Your music folder | Yes | Free | Choosing the folder once | On when chosen |
| Your music server | Yes | Free | Address, name and password | Built, off until connected |
| Open music (Internet Archive) | Yes | Free | Nothing | On |
| Audius | Yes | Free | The listener switches it on | Built, off |
| Jamendo | Yes | Free, non-commercial only | A free client id from the owner | Built, off |
| Apple Music | Yes, for subscribers | 99 USD a year for the developer, plus the listener's subscription | A developer token | Adapter only, off |

**Music folder.** The browser reads the files where they are and uploads nothing. Afterglow looks at the start, on return to the page and, where the browser can watch folders, when a file changes. Browsers without folder access offer a one-time choice of files. Folders set in the server's admin page are watched by the server.

**Music server.** Any server that speaks [Subsonic or OpenSubsonic](https://opensubsonic.github.io/docs/api-reference/), such as Navidrome. The sign-in stays on the device and goes only to that server. The address must be secure or on the home network. Jellyfin's own interface is not built. WebDAV (Nextcloud and similar) does not work safely in a browser.

**Audius.** [API terms](https://audius.co/documents/ApiTerms.pdf), [Open Music License](https://audius.org/open-music-license.pdf), [documentation](https://docs.audius.co).
- The license lets music players stream worldwide without royalties. Commercial use must show the name, copyright notice, license notice and link.
- A free key allows 10 requests a second and 500,000 a month. The limit without a key is not stated.
- Answers may be kept for one session only. Listeners must be given the terms and the privacy policy. Audius may end access at any time.
- Anyone can upload, so being on Audius proves nothing. Afterglow plays a track only if the account is verified, the account name is the artist, the length fits, no other known artist is named, the track is not locked, and nothing marks it as a remix, cover, edit or copy. This can refuse genuine songs. It is a careful filter, not legal proof.

**Jamendo.** [API terms](https://devportal.jamendo.com/api_terms_of_use), [tracks](https://developer.jamendo.com/v3.0/tracks). 35,000 requests a month, credit and a link back, no saving, and the app must not copy the overall Jamendo experience. Put `JAMENDO_CLIENT_ID` in `.env` and restart to switch it on. It has not been tested with a real id.

**Internet Archive.** [Terms](https://archive.org/about/terms). A hand-picked catalogue, and a search of the `netlabels` collection only, because uploads by the public can carry false licences.

**Apple Music.** [MusicKit](https://js-cdn.music.apple.com/musickit/v3/docs/), [agreement, section 3.3.6 D](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/). Without a subscription there are only previews. Our own controls are allowed, but the sound may not be synchronized with other content. Velvet lyrics, equalizer and crossfade would be off for these songs. The player does not hand over to it yet, and nothing from Apple is loaded. It has not been tested.

## Not used

| Service | Why |
|---|---|
| [Audiomack](https://audiomack.com/data-api/docs) | Needs a consumer key and secret. It can return a stream link that lasts about ten seconds. How to get a key, the limits, and whether another app may play full songs: not verified. |
| [Spotify](https://developer.spotify.com/documentation/web-playback-sdk) | Listener and developer both need Premium, and a new app has [five users](https://developer.spotify.com/blog/2026-02-06-update-on-developer-access-and-platform-security). The [policy](https://developer.spotify.com/policy) forbids synchronizing with visuals, mixing and lyrics integration. |
| [SoundCloud](https://developers.soundcloud.com/docs/api/terms-of-use) | [Registering](https://developers.soundcloud.com/docs/api/register-app) needs a paid Artist Pro plan. The terms forbid combining its streams with other services. |
| [Deezer](https://developers.deezer.com/termsofuse) | Sound only through its own widget. Public search gives 30-second clips. |
| [Tidal](https://github.com/orgs/tidal-music/discussions/40) | Previews for other web apps. Developer terms: not verified. |
| [YouTube and YouTube Music](https://developers.google.com/youtube/terms/developer-policies) | Sound may not be separated from the video or played by a hidden player. No official YouTube Music playback interface was found. |
| [Free Music Archive](https://freemusicarchive.org/app-developers/) | Its interface is closed and linking to files is not allowed. |
| [ccMixter](https://ccmixter.org/query-api) | Mostly remixes. Browsers cannot read its answers, and a direct request for a song was refused. |
| [Openverse](https://docs.openverse.org/terms_of_service.html) | Refused our request. |
| [Radio Browser](https://api.radio-browser.info/) | Live radio only, so no chosen songs. Station rights are separate. |

## How a song is found

`AG.providers.resolve(song)` asks your library, folder and server first, then the sources that are switched on. It returns the same recording or a reason. Title, artist, version and, when known, length must fit. `check(songs)` is for lists and does not search the internet song by song: `unknown` means not asked yet.

## Tested

29 December 2026, in Chromium on this computer:
- A folder with a generated 4:57 tone, tagged as "the cure" by Olivia Rodrigo, was read. Search showed the song under "Playable only", and pressing Play started it in Afterglow's own player. This proves the way a file is found, not that the real recording was available.
- A second file appeared by itself after 3 seconds. Both a reload and a removed file were handled.
- With Audius on, all seven songs above gave "not available". "Kliptown Empyrean" by Skrillex played from Audius.
- The browser's folder window was replaced by a test folder, so choosing a real folder by hand is still to be tried.
- The music server connection was tested only against a small stand-in server.
