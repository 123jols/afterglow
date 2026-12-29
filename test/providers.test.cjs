const test = require('node:test'), assert = require('node:assert/strict'), http = require('node:http'), { createHash } = require('node:crypto');
// The browser store is only there in a browser; these tests cover the decisions. No request leaves this computer.
const kept = new Map(); Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: k => kept.delete(k) } });
globalThis.AG = {}; for (const f of ['match', 'afterglow-api', 'open-catalog', 'open-music']) require(`../js/${f}.js`); const AG = globalThis.AG;
AG.catalog = require('../js/catalog.js'); const hooks = {}; AG.library = { tracks: [], mode: 'browser', on: (n, fn) => (hooks[n] ||= []).push(fn), disk: { of: t => t.audio?.startsWith('dir:') ? { allowed: t.open !== false } : null, list: () => [] } };
const providers = require('../js/providers.js'), realFetch = globalThis.fetch; let asked = [], reply = () => ({}); globalThis.fetch = async (url, how = {}) => { asked.push(String(url)); if (how.signal?.aborted) throw new DOMException('x', 'AbortError'); const r = await reply(String(url), how); return new Response(JSON.stringify(r)); };
test.beforeEach(async () => { asked = []; AG.library.tracks = []; AG.library.mode = 'browser'; hooks.change.forEach(f => f()); await providers.disconnect('audius'); await providers.disconnect('cloud'); });
test.after(() => { globalThis.fetch = realFetch; });
const CURE = { title: 'the cure', artist: 'Olivia Rodrigo', durationMs: 297000 }, own = (more = {}) => ({ id: 'a', store: 'browser', title: 'The Cure', artist: 'Olivia Rodrigo', audio: 'k', duration: 297, ...more });
const upload = (more = {}) => { const { user, ...rest } = more; return { id: 'x1', title: 'Kliptown Empyrean', duration: 226, is_streamable: true, access: { stream: true }, permalink: '/Skrillex/k', license: null, ...rest, user: { name: 'Skrillex', is_verified: true, ...user } }; };

test('without a file a song has a reason and no stand-in', async () => { assert.equal(providers.local(CURE), null); assert.deepEqual(await providers.resolve(CURE), { playable: false, provider: null, track: null, reason: 'no_source' }); assert.equal(asked.length, 0); });
test('the listener’s own file wins, at once and without a request', async () => {
  AG.library.tracks = [own()]; hooks.change.forEach(f => f()); assert.equal(providers.local(CURE), AG.library.tracks[0]); const r = await providers.resolve(CURE); assert.deepEqual([r.playable, r.provider, r.reason, asked.length], [true, 'library', null, 0]);
  AG.library.tracks = [own({ audio: 'dir:1/a.mp3' })]; hooks.change.forEach(f => f()); assert.equal((await providers.resolve(CURE)).provider, 'folder');
  AG.library.tracks = [own({ audio: 'dir:1/a.mp3', open: false })]; hooks.change.forEach(f => f()); assert.deepEqual([(await providers.resolve(CURE)).playable, (await providers.resolve(CURE)).reason], [true, 'needs_permission']);
});
test('a cover, remix, live or karaoke file never stands in for the song', () => { for (const title of ['The Cure (Cover)', 'The Cure (A Priori Remix)', 'The Cure (Live)', 'The Cure (Karaoke Version)', 'The Cure (Slowed + Reverb)', 'Good 4 U']) { AG.library.tracks = [own({ title })]; hooks.change.forEach(f => f()); assert.equal(providers.local(CURE), null, title); } AG.library.tracks = [own({ artist: 'Lady Gaga' })]; hooks.change.forEach(f => f()); assert.equal(providers.local(CURE), null); });
test('a file that arrives later makes the song playable and tells the page', () => { let told = 0; const off = providers.on('change', () => told++); assert.equal(providers.local(CURE), null); AG.library.tracks = [own()]; hooks.change.forEach(f => f()); assert.ok(told > 0); assert.ok(providers.local(CURE)); off(); });
test('Audius: only a verified artist’s own recording counts', async () => {
  reply = () => ({ data: [upload()] }); assert.equal((await providers.resolve({ title: 'Kliptown Empyrean', artist: 'Skrillex' })).playable, false); assert.equal(asked.length, 0, 'off until the listener turns it on');
  await providers.connect('audius'); const r = await providers.resolve({ title: 'Kliptown Empyrean', artist: 'Skrillex', duration: 226 }); assert.equal(r.provider, 'audius'); assert.equal(r.track.source.name, 'Audius'); assert.ok(r.track.licence.url); assert.match(providers.address(r.track, 'audio'), /^https:\/\/api\.audius\.co\/v1\/tracks\/x1\/stream\?/);
  assert.equal((await providers.resolve({ title: 'Kliptown Empyrean', artist: 'Skrillex', duration: 300 })).playable, false, 'another length is another recording');
  const good = providers.search, no = [ // cases seen on Audius on 29 December 2026, and the fields its API offers
    { title: 'Ariana Grande - positions (AKLA Remint)', user: { name: 'AKLA' } }, { title: 'positions (Remint)', user: { name: 'AKLA' } }, { title: 'positions', tags: 'pop,ariana grande', user: { name: 'AKLA' } }, { title: 'Snooze #ScrewedNChopped (feat. SZA)', user: { name: 'Pollie Pop' } }, { title: 'Snooze screwed and chopped', user: { name: 'Pollie Pop' } },
    { title: 'the cure - Olivia Rodrigo', user: { name: 'Arif Project', is_verified: false } }, { title: 'Song (Bootleg)' }, { title: 'Song (Kharachi Remix)' }, { title: 'Song (guesst Flip) v4.1' }, { title: 'Song (Cover)' }, { title: 'Song', tags: 'edit,house' }, { title: 'Tarot x Into You' }, { user: { is_verified: false } },
    { remix_of: { tracks: [{ parent_track_id: 'y' }] } }, { cover_original_artist: 'SZA' }, { cover_original_song_title: 'Snooze' }, { is_stream_gated: true }, { access: { stream: false } }, { is_streamable: false }, { is_unlisted: true }, { allowed_api_keys: ['k'] }, { access_authorities: ['0x1'] }, { is_ai_generated: true }, { stem_of: { parent_track_id: 'y' } }];
  for (const more of no) assert.equal(providers.audius.own(upload(more)), false, JSON.stringify(more)); assert.equal(providers.audius.own(upload({ title: 'Next To You (ft. Emerson Leif)', user: { name: 'RAC' } })), true);
  reply = () => ({ data: no.map((m, i) => ({ ...upload(m), id: 'n' + i })) }); assert.deepEqual(await good('snooze'), []);
});
test('a list asks once for an artist, not once for a row, and says what it did not ask', async () => {
  await providers.connect('audius'); reply = () => ({ data: [upload()] }); const songs = Array.from({ length: 40 }, (_, i) => ({ title: i ? 'Song ' + i : 'Kliptown Empyrean', artist: 'Skrillex' })), r = await providers.check(songs);
  assert.equal(asked.length, 1); assert.equal(r[0].playable, true); assert.equal(r[1].reason, 'unknown'); await providers.check(songs); assert.equal(asked.length, 1, 'remembered');
  asked = []; await providers.check(Array.from({ length: 40 }, (_, i) => ({ title: 'x', artist: 'Artist ' + i }))); assert.equal(asked.length, 4);
});
test('waiting can be stopped, and a source that is down is not remembered as no', async () => {
  await providers.connect('audius'); const stop = new AbortController(); reply = (_, { signal }) => new Promise((_, no) => signal.addEventListener('abort', () => no(new DOMException('x', 'AbortError')))); const waiting = providers.resolve(CURE, { signal: stop.signal }); setTimeout(() => stop.abort(), 20); await assert.rejects(waiting, { code: 'cancelled' });
  reply = () => { throw new TypeError('down'); }; assert.equal((await providers.resolve(CURE)).reason, 'offline'); reply = () => ({ data: [] }); assert.equal((await providers.resolve(CURE)).reason, 'no_source');
});
test('the open catalogue does not answer with another length', () => { const t = AG.open.tracks.find(t => t.audio); assert.equal(providers.local({ title: t.title, artist: t.artist, duration: t.duration }), t); assert.equal(providers.local({ title: t.title, artist: t.artist, duration: t.duration + 60 }), null); });

const md5 = s => createHash('md5').update(s).digest('hex');
test('a server of your own: signs in, finds, plays, and keeps no password', async () => {
  for (const s of ['', 'a', 'é😀' + 'x'.repeat(60), 'y'.repeat(200)]) assert.equal(providers.md5(s), md5(s));
  const seen = [], server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), q = u.searchParams; seen.push(req.url); res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Content-Type', 'application/json'); const say = (o, status = 'ok') => res.end(JSON.stringify({ 'subsonic-response': { status, version: '1.16.1', type: 'navidrome', ...o } }));
    if (q.get('u') !== 'mira' || q.get('t') !== md5('open sesame' + q.get('s'))) return say({ error: { code: 40 } }, 'failed'); if (u.pathname === '/music/rest/ping.view') return say({});
    if (u.pathname === '/music/rest/search3.view') return say({ searchResult3: { song: [{ id: 7, title: 'The Cure (Live)', artist: 'Olivia Rodrigo', duration: 297 }, { id: 8, title: 'The Cure', artist: 'Olivia Rodrigo', duration: 296, suffix: 'flac', coverArt: 'c8' }] } }); res.statusCode = 404; res.end();
  }); await new Promise(ok => server.listen(0, '127.0.0.1', ok)); globalThis.fetch = realFetch;
  try {
    const url = `http://127.0.0.1:${server.address().port}/music/`; await assert.rejects(providers.connect('cloud', { url, user: 'mira', password: 'wrong' }), { code: 'wrong_sign_in' }); assert.equal(await providers.connect('cloud', { url, user: 'mira', password: 'open sesame' }), true);
    const r = await providers.resolve(CURE); assert.deepEqual([r.provider, r.track.id, r.track.title], ['cloud', 'cloud-8', 'The Cure']); assert.match(providers.address(r.track, 'audio'), /\/music\/rest\/stream\.view\?id=8&/); assert.ok(!JSON.stringify(r.track).includes('mira'));
    assert.ok(![...kept.values(), ...seen, JSON.stringify(providers.list())].some(v => /open sesame|open%20sesame|open\+sesame/.test(v))); assert.ok(!JSON.stringify(providers.list()).includes(JSON.parse(kept.get('ag:server')).token));
    for (const bad of ['http://music.example.com', 'ftp://127.0.0.1', '']) await assert.rejects(providers.connect('cloud', { url: bad, user: 'a', password: 'b' }), /https/); await providers.disconnect('cloud'); assert.equal(kept.has('ag:server'), false);
  } finally { server.close(); }
});
test('Apple Music stays off and says what it needs', async () => { const a = providers.list().find(p => p.id === 'apple'); assert.deepEqual([a.ready, a.can, a.cost], [false, false, 'Subscription']); assert.ok(a.needs); await assert.rejects(providers.connect('apple'), { code: 'not_configured' }); assert.equal(asked.length, 0); });
test('links from streaming services are refused', async () => { for (const link of ['https://rr1.googlevideo.com/x', 'https://open.spotify.com/track/1', 'http://example.com/a.mp3']) await assert.rejects(providers.connect('cloud', { link, title: 'a', artist: 'b' })); });
test('the server looks through watched folders by itself: at the start, for new files and for files that are gone', async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process'), make = require('./make.cjs'), port = 3111, base = `http://127.0.0.1:${port}`;
  const work = fs.mkdtempSync(path.join(process.env.AFTERGLOW_TEST_DIR || os.tmpdir(), 'afterglow-watch-')), folder = path.join(work, 'Music'); fs.mkdirSync(folder); let child;
  const start = () => new Promise((yes, no) => { child = spawn(process.execPath, [path.join(__dirname, '../server.cjs')], { env: { ...process.env, AFTERGLOW_PORT: String(port), AFTERGLOW_MEDIA: path.join(work, 'media'), AFTERGLOW_ADMIN_PASSWORD: 'correct horse battery', AFTERGLOW_QUIET_MS: '250' }, stdio: ['ignore', 'pipe', 'pipe'] }); let said = ''; child.stdout.on('data', d => /ready[\s\S]*Ctrl/.test(said += d) && yes()); child.once('exit', () => no(new Error(said))); }), stop = () => new Promise(ok => { child.once('exit', ok); child.kill(); });
  const get = async p => (await realFetch(base + p)).json(), titles = async () => (await get('/api/library')).tracks.map(t => t.title).sort(), until = async want => { for (let i = 0; i < 60; i++) { if (JSON.stringify(await titles()) === JSON.stringify(want)) return; await new Promise(ok => setTimeout(ok, 150)); } assert.deepEqual(await titles(), want); };
  const tone = (title, seed) => make.wav({ seconds: 2, seed, info: { INAM: title, IART: 'Olivia Rodrigo' } });
  try {
    fs.writeFileSync(path.join(folder, 'one.wav'), tone('the cure', 3)); await start();
    const cookie = (await realFetch(base + '/api/session', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Afterglow': '1' }, body: '{"password":"correct horse battery"}' })).headers.get('set-cookie').split(';')[0];
    await realFetch(base + '/api/folders', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Afterglow': '1', Cookie: cookie }, body: JSON.stringify({ folders: [{ path: folder, all: true }] }) }); await until(['the cure']); // nobody asked for a scan
    const before = (await get('/api/version')).version; fs.writeFileSync(path.join(folder, 'two.wav'), tone('drop dead', 4)); await until(['drop dead', 'the cure']); for (let i = 0; i < 40 && (await get('/api/version')).version <= before; i++) await new Promise(ok => setTimeout(ok, 50)); // it goes up once the list is saved
    assert.ok((await get('/api/version')).version > before);
    fs.unlinkSync(path.join(folder, 'one.wav')); await until(['drop dead']);
    await stop(); fs.writeFileSync(path.join(folder, 'three.wav'), tone('vampire', 5)); await start(); await until(['drop dead', 'vampire']); assert.deepEqual(await get('/api/services'), { apple: false, jamendo: false });
  } finally { if (child.exitCode === null) await stop(); fs.rmSync(work, { recursive: true, force: true }); }
});
