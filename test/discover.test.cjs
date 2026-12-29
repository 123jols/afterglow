const test = require('node:test'), assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const { createProxy, versionsOf } = require('../afterglow-proxy.cjs'), root = path.join(__dirname, '..'), port = Number(process.env.AFTERGLOW_TEST_PORT || 3110) + 7, KEY = 'test-key-that-must-stay-here';
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'afterglow-find-')), asked = []; let child, n8n;
const start = extra => { child = spawn(process.execPath, [path.join(root, 'server.cjs')], { env: { ...process.env, AFTERGLOW_PORT: String(port), AFTERGLOW_MEDIA: path.join(work, 'media'), ...extra }, stdio: ['ignore', 'pipe', 'pipe'] }); return new Promise((ok, no) => { let said = ''; child.stdout.on('data', d => /ready/.test(said += d) && ok()); child.stderr.on('data', d => { said += d; }); child.once('exit', () => no(new Error(said))); }); };
const stop = () => new Promise(ok => { child.once('exit', ok); child.kill(); });
const call = (method, target, body, headers = {}) => new Promise((ok, no) => { const text = body && JSON.stringify(body), req = http.request({ host: '127.0.0.1', port, method, path: target, headers: { ...(text && { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text), 'X-Afterglow': '1' }), ...headers } }, res => { let raw = ''; res.on('data', d => raw += d); res.on('end', () => { let data = null; try { data = JSON.parse(raw); } catch { /* not JSON */ } ok({ status: res.statusCode, raw, data }); }); }); req.on('error', no); req.end(text); });

const json = data => new Response(JSON.stringify(data));
// A proxy with a made-up n8n; say(name, body) gives { status, data, raw, headers }.
function proxyWith(fetch, { env, ...more } = {}) {
  const p = createProxy({ envFile: path.join(work, 'none'), env: { N8N_WEBHOOK_BASE: 'https://n8n.example/webhook', N8N_WEBHOOK_KEY: KEY, ...env }, fetch, ...more });
  return Object.assign(p, { say: async (name, body) => { const out = {}; await p.handle({ method: 'POST', headers: { 'content-type': 'application/json' }, body }, { writeHead: (s, h) => { out.status = s; out.headers = h; }, end: t => { out.raw = t; } }, name); return { ...out, data: JSON.parse(out.raw) }; } });
}

test.before(async () => {
  n8n = http.createServer((req, res) => { let raw = ''; req.on('data', d => raw += d); req.on('end', () => { asked.push({ url: req.url, key: req.headers['x-afterglow-key'], body: raw && JSON.parse(raw) }); res.setHeader('Content-Type', 'application/json'); if (/album/.test(req.url)) { res.statusCode = 404; return res.end('{"code":404,"message":"not registered"}'); } res.end(JSON.stringify({ success: true, results: [] })); }); });
  await new Promise(ok => n8n.listen(0, '127.0.0.1', ok));
  await start({ N8N_WEBHOOK_BASE: `http://127.0.0.1:${n8n.address().port}/webhook`, N8N_WEBHOOK_KEY: KEY });
});
test.after(async () => { await stop(); n8n.close(); fs.rmSync(work, { recursive: true, force: true }); });

test('asks n8n with the key and never shows the key', async () => {
  const id = '66c662b6-6e2f-4930-8610-912e24c63ed1', r = await call('POST', '/api/discover/artist', { artist: 'Mira Vale', artistId: id, url: 'https://evil.example', admin: true });
  assert.equal(r.status, 200); assert.equal(asked.at(-1).key, KEY); assert.equal(asked.at(-1).url, '/webhook/afterglow-artist'); assert.deepEqual(asked.at(-1).body, { artist: 'Mira Vale', artistId: id }); assert.ok(!r.raw.includes(KEY));
  // Also not when n8n refuses the key or sends it back in an error, and not in the log or the kept answers.
  const said = [], log = console.error; console.error = (...a) => said.push(a.join(' '));
  try { for (const [status, text] of [[401, `wrong ${KEY}`], [500, `<h1>${KEY}</h1>`], [502, JSON.stringify({ success: false, error: { code: 'x', message: `https://n8n.example/webhook ${KEY}` } })]]) { const p = proxyWith(async () => new Response(text, { status })), a = await p.say('artist', { artist: 'b' }); assert.ok(a.status >= 500); assert.ok(!/test-key|n8n|webhook/i.test(a.raw), a.raw); } } finally { console.error = log; }
  assert.ok(said.length >= 2 && !said.join().includes(KEY));
});
test('other websites and plain requests are refused', async () => {
  const before = asked.length, body = { query: 'x' };
  assert.equal((await call('POST', '/api/discover/search', body, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await call('POST', '/api/discover/search', body, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal((await call('POST', '/api/discover/search', body, { 'X-Afterglow': '0' })).status, 403);
  assert.equal(asked.length, before);
});
test('only the known questions pass', async () => {
  for (const name of ['cache', 'errors', 'videos', '../webhook', 'constructor', '']) assert.equal((await call('POST', '/api/discover/' + name, { a: 1 })).status, 404, name);
  assert.equal((await call('GET', '/api/discover/search')).status, 405);
});
test('a workflow that is not published gives a plain answer', async () => { const r = await call('POST', '/api/discover/album', { album: 'a', artist: 'b' }); assert.equal(r.status, 502); assert.equal(r.data.error.code, 'not_published'); });
test('the proxy file and .env are never served', async () => { for (const p of ['/afterglow-proxy.cjs', '/.env', '/.env.example', '/js/../.env']) assert.equal((await call('GET', p)).status, 404, p); });
test('good answers are kept, an answer with a source down only for a minute', async () => {
  let n = 0, state = 'rate_limited', now = 1e12; const p = proxyWith(async () => { n++; return json({ success: true, artist: { name: 'abc' }, providers: { musicbrainz: state } }); }, { now: () => now });
  const ask = () => p.say('artist', { artist: 'abc' });
  await ask(); await ask(); assert.equal(n, 1); state = 'ok'; now += 61000; await ask(); assert.equal(n, 2); now += 3600000; await p.say('artist', { artist: ' ABC ' }); assert.equal(n, 2);
  // Older facts are better than none when n8n is away.
  state = 'timeout'; now += 8 * 86400000; const old = await ask(); assert.equal(n, 3); assert.equal(old.data.stale, true); assert.equal(old.data.providers.musicbrainz, 'ok');
});
test('one search starts no workflow, and every page comes from one answer', async () => {
  const went = [], p = proxyWith(async u => { went.push(u); return json({ results: Array.from({ length: 30 }, (_, i) => ({ kind: 'song', trackId: i + 1, trackName: i ? `Gold ${i}` : 'Gold (Karaoke Version)', artistName: 'Mira', trackTimeMillis: 200000, trackViewUrl: 'https://music.apple.com/ph/album/x/1?i=2' })) }); });
  const a = await p.say('search', { query: 'Gold', limit: 25 }), b = await p.say('search', { query: 'gold', limit: 25, offset: 25 });
  assert.equal(went.length, 1); assert.match(went[0], /^https:\/\/itunes\.apple\.com\/search\?/); assert.equal(p.spent(), 0); assert.equal(a.data.results.length, 25); assert.equal(a.data.pagination.hasMore, true); assert.equal(b.data.results.length, 5); assert.equal(b.data.pagination.hasMore, false);
  assert.equal(a.data.results[0].original, true); assert.equal(b.data.results.at(-1).version, 'karaoke');
});
test('when Apple is busy the workflow is asked, and Apple is left alone', async () => {
  const went = [], p = proxyWith(async u => { went.push(u); return /apple/.test(u) ? new Response('', { status: 403 }) : json({ success: true, results: [], providers: {} }); });
  await p.say('search', { query: 'one' }); await p.say('search', { query: 'two' }); assert.deepEqual(went.map(u => /apple/.test(u) ? 'apple' : 'n8n'), ['apple', 'n8n', 'n8n']);
});
test('originals are told from copies', () => {
  for (const [title, version, more] of [['Into You', null], ['Live Forever', null], ['Cover Me Up', null], ['The Cure (2011 Remaster)', null], ['Into You (Live)', 'live'], ['Into You - Slowed + Reverb', 'slowed'], ['Into You (Sped Up)', 'sped_up'], ['Into You sped up', 'sped_up'], ['Into You (Alesso Remix)', 'remix'], ['Into You (Karaoke Version)', 'karaoke'], ['Into You', 'karaoke', { artist: 'Karaoke Stars' }], ['Into You', 'cover', { album: 'A Tribute to Somebody' }]]) assert.equal(versionsOf({ title, artist: 'a', ...more }).find(v => v !== 'remaster') || null, version, title);
});
test('n8n is left alone after it says stop, and after failures', async () => {
  let n = 0, now = 1e12, how = () => new Response('', { status: 429, headers: { 'Retry-After': '40' } }); const p = proxyWith(async () => { n++; return how(); }, { now: () => now }); let i = 0; const ask = () => p.say('artist', { artist: 'name ' + i++ });
  const first = await ask(); assert.equal(first.status, 503); assert.equal(first.data.error.code, 'resting'); assert.equal(first.headers['Retry-After'], '40'); await ask(); assert.equal(n, 1);
  now += 41000; how = () => { throw new TypeError('down'); }; await ask(); await ask(); assert.equal(n, 3); await ask(); assert.equal(n, 3); now += 16000; await ask(); assert.equal(n, 4); now += 16000; await ask(); assert.equal(n, 4); // the second break is longer
});
test('no more than so many a day, also after a restart', async () => {
  let n = 0, now = 1e12; const cacheFile = path.join(work, 'kept', 'answers.json'), make = () => proxyWith(async () => { n++; return json({ success: true, artist: { name: 'a' } }); }, { now: () => now, cacheFile, saveAfter: 0, env: { N8N_MAX_PER_DAY: '2' } });
  let p = make(); await p.say('artist', { artist: 'one' }); await p.say('artist', { artist: 'two' }); assert.equal((await p.say('artist', { artist: 'three' })).data.error.code, 'daily_limit'); await new Promise(ok => setTimeout(ok, 60));
  assert.ok(!fs.readFileSync(cacheFile, 'utf8').includes(KEY)); p = make(); assert.equal((await p.say('artist', { artist: 'one' })).status, 200); assert.equal((await p.say('artist', { artist: 'four' })).data.error.code, 'daily_limit'); assert.equal(n, 2);
  now += 86400000; assert.equal((await p.say('artist', { artist: 'four' })).status, 200); assert.equal(n, 3);
});
test('words that may not be shown: a clear reason, asked once', async () => {
  let n = 0; const p = proxyWith(async () => { n++; return json({ success: true, available: true, status: 'display_not_authorized', syncType: 'line', lines: [], message: 'turned off in the Lyrics Settings node', provider: 'lrclib' }); });
  for (const title of ['a', 'b', 'c']) { const { data } = await p.say('lyrics', { title, artist: 'x' }); assert.equal(data.available, false); assert.equal(data.reason, 'display_not_authorized'); assert.ok(!/node|settings/i.test(data.message)); } assert.equal(n, 1);
});
test('shown words are never kept', async () => {
  let n = 0; const p = proxyWith(async () => { n++; return json({ success: true, available: true, status: 'available', syncType: 'line', lines: [{ startMs: 0, text: 'made up line' }], provider: 'lrclib' }); });
  assert.equal((await p.say('lyrics', { title: 'a', artist: 'x' })).data.lines.length, 1); await p.say('lyrics', { title: 'a', artist: 'x' }); assert.equal(n, 2);
});
test('nothing personal leaves without consent, and bad questions cost nothing', async () => {
  let n = 0, body; const p = proxyWith(async (_, o) => { n++; body = JSON.parse(o.body); return json({ success: true, shelves: [] }); });
  await p.say('recommendations', { consent: 'true', likes: [{ title: 'secret' }], genres: ['x'], limit: 5 }); assert.deepEqual(body, { consent: false, limit: 5 });
  for (const [name, b] of [['lyrics', { title: 'a' }], ['album', { artist: 'a' }], ['song', { title: { $ne: 1 }, artist: 'a' }], ['artist', {}], ['search', { query: 'a' }]]) assert.equal((await p.say(name, b)).status, 400, name); assert.equal(n, 1);
});
test('without a key it says so', async () => {
  const p = proxyWith(async () => { throw new Error('nothing may be asked'); }, { env: { N8N_WEBHOOK_KEY: '' } }), r = await p.say('artist', { artist: 'abc' }); assert.equal(r.status, 503); assert.equal(r.data.error.code, 'not_configured');
});
test('the public version answers its own site and allowed sites only', async () => {
  const p = createProxy({ envFile: path.join(work, 'none'), env: { N8N_WEBHOOK_BASE: 'https://n8n.example/webhook', N8N_WEBHOOK_KEY: KEY, AFTERGLOW_ALLOWED_ORIGINS: 'https://friend.example' }, fetch: async () => new Response('{"success":true}') });
  const ask = async (headers, body = { query: 'abc' }) => { let status; await p.handler({ method: 'POST', url: '/api/discover/search', headers: { host: 'site.example', 'content-type': 'application/json', 'x-afterglow': '1', ...headers }, body }, { setHeader() {}, writeHead: s => { status = s; }, end() {} }); return status; };
  assert.equal(await ask({ origin: 'https://site.example' }), 200); assert.equal(await ask({ origin: 'https://friend.example' }), 200); assert.equal(await ask({ origin: 'https://evil.example' }), 403); assert.equal(await ask({}), 403); assert.equal(await ask({ origin: 'https://site.example', 'x-afterglow': '' }), 403);
});
test('links to video sites are taken out and videos are never asked for', async () => {
  const went = [], p = proxyWith(async (u, o) => { went.push([u, JSON.parse(o.body)]); return json({ success: true, track: { title: 'a', youtube: 'x', watch: 'https://youtu.be/abc' }, videos: [{ videoId: 'abcdefghijk' }], listenOn: [{ name: 'YouTube Music', url: 'https://music.youtube.com/search?q=a' }, { name: 'Spotify', url: 'https://open.spotify.com/search/a' }] }); });
  // An empty list would make the workflow load everything, videos too.
  for (const [include, sent] of [[['album', 'videos', 'video', 'lyrics'], ['album']], [['videos'], ['album', 'artist', 'related']], [[], ['album', 'artist', 'related']], [undefined, ['album', 'artist', 'related']]]) { const r = await p.say('song', { title: 'a' + went.length, artist: 'b', include }); assert.deepEqual(went.at(-1)[1].include, sent); assert.ok(!/youtu|videoId/i.test(r.raw)); assert.deepEqual(r.data.listenOn, [{ name: 'Spotify', url: 'https://open.spotify.com/search/a' }]); }
  const before = went.length; assert.equal((await p.say('video', { title: 'a', artist: 'b' })).status, 404); assert.equal(went.length, before);
});
test('messages are written for listeners', () => { for (const file of ['afterglow-proxy.cjs', 'js/afterglow-api.js']) for (const m of fs.readFileSync(path.join(root, file), 'utf8').matchAll(/(?:oops\(\d+|DiscoverError\('[a-z_]+'), (?:'[a-z_]+', )?'([^']*)'/g)) assert.ok(!/server|backend|n8n|webhook|\bkey\b|set up|api|json|discovery/i.test(m[1]), m[1]); });
test('the public page asks the portfolio, every other page asks its own server', async () => {
  const code = fs.readFileSync(path.join(__dirname, '..', 'js', 'afterglow-api.js'), 'utf8');
  for (const [hostname, start] of [['123jols.github.io', 'https://portfolio-iota-sand-jgrv3gwq99.vercel.app/api/discover/'], ['127.0.0.1', '/api/discover/'], ['github.io.evil.example', '/api/discover/']]) {
    let asked; const location = { hostname, protocol: 'https:' }, window = { AG: {}, location };
    new Function('window', 'location', 'fetch', code)(window, location, async url => { asked = url; return new Response(JSON.stringify({ success: true, videos: [] })); });
    assert.equal(window.AG.discover.getMusicVideos, undefined); await window.AG.discover.getArtistDetails('b'); assert.equal(asked, start + 'artist', hostname);
  }
});
test('only a listed website may ask from another address', async () => {
  const page = 'https://123jols.github.io', p = createProxy({ envFile: path.join(work, 'none'), env: { VERCEL: '1', N8N_WEBHOOK_BASE: 'https://n8n.example/webhook', N8N_WEBHOOK_KEY: KEY, AFTERGLOW_ALLOWED_ORIGINS: page }, fetch: async () => new Response(JSON.stringify({ success: true, artist: {} })) });
  const from = async (method, origin) => { let status; const headers = {}; await p.handler({ method, url: '/api/discover/artist', headers: { origin, host: 'portfolio.example', 'content-type': 'application/json', 'x-afterglow': '1', 'sec-fetch-site': 'cross-site' }, body: { artist: 'b' } }, { setHeader(k, v) { headers[k] = v; }, writeHead(s) { status = s; }, end() {} }); return [status, headers['Access-Control-Allow-Origin']]; };
  assert.deepEqual(await from('OPTIONS', page), [204, page]); assert.deepEqual(await from('POST', page), [200, page]); assert.equal((await from('OPTIONS', 'https://evil.example'))[0], 403); assert.equal((await from('POST', 'https://evil.example'))[0], 403);
});
test('the chart is fetched by the server, for a real country code only', async () => {
  let url; const p = createProxy({ envFile: path.join(work, 'none'), env: {}, fetch: async u => { url = u; return new Response(JSON.stringify({ feed: { updated: 'today', results: [{ id: '1', name: 'Gold', artistName: 'Mira' }] } })); } });
  const go = async body => { let said; await p.handle({ method: 'POST', headers: { 'content-type': 'application/json' }, body }, { writeHead() {}, end: t => { said = JSON.parse(t); } }, 'charts'); return said; };
  const r = await go({ country: 'us' }); assert.match(url, /\/us\/music\/most-played\//); assert.equal(r.songs[0].rank, 1); await go({ country: '../x' }); assert.match(url, /\/ph\/music\//);
});
