const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), V = require('../js/video.js');
const id = 'abcdefghijk', v = (more = {}) => ({ videoId: id, availableInRegion: true, ageRestricted: false, fromArtistChannel: true, version: 'official_audio', ...more });
test('each limit has its own name and plain words', () => {
  assert.equal(V.availability(v()), 'available'); assert.equal(V.label(v()), ''); assert.equal(V.availability(v({ availableInRegion: false })), 'region_restricted'); assert.equal(V.availability(v({ ageRestricted: true })), 'age_restricted'); assert.equal(V.availability(v({ removed: true })), 'unavailable'); assert.equal(V.availability(null), 'unavailable');
  assert.match(V.label(v({ availableInRegion: false })), /country/); assert.equal(V.kind(v()), 'Official audio'); assert.equal(V.kind({}), 'Video');
});
test('only the original from the artist is offered as the song', () => {
  assert.equal(V.best([v({ version: 'cover' }), v({ version: 'karaoke' }), v({ version: 'sped_up' }), v({ fromArtistChannel: false, version: 'official_audio' })]), null);
  assert.equal(V.best([v({ version: 'remix' }), v({ version: 'official_video', title: 'yes' })]).title, 'yes'); assert.equal(V.best([v({ availableInRegion: false })]), null); assert.equal(V.best(undefined), null); assert.equal(V.best([v({ version: 'artist_upload', title: 'The Weeknd: Live at SoFi Stadium - Die For You' })]), null);
});
test('video addresses are read, other sites are not', () => {
  for (const s of [id, `https://www.youtube.com/watch?v=${id}&t=3`, `https://youtu.be/${id}?si=x`, `https://music.youtube.com/watch?v=${id}`]) { assert.equal(V.parseId(s), id); assert.equal(V.link(s), 'https://www.youtube.com/watch?v=' + id); }
  for (const s of ['', null, 'javascript:alert(1)', `https://evil.example/watch?v=${id}`, `https://youtube.com.evil.example/watch?v=${id}`, 'https://www.youtube.com/watch?v=<script>']) { assert.equal(V.parseId(s), null); assert.equal(V.link(s), null); }
  assert.equal(V.link({ videoId: '" onclick=x' }), null);
});
test('nothing here can embed or play a video', () => { for (const f of ['js/video.js', 'js/pages.js']) assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), /iframe|youtube-nocookie|\/embed\/|YT\.Player/i, f); for (const k of ['create', 'session', 'address']) assert.equal(V[k], undefined); });
