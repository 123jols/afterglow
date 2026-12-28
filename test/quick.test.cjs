const test = require('node:test'), assert = require('node:assert/strict'), Q = require('../js/quick.js'), AG = globalThis.AG;
const row = (id, title, artist = 'JVKE', more = {}) => ({ wrapperType: 'track', kind: 'song', trackId: id, trackName: title, artistName: artist, artistId: 7, collectionId: 70, collectionName: 'An Album', trackTimeMillis: 209000, artworkUrl100: 'https://is1-ssl.mzstatic.com/a/100x100bb.jpg', trackViewUrl: 'https://music.apple.com/x', releaseDate: '2022-01-01T00:00:00Z', ...more });
const head = { wrapperType: 'collection', collectionId: 70, collectionName: 'An Album', artistName: 'JVKE', trackCount: 2, artworkUrl100: 'https://is1-ssl.mzstatic.com/a/100x100bb.jpg', collectionViewUrl: 'https://music.apple.com/y', releaseDate: '2022-01-01T00:00:00Z' };
const answer = (results, status = 200, headers = {}) => new Response(JSON.stringify({ results }), { status, headers }), tick = ms => new Promise(ok => setTimeout(ok, ms));
let asked, clock, waits, reply;
test.beforeEach(() => { asked = []; waits = []; clock = 1e12; reply = () => answer([row(1, 'golden hour')]); delete AG.discover; Q.reset();
  Q.use({ store: null, now: () => clock, pause: async ms => { waits.push(ms); clock += ms; }, fetch: (url, o) => { asked.push(url); return new Promise((ok, no) => { o.signal.addEventListener('abort', () => no(new DOMException('', 'AbortError'))); Promise.resolve(reply(url, asked.length)).then(ok, no); }); } }); });

test('the same question at the same moment is one request, later it comes from memory', async () => { const [a, b] = await Promise.all([Q.search('golden hour'), Q.search('Golden  Hour')]); assert.equal(asked.length, 1); assert.deepEqual(a.results, b.results); assert.equal((await Q.search('golden hour')).cached, true); assert.equal(asked.length, 1); });
test('an old answer is shown at once and renewed behind it', async () => { await Q.search('golden hour'); clock += 2 * 86400000; reply = () => answer([row(2, 'golden hour (new)')]); let renewed; const r = await Q.search('golden hour', { onRenew: v => { renewed = v; } }); assert.equal(r.cached, true); await tick(5); assert.equal(asked.length, 2); assert.equal(renewed.results[0].id, 'itunes:2'); });
test('one caller leaving does not stop the other, the last one does', async () => {
  let let1; reply = () => new Promise(ok => { let1 = () => ok(answer([row(1, 'golden hour')])); }); const a = new AbortController(), one = Q.search('golden hour', { signal: a.signal }), two = Q.search('golden hour'); a.abort(); await assert.rejects(one, { code: 'cancelled' }); await tick(1); let1(); assert.equal((await two).results.length, 1);
  Q.reset(); const b = new AbortController(), only = Q.search('something else', { signal: b.signal }); await tick(1); b.abort(); await assert.rejects(only, { code: 'cancelled' });
});
test('a failing server is asked again with growing breaks, then gives up', async () => { reply = () => answer([], 503); await assert.rejects(Q.search('x y'), { code: 'unreachable' }); assert.equal(asked.length, 3); assert.ok(waits[1] > waits[0]); });
test('"too many requests" closes the line for everybody', async () => { reply = () => answer([], 429, { 'retry-after': '20' }); await assert.rejects(Q.search('one'), { code: 'busy' }); await assert.rejects(Q.search('two'), { code: 'busy' }); assert.equal(asked.length, 1); clock += 21000; reply = () => answer([row(1, 'three')]); assert.equal((await Q.search('three')).results.length, 1); });
test('requests are spaced after a short burst', async () => { for (let i = 0; i < 10; i++) await Q.search('song number ' + i); assert.equal(asked.length, 10); assert.ok(waits.length >= 2 && waits.every(w => w <= 3000)); });
test('karaoke and copies go last, the same song appears once', async () => { reply = () => answer([row(1, 'Golden Hour (Karaoke Version)', 'Sing King'), row(2, 'golden hour'), row(3, 'golden hour', 'JVKE', { collectionName: 'Another' })]); const { results } = await Q.search('golden hour'); assert.deepEqual(results.map(r => r.id), ['itunes:2', 'itunes:1']); });
test('only addresses of Apple are used', async () => { reply = () => answer([row(1, 'golden hour', 'JVKE', { trackViewUrl: 'javascript:alert(1)', artworkUrl100: 'https://evil.example/100x100bb.jpg' })]); const [r] = (await Q.search('golden hour')).results; assert.equal(r.appleMusicUrl, null); assert.equal(r.artwork, null); });
test('the slow database only adds, it never moves a row', async () => {
  const first = (await Q.search('golden hour')).results, out = Q.merge(first, [{ id: 'mb2', title: 'Another Song', artist: 'X', source: 'musicbrainz' }, { id: 'mb1', title: 'golden hour', artist: 'JVKE', durationMs: 209500, albumId: 'rg', source: 'musicbrainz' }, { id: 'mb3', title: 'golden hour (live)', artist: 'JVKE', source: 'musicbrainz' }]);
  assert.deepEqual(out.map(r => r.id), ['itunes:1', 'mb2', 'mb3']); assert.equal(out[0].recordingId, 'mb1'); assert.equal(out[0].albumId, 'rg');
});
test('the search box draws the first answer before the database is done, and drops older text', async () => {
  let slow; AG.discover = { searchLibrary: () => [{ title: 'mine' }], searchMusic: () => new Promise(ok => { slow = () => ok({ results: [{ id: 'mb2', title: 'Another', artist: 'X', source: 'musicbrainz' }] }); }) };
  const seen = [], box = Q.createSearch({ onState: s => seen.push(s), delay: 0, tracks: [] }); box.type('gol'); assert.equal(seen[0].local.length, 1); box.type('golden hour'); await tick(20);
  assert.equal(asked.length, 1); assert.match(asked[0], /golden/); let s = box.state; assert.equal(s.status, 'results'); assert.equal(s.refining, true); assert.equal(s.results.length, 1); slow(); await tick(5); s = box.state; assert.equal(s.refining, false); assert.equal(s.results.length, 2);
});
test('a dead database does not spoil the answer, a dead Apple leaves the database', async () => {
  AG.discover = { searchLibrary: () => [], searchMusic: async () => { throw Object.assign(new Error('no'), { code: 'unreachable' }); } }; const box = Q.createSearch({ delay: 0, tracks: [] }); box.now('golden hour'); await tick(10); assert.equal(box.state.status, 'results'); assert.equal(box.state.refining, false);
  reply = () => answer([], 503); AG.discover.searchMusic = async () => ({ results: [{ id: 'mb', title: 'other', artist: 'X', source: 'musicbrainz' }] }); box.now('other'); await tick(10); assert.equal(box.state.status, 'results'); assert.equal(box.state.results[0].id, 'mb');
});
test('an album has its track list first and the label later', async () => {
  reply = () => answer([head, row(12, 'Second', 'JVKE', { trackNumber: 2 }), row(11, 'First', 'JVKE', { trackNumber: 1 })]); AG.discover = { getAlbumDetails: async () => ({ album: { id: 'rg', title: 'An Album', artist: 'JVKE', label: 'AWAL', tracks: [{ title: 'First', artist: 'JVKE', recordingId: 'r1' }] } }) };
  let more; const a = await Q.album({ album: 'An Album', artist: 'JVKE', apple: { album: 70 } }, { onMore: v => { more = v; } }); assert.deepEqual(a.tracks.map(t => t.title), ['First', 'Second']); assert.equal(a.label, null); await tick(5); assert.equal(more.label, 'AWAL'); assert.equal(more.tracks[0].recordingId, 'r1');
});
test('suggestions come from the library and from earlier searches', async () => { await Q.search('golden hour'); const l = Q.suggest('gol', [{ title: 'Gold', artist: 'Someone' }, { title: 'Goldfish', artist: 'X', hidden: true }]); assert.deepEqual(l.map(x => x.text), ['Gold', 'golden hour']); });
test('when only a live version is listed, the original is asked for once elsewhere and goes first', async () => {
  const live = row(1, '7 rings (live from the tour)', 'Ariana Grande'); reply = url => answer(/country=US/.test(url) ? [row(2, '7 rings', 'Ariana Grande'), row(3, '7 Rings (Originally Performed by Ariana Grande) [Karaoke]', 'EdKara')] : [live]);
  const { results } = await Q.search('7 rings ariana grande'); assert.deepEqual(results.map(r => r.id), ['itunes:2', 'itunes:1']); assert.equal(asked.length, 2);
  await Q.search('7 rings live ariana grande'); assert.equal(asked.length, 3); // asked for on purpose: one request
  reply = url => /country=US/.test(url) ? answer([], 429) : answer([row(5, 'other (live)', 'Ariana Grande')]); assert.equal((await Q.search('other ariana grande')).results.length, 1);
});
test('rows keep Apple\'s own fields, best first, and are remembered', async () => { reply = () => answer([row(1, 'golden hour (remix)'), row(2, 'golden hour'), head]); const l = await Q.rows('golden hour'); assert.deepEqual(l.map(r => r.trackId || 'album'), [2, 1, 'album']); assert.ok(Q.hasRows('Golden  Hour')); await Q.rows('golden hour'); assert.equal(asked.length, 1); });
test('when Apple cannot be reached or is slow, the server answers instead', async () => {
  const songs = { results: [{ id: 'mb-1', title: 'Wet the Bed', artist: 'Chris Brown', featuredArtists: ['Ludacris'], album: 'F.A.M.E.', durationMs: 266000, artwork: 'https://coverartarchive.org/x', appleMusicUrl: 'https://music.apple.com/ph/album/x/422045097?i=422045131&uo=4' }, { id: 'itunes:9', title: 'Wet the Bed', artist: 'Someone' }, { id: 'mb-2', title: 'No Address', artist: 'X' }] };
  let calls = 0; AG.discover = { searchMusic: async (q, o) => { calls++; assert.equal(o.limit, 25); return songs; } };
  reply = () => answer([], 503); let r = (await Q.search('wet the bed chris brown')).results; assert.deepEqual([r[0].id, r[0].title, r[0].apple.album], ['itunes:422045131', 'Wet the Bed (feat. Ludacris)', 422045097]); assert.ok(!r.some(x => x.title === 'No Address'));
  Q.reset(); Q.use({ patience: 10 }); reply = () => new Promise(() => {}); r = (await Q.search('wet the bed chris brown')).results; assert.equal(r[0].id, 'itunes:422045131'); assert.equal(calls, 2);
  Q.reset(); Q.use({ patience: 4000 }); reply = () => answer([row(1, 'golden hour')]); assert.equal((await Q.search('golden hour')).results.length, 1); assert.equal(calls, 2); // not asked when Apple answers
  Q.reset(); reply = () => answer([], 503); AG.discover.searchMusic = async () => { throw new Error('down'); }; await assert.rejects(Q.search('x y'), { code: 'unreachable' });
});
