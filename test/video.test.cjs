const test = require('node:test'), assert = require('node:assert/strict'), V = require('../js/video.js');
const id = 'abcdefghijk', v = (more = {}) => ({ videoId: id, embeddable: true, availableInRegion: true, ageRestricted: false, fromArtistChannel: true, version: 'official_audio', ...more });
const states = (more, seen = {}) => V.availability(v(more), seen);
test('each limit has its own name, and nothing promises playback', () => {
  assert.equal(states(), 'embeddable'); assert.equal(states({ availableInRegion: false, embeddable: false }), 'region_restricted'); assert.equal(states({ ageRestricted: true, embeddable: false }), 'age_restricted');
  assert.equal(states({ embedAllowed: false, embeddable: false }), 'not_embeddable'); assert.equal(states({ removed: true }), 'unavailable'); assert.equal(states({ embeddable: undefined }), 'discoverable'); assert.equal(V.availability(null, {}), 'unavailable');
});
test('what really happened on this device wins over a promise, except over a limit', () => {
  assert.equal(states({}, { [id]: { state: 'verified' } }), 'verified'); assert.equal(states({}, { [id]: { state: 'not_embeddable' } }), 'not_embeddable'); assert.equal(states({ availableInRegion: false }, { [id]: { state: 'verified' } }), 'region_restricted');
});
test('only the original from the artist is offered as the song', () => {
  assert.equal(V.best([v({ version: 'cover' }), v({ version: 'karaoke' }), v({ version: 'sped_up' }), v({ fromArtistChannel: false, version: 'official_audio' })]), null);
  assert.equal(V.best([v({ version: 'remix' }), v({ version: 'official_video', title: 'yes' })]).title, 'yes'); assert.equal(V.best([v({ availableInRegion: false })]), null); assert.equal(V.best(undefined), null); assert.equal(V.best([v({ version: 'artist_upload', title: 'The Weeknd: Live at SoFi Stadium - Die For You' })]), null);
});
test('video addresses are read, other sites are not', () => {
  for (const s of [id, `https://www.youtube.com/watch?v=${id}&t=3`, `https://youtu.be/${id}?si=x`, `https://music.youtube.com/watch?v=${id}`, `https://www.youtube.com/embed/${id}`]) assert.equal(V.parseId(s), id);
  for (const s of ['', null, 'javascript:alert(1)', `https://evil.example/watch?v=${id}`, `https://youtube.com.evil.example/watch?v=${id}`, 'https://www.youtube.com/watch?v=<script>']) assert.equal(V.parseId(s), null);
});
test('errors have plain words, 101 and 150 are the same thing, 153 is about the page', () => { assert.equal(V.problem(101).name, V.problem(150).name); assert.equal(V.problem(153).name, 'no_referrer'); assert.equal(V.problem(100).name, 'unavailable'); assert.equal(V.problem(999).name, 'player'); for (const c of [2, 5, 100, 101, 150, 153, 999]) assert.doesNotMatch(V.problem(c).message, /API|iframe|error|\d/i); });

// A listener with a fake clock.
function listen(duration = 100) { let t = 0; const s = V.session({ duration, now: () => t }); return { s, play(from, to) { for (let p = from + .5; p <= to; p += .5) { t += 500; s.tick(p); } }, wait(ms) { t += ms; } }; }
test('one uninterrupted listen to the natural end is verified', () => { const l = listen(); l.s.state('playing', 0); l.play(0, 100); l.s.state('ended', 100); const r = l.s.report(); assert.equal(r.verdict, 'verified'); assert.ok(r.share > .98); });
test('a drag to the end, the first seconds, or a start in the middle are not', () => {
  let l = listen(); l.s.state('playing', 0); l.play(0, 5); l.wait(500); l.s.tick(97); l.play(97, 100); l.s.state('ended', 100); assert.equal(l.s.report().verdict, 'unverified'); assert.equal(l.s.report().jumps, 1);
  l = listen(); l.s.state('playing', 0); l.play(0, 6); assert.equal(l.s.report().verdict, 'unverified');
  l = listen(); l.s.state('playing', 60); l.play(60, 100); l.s.state('ended', 100); assert.equal(l.s.report().verdict, 'unverified'); assert.equal(listen().s.report().verdict, 'not_started');
});
test('a pause is an interruption, waiting for data is counted but allowed', () => {
  let l = listen(); l.s.state('playing', 0); l.play(0, 50); l.s.state('paused', 50); l.wait(9000); l.s.state('playing', 50); l.play(50, 100); l.s.state('ended', 100); assert.equal(l.s.report().verdict, 'unverified'); assert.equal(l.s.report().pauses, 1);
  l = listen(); l.s.state('playing', 0); l.play(0, 50); l.s.state('buffering', 50); l.wait(2000); l.s.state('playing', 50); l.play(50, 100); l.s.state('ended', 100); assert.equal(l.s.report().verdict, 'verified'); assert.equal(l.s.report().bufferedMs, 2000);
});
test('an error is a failure even when the end arrives', () => { const l = listen(); l.s.error(V.problem(150)); assert.equal(l.s.report().verdict, 'failed'); });
test('the player address says who is asking', () => { const before = globalThis.location; globalThis.location = { origin: 'http://localhost:3130', pathname: '/x' }; try { const u = new URL(V.address(id)); assert.equal(u.host, 'www.youtube-nocookie.com'); assert.equal(u.searchParams.get('origin'), 'http://localhost:3130'); assert.equal(u.searchParams.get('controls'), null); } finally { before === undefined ? delete globalThis.location : globalThis.location = before; } });
