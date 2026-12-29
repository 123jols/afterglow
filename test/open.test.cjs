const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '..');
globalThis.AG = {}; require('../js/match.js'); require('../js/afterglow-api.js'); const catalog = require('../js/open-catalog.js'), open = require('../js/open-music.js'), AG = globalThis.AG, { createProxy, findPlayable } = require('../afterglow-proxy.cjs');
const MOODS = ['drive', 'golden', 'focus', 'heart', 'nostalgia', 'energy', 'night'], HOSTS = ['archive.org', 'upload.wikimedia.org'];

test('every catalogue track is complete, unique and openly licensed', () => {
  assert.ok(catalog.length >= 45); assert.equal(new Set(catalog.map(t => t.id)).size, catalog.length); assert.equal(new Set(catalog.map(t => t.artist + '|' + t.title)).size, catalog.length);
  for (const t of catalog) {
    assert.match(t.id, /^open-[a-z0-9-]+$/); assert.equal(t.store, 'open', t.id); assert.ok(t.title && t.artist && t.album && t.genre, t.id); assert.ok(!/[[\]_]|\.mp3/i.test(t.title), t.title); assert.ok(t.duration > 60 && t.duration < 900, t.id);
    for (const u of [t.audio, t.video].filter(Boolean)) assert.ok(u.startsWith('https://') && HOSTS.includes(new URL(u).hostname), u); assert.ok(t.audio || t.video, t.id); assert.equal(t.sound, t.audio ? 'audio' : 'video');
    for (const p of [t.art, t.poster].filter(Boolean)) assert.ok(/^assets\/[\w-]+\.webp$/.test(p) && fs.existsSync(path.join(root, p)), p);
    assert.match(t.licence.name, /^CC BY(-NC)?(-ND|-SA)? \d\.\d$/); assert.ok(t.licence.url.startsWith('https://creativecommons.org/')); assert.ok(t.source.url.startsWith('https://')); assert.ok(t.moods.length && t.moods.every(m => MOODS.includes(m)), t.id);
  }
  for (const m of MOODS) assert.ok(catalog.filter(t => t.moods.includes(m)).length >= 8, m);
});
test('a file of your own comes before the catalogue, and nothing else is playable', () => {
  const own = { id: 'x', title: 'Miami call', artist: 'herr doktor', audio: 'k', store: 'browser' };
  assert.deepEqual(open.resolve({ title: 'Miami Call', artist: 'Herr Doktor' }, [own]), { playable: true, playbackType: 'library', track: own });
  assert.equal(open.resolve({ title: 'Miami Call', artist: 'Herr Doktor' }, [{ ...own, audio: null }]).playbackType, 'authorized');
  assert.deepEqual(open.resolve({ title: 'Wet the Bed', artist: 'Chris Brown' }, [own]), { playable: false, playbackType: null, track: null });
  assert.equal(open.resolve({ title: 'Miami Call', artist: 'Someone Else' }, []).playable, false);
});
test('related songs leave out the song itself and mix artists', () => { const t = open.tracks[0], r = open.related(t, 8); assert.equal(r.length, 8); assert.ok(!r.some(x => x.id === t.id)); assert.ok(new Set(r.map(x => x.artist)).size > 1); });
test('search answers from the catalogue without a connection', async () => { const real = globalThis.fetch; globalThis.fetch = async () => { throw new TypeError('offline'); }; try { assert.ok((await open.search('miami')).some(t => t.title === 'Miami Call')); assert.deepEqual(await open.search('zzzz qqqq'), []); } finally { globalThis.fetch = real; } });

const item = (more = {}, files) => ({ metadata: { identifier: 'abc_1', title: 'Night Songs [abc001]', creator: 'Mira', licenseurl: 'http://creativecommons.org/licenses/by-nc/3.0/', subject: ['netlabel', 'synthwave'], ...more }, files: files || [{ name: '01 Night Call.mp3', title: '01 Night Call', length: '03:20', size: '900', source: 'original' }, { name: 'b.mp3', title: 'Night Call', length: '200', size: '500', source: 'derivative' }, { name: 'c.mp3', title: 'Night Call (Someone Remix)', length: '200', size: '500' }, { name: 'cover.jpg', source: 'original', size: '50000' }] });
const archive = (items, log = []) => async url => { log.push(String(url)); const u = new URL(url); return new Response(JSON.stringify(u.pathname.startsWith('/metadata/') ? items[u.pathname.slice(10)] : { response: { docs: Object.keys(items).map(identifier => ({ identifier, title: 'x' })) } })); };
test('finds playable recordings in one shape', async () => {
  const r = await findPlayable({ query: 'night' }, archive({ abc_1: item() })); assert.equal(r.provider.status, 'ok'); assert.equal(r.results.length, 1); const t = r.results[0];
  assert.deepEqual([t.title, t.artist, t.album, t.genre, t.durationMs, t.playable, t.playbackType, t.audio, t.artwork, t.licence.name], ['Night Call', 'Mira', 'Night Songs', 'Synthwave', 200000, true, 'authorized', 'https://archive.org/download/abc_1/b.mp3', 'https://archive.org/download/abc_1/cover.jpg', 'CC BY-NC 3.0']);
  const shaped = open.fromAnswer(t); assert.equal(shaped.store, 'open'); assert.equal(shaped.duration, 200); assert.equal(open.fromAnswer({ ...t, audio: 'javascript:alert(1)' }), null);
});
test('leaves out what is not clearly allowed', async () => {
  for (const bad of [{ licenseurl: null }, { licenseurl: 'https://example.org/licenses/by/3.0/' }, { title: 'Night Remixes' }, { title: 'Various Artists - Night' }, { subject: ['night', 'porn'] }]) assert.equal((await findPlayable({ query: 'night' }, archive({ abc_1: item(bad) }))).results.length, 0, JSON.stringify(bad));
  const many = item({}, ['a', 'b', 'c', 'd'].map(a => ({ name: a + '.mp3', title: 'Night ' + a, artist: 'Artist ' + a, length: '200', size: '5' }))); assert.equal((await findPlayable({ query: 'night' }, archive({ abc_1: many }))).results.length, 0);
});
test('a visitor cannot change the question or the host', async () => { const log = []; await findPlayable({ query: 'xy) OR collection:(opensource_audio https://evil.example' }, archive({ '../evil': item() }, log)); assert.equal(log.length, 1); const u = new URL(log[0]); assert.equal(u.hostname, 'archive.org'); assert.match(u.searchParams.get('q'), /^collection:netlabels AND mediatype:audio AND licenseurl:\*creativecommons\* AND \(title:xy OR/); assert.equal(u.searchParams.get('q').match(/collection:/g).length, 1); });
test('a source that is down gives an empty list, and only good answers are remembered', async () => {
  let n = 0, down = true; const good = archive({ abc_1: item() }), p = createProxy({ envFile: 'none', env: { N8N_WEBHOOK_BASE: '', N8N_WEBHOOK_KEY: '' }, fetch: async u => { n++; if (down) throw new TypeError('down'); return good(u); } });
  const ask = body => new Promise(ok => { let s; p.handle({ method: 'POST', headers: { 'content-type': 'application/json' }, body }, { writeHead: x => { s = x; }, end: t => ok({ s, d: JSON.parse(t) }) }, 'playable'); });
  let r = await ask({ query: 'night' }); assert.equal(r.s, 200); assert.deepEqual(r.d, { success: true, results: [], provider: { status: 'unreachable' } });
  down = false; r = await ask({ query: 'night' }); assert.equal(r.d.results.length, 1); const before = n; await ask({ query: 'night' }); assert.equal(n, before);
  assert.equal((await ask({ query: { a: 1 } })).s, 400);
});
