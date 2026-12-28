const test = require('node:test'), assert = require('node:assert/strict');
const { wanted } = require('../js/catalog.js'), m = require('../js/match.js');
const slug = item => m.find(item, wanted)?.slug ?? null;
const table = (title, rows, fn) => { for (const [input, expected] of rows) test(`${title}: ${typeof input === 'string' ? input : JSON.stringify(input)}`, () => assert.deepEqual(fn(input), expected)); };

table('finds', [
  ['01 - Ariana Grande - 7 rings (Official Video) [4K].mp4', '7-rings'], ['7 Rings_lyrics.mp4', '7-rings'], ['7 rings [QYh6mYIJG2Y].webm', '7-rings'], ['Ariana Grande - 7 rings-QYh6mYIJG2Y.mp4', '7-rings'],
  ["Ariana Grande – we can't be friends (wait for your love) (Official Music Video).mp4", 'we-cant-be-friends'], ['Ariana Grande - we can’t be friends.mp3', 'we-cant-be-friends'], ['WE CANT BE FRIENDS (WAIT FOR YOUR LOVE).flac', 'we-cant-be-friends'],
  ['02. Into You.flac', 'into-you'], ['Ariana Grande - Into You (Official Video) ft. Nobody.mp4', 'into-you'], ['Into You (1).mp3', 'into-you'], ['Ariana_Grande_-_positions_(Official_Video).mp4', 'positions'], ['positions.mp3', 'positions'],
  ['ArianaGrandeVevo - supernatural (Audio).mp3', 'supernatural'], ['ariana grande supernatural official video hd.mp4', 'supernatural'], ['7 rings - Ariana Grande.mp3', '7-rings'], ['Ariana Grande - Thank U, Next - 10 - 7 rings.m4a', '7-rings'], ['ARIANA GRANDE, Someone - positions (Explicit) [1080p].mov', 'positions']
], slug);
table('leaves alone', [
  'Into You (Remix).mp3', 'Ariana Grande - Into You (Alex Ghenea Remix).mp3', 'Into You - Remix.mp3', 'Into You remix.mp3', 'Ariana Grande - Into You (Live at the BBC).mp4', 'Into You live.mp4', 'Into You (sped up).mp3', 'into you slowed + reverb.mp3', 'Into You (Cover).mp4', 'Into You - cover by Someone.mp4',
  'Into You (Instrumental).wav', 'Into You karaoke version.mp4', 'Into You (Acoustic).mp3', 'supernatural (Remix) [feat. Troye Sivan].mp3', '7 rings (Remix) ft. 2 Chainz.mp3', '7 rings nightcore.mp3', 'yoga positions.mp4', 'positions - best of.mp4', 'Adele - positions.mp3', 'sitting positions for guitar.mp4', 'Ariana Grande - Positions - 34+35.mp3', 'rings.mp3', 'holiday 2019.mp4'
].map(n => [n, null]), slug);
table('tags first', [
  [{ name: 'track 03.mp3', tags: { title: 'Into You', artist: 'Ariana Grande' } }, 'into-you'], [{ name: 'Into You.mp3', tags: { title: 'Problem', artist: 'Ariana Grande' } }, null], [{ name: 'Into You.mp3', tags: { title: 'Into You (Remix)', artist: 'Ariana Grande' } }, null],
  [{ name: 'Into You (Remix).mp3', tags: { title: 'Into You', artist: 'Ariana Grande' } }, null], [{ name: 'x.mp4', tags: { title: 'Ariana Grande - 7 rings (Official Video)' } }, '7-rings'], [{ name: 'Ariana Grande - 7 rings.mp3', tags: { title: 'Track 1' } }, '7-rings'],
  [{ name: 'positions.mp3', tags: { title: 'positions', artist: 'Another Band' } }, null], [{ name: 'Ariana Grande - 7 rings.mp3', tags: { title: '7 rings', artist: 'Some Uploader' } }, '7-rings']
], slug);
table('kind', [
  ['a.mp3', 'audio'], ['a.mp4', 'video'], ['Into You (canvas).mp4', 'canvas'], ['7 rings_loop.mp4', 'canvas'], ['cover.jpg', 'art'], ['folder.png', 'art'], ['front.webp', 'art'], ['album art.jpg', 'art'], ['artist.jpg', 'profile'], ['Ariana Grande photo.jpg', 'profile'], ['a.lrc', 'lines'], ['a.exe', null], ['noext', null],
  [{ name: 'x.mp4', tags: { width: 720, height: 1280, duration: 8, hasAudio: false, hasVideo: true } }, 'canvas'], [{ name: 'x.mp4', tags: { width: 720, height: 1280, duration: 200, hasAudio: true, hasVideo: true } }, 'video'], [{ name: 'x.mp4', tags: { hasAudio: true, hasVideo: false } }, 'audio']
], x => m.kind(typeof x === 'string' ? { name: x } : x));

test('parses the pieces of a name', () => {
  const p = m.parse('03 - Oasis - Live Forever (Remastered) [320kbps].mp3');
  assert.deepEqual([p.artist, p.title, p.trackNo, p.version], ['Oasis', 'Live Forever', 3, '']);
  assert.equal(m.parse('Into You (Alex Ghenea Remix).mp3').title, 'Into You (Alex Ghenea Remix)');
  assert.equal(m.parse('Side to Side (feat. Nicki Minaj).mp3').title, 'Side to Side');
  assert.equal(m.parse('Video.mp4').title, 'Video');
});
test('same titles', () => {
  assert.ok(m.sameTitle('Supernatural', 'supernatural')); assert.ok(m.sameTitle('We Can’t Be Friends (Wait for Your Love)', "we can't be friends"));
  assert.ok(!m.sameTitle('Into You', 'Into You (Remix)')); assert.ok(m.sameTitle('Into You (Remix)', 'into you - remix'.replace(' - ', ' ')));
  assert.ok(!m.sameTitle('One Last Time', 'One Last Time (Attends-Moi)')); assert.ok(!m.sameTitle('Intro', 'Intro (End of the World)')); assert.ok(!m.sameTitle('', ''));
});
test('odd names never throw or stall', () => {
  const began = Date.now();
  for (const n of ['', '.mp3', '()', '((((((', '[]{}()', ' - - - .mp4', '🎵.mp3', '../../x.mp3', '\0\u0001\u0002.mp3', '('.repeat(5000), 'live '.repeat(2000), 'a - '.repeat(900) + '.mp3', null, undefined, 7]) { m.parse(n); m.kind({ name: n }); slug({ name: n ?? '' }); }
  assert.ok(Date.now() - began < 1500);
});

const item = (name, more = {}) => ({ name, hash: name, tags: {}, ...more });
test('plans a mixed pile', () => {
  const { changes, results } = m.plan([item('cover.jpg', { dir: 'a/' }), item('7 rings.lrc', { tags: { lines: [{ time: 1, text: 'x' }] } }), item('Ariana Grande - 7 rings (Lyric Video).mp4'), item('Ariana Grande - 7 rings (Official Video).mp4', { hash: 'v' }), item('7 rings.mp3', { dir: 'a/' }), item('7 rings copy.mp3', { hash: '7 rings.mp3' }), item('7 rings canvas.mp4'), item('Ariana Grande photo.jpg'), item('nothing like it.jpg'), item('Into You (Remix).mp3')], { wanted });
  const seven = changes.find(c => c.track.title === '7 rings');
  assert.deepEqual(Object.keys(seven.put).sort(), ['art', 'audio', 'canvas', 'profile', 'video']); assert.equal(seven.put.video.hash, 'v'); assert.equal(seven.lines.length, 1); assert.equal(seven.track.album, 'Thank U, Next');
  assert.equal(changes.length, 2); assert.equal(changes.find(c => c !== seven).track.title, 'Into You (Remix)');
  const states = Object.fromEntries(results.map(r => [r.item.name, r.state]));
  assert.equal(states['7 rings copy.mp3'], 'duplicate'); assert.equal(states['nothing like it.jpg'], 'unmatched'); assert.equal(states['Ariana Grande - 7 rings (Lyric Video).mp4'], 'skipped'); assert.equal(results.length, 10);
});
test('a song joins the video that came first', () => {
  const track = { id: 'keep', title: 'Into You', artist: 'Ariana Grande', video: 'k', sound: 'video', files: { video: { hash: 'v' } } };
  const { changes } = m.plan([item('Ariana Grande - Into You.mp3', { tags: { duration: 244 } })], { tracks: [track], wanted });
  assert.equal(changes[0].track, track); assert.equal(changes[0].isNew, false); assert.equal(changes[0].fill.sound, 'audio'); assert.equal(changes[0].fill.duration, 244);
});
test('without `all` only wanted songs come in', () => {
  const { changes, results } = m.plan([item('Someone - Else.mp3'), item('positions.mp3'), item('Else cover.jpg')], { wanted, all: false });
  assert.equal(changes.length, 1); assert.equal(results.filter(r => r.state === 'unmatched').length, 2);
});
