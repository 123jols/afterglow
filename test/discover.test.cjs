const test = require('node:test'), assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const { createProxy } = require('../afterglow-proxy.cjs'), root = path.join(__dirname, '..'), port = Number(process.env.AFTERGLOW_TEST_PORT || 3110) + 7, KEY = 'test-key-that-must-stay-here';
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'afterglow-find-')), asked = []; let child, n8n;
const start = extra => { child = spawn(process.execPath, [path.join(root, 'server.cjs')], { env: { ...process.env, AFTERGLOW_PORT: String(port), AFTERGLOW_MEDIA: path.join(work, 'media'), ...extra }, stdio: ['ignore', 'pipe', 'pipe'] }); return new Promise((ok, no) => { let said = ''; child.stdout.on('data', d => /ready/.test(said += d) && ok()); child.stderr.on('data', d => { said += d; }); child.once('exit', () => no(new Error(said))); }); };
const stop = () => new Promise(ok => { child.once('exit', ok); child.kill(); });
const call = (method, target, body, headers = {}) => new Promise((ok, no) => { const text = body && JSON.stringify(body), req = http.request({ host: '127.0.0.1', port, method, path: target, headers: { ...(text && { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text), 'X-Afterglow': '1' }), ...headers } }, res => { let raw = ''; res.on('data', d => raw += d); res.on('end', () => { let data = null; try { data = JSON.parse(raw); } catch { /* not JSON */ } ok({ status: res.statusCode, raw, data }); }); }); req.on('error', no); req.end(text); });

test.before(async () => {
  n8n = http.createServer((req, res) => { let raw = ''; req.on('data', d => raw += d); req.on('end', () => { asked.push({ url: req.url, key: req.headers['x-afterglow-key'], body: raw && JSON.parse(raw) }); res.setHeader('Content-Type', 'application/json'); if (/album/.test(req.url)) { res.statusCode = 404; return res.end('{"code":404,"message":"not registered"}'); } res.end(JSON.stringify({ success: true, results: [] })); }); });
  await new Promise(ok => n8n.listen(0, '127.0.0.1', ok));
  await start({ N8N_WEBHOOK_BASE: `http://127.0.0.1:${n8n.address().port}/webhook`, N8N_WEBHOOK_KEY: KEY });
});
test.after(async () => { await stop(); n8n.close(); fs.rmSync(work, { recursive: true, force: true }); });

test('asks n8n with the key and never shows the key', async () => {
  const r = await call('POST', '/api/discover/search', { query: 'Wet the Bed', url: 'https://evil.example', admin: true });
  assert.equal(r.status, 200); assert.equal(asked.at(-1).key, KEY); assert.equal(asked.at(-1).url, '/webhook/afterglow-search'); assert.deepEqual(asked.at(-1).body, { query: 'Wet the Bed' }); assert.ok(!r.raw.includes(KEY));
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
test('an answer is remembered only when every source worked', async () => {
  let n = 0, state = 'rate_limited'; const p = createProxy({ envFile: path.join(work, 'none'), env: { N8N_WEBHOOK_BASE: 'https://n8n.example/webhook', N8N_WEBHOOK_KEY: KEY }, fetch: async () => { n++; return new Response(JSON.stringify({ success: true, providers: { musicbrainz: state } })); } });
  const ask = () => p.handle({ method: 'POST', headers: { 'content-type': 'application/json' }, body: { query: 'abc' } }, { writeHead() {}, end() {} }, 'search');
  await ask(); await ask(); assert.equal(n, 2); state = 'ok'; await ask(); await ask(); assert.equal(n, 3);
});
test('without a key it says so', async () => {
  const said = []; const res = { writeHead: s => said.push(s), end: b => said.push(JSON.parse(b)) };
  await createProxy({ envFile: path.join(work, 'none'), env: { N8N_WEBHOOK_BASE: 'https://n8n.example/webhook', N8N_WEBHOOK_KEY: '' } }).handle({ method: 'POST', headers: { 'content-type': 'application/json' }, body: { query: 'abc' } }, res, 'search');
  assert.equal(said[0], 503); assert.equal(said[1].error.code, 'not_configured');
});
test('the public version answers its own site and allowed sites only', async () => {
  const p = createProxy({ envFile: path.join(work, 'none'), env: { N8N_WEBHOOK_BASE: 'https://n8n.example/webhook', N8N_WEBHOOK_KEY: KEY, AFTERGLOW_ALLOWED_ORIGINS: 'https://friend.example' }, fetch: async () => new Response('{"success":true}') });
  const ask = async (headers, body = { query: 'abc' }) => { let status; await p.handler({ method: 'POST', url: '/api/discover/search', headers: { host: 'site.example', 'content-type': 'application/json', 'x-afterglow': '1', ...headers }, body }, { setHeader() {}, writeHead: s => { status = s; }, end() {} }); return status; };
  assert.equal(await ask({ origin: 'https://site.example' }), 200); assert.equal(await ask({ origin: 'https://friend.example' }), 200); assert.equal(await ask({ origin: 'https://evil.example' }), 403); assert.equal(await ask({}), 403); assert.equal(await ask({ origin: 'https://site.example', 'x-afterglow': '' }), 403);
});
test('links to video sites are taken out and videos are never asked for', async () => {
  let body; const p = createProxy({ envFile: path.join(work, 'none'), env: { N8N_WEBHOOK_BASE: 'https://n8n.example/webhook', N8N_WEBHOOK_KEY: KEY }, fetch: async (_, o) => { body = JSON.parse(o.body); return new Response(JSON.stringify({ success: true, track: { title: 'a', youtube: 'x', watch: 'https://youtu.be/abc' }, videos: [{ videoId: 'abcdefghijk' }], listenOn: [{ name: 'YouTube Music', url: 'https://music.youtube.com/search?q=a' }, { name: 'Spotify', url: 'https://open.spotify.com/search/a' }] })); } });
  let said; await p.handle({ method: 'POST', headers: { 'content-type': 'application/json' }, body: { title: 'a', artist: 'b', include: ['album', 'videos'] } }, { writeHead() {}, end: t => { said = t; } }, 'song');
  assert.deepEqual(body.include, ['album']); assert.ok(!/youtu|videoId/i.test(said)); assert.deepEqual(JSON.parse(said), { success: true, track: { title: 'a' }, listenOn: [{ name: 'Spotify', url: 'https://open.spotify.com/search/a' }] });
});
test('messages are written for listeners', () => { for (const file of ['afterglow-proxy.cjs', 'js/afterglow-api.js']) for (const m of fs.readFileSync(path.join(root, file), 'utf8').matchAll(/(?:oops\(\d+|DiscoverError\('[a-z_]+'), (?:'[a-z_]+', )?'([^']*)'/g)) assert.ok(!/server|backend|n8n|webhook|\bkey\b|set up|api|json|discovery/i.test(m[1]), m[1]); });
test('the video answer keeps its source, and only known fields are sent', async () => {
  let body; const p = createProxy({ envFile: path.join(work, 'none'), env: { N8N_WEBHOOK_BASE: 'https://n8n.example/webhook', N8N_WEBHOOK_KEY: KEY }, fetch: async (_, o) => { body = JSON.parse(o.body); return new Response(JSON.stringify({ success: true, videos: [{ videoId: 'abcdefghijk', watchUrl: 'https://www.youtube.com/watch?v=abcdefghijk' }], provider: { status: 'ok' } })); } });
  let said; await p.handle({ method: 'POST', headers: { 'content-type': 'application/json' }, body: { title: 'a', artist: 'b', url: 'https://evil.example', key: 'x' } }, { writeHead() {}, end: t => { said = t; } }, 'video'); assert.deepEqual(body, { title: 'a', artist: 'b' }); assert.equal(JSON.parse(said).videos[0].videoId, 'abcdefghijk'); assert.ok(!said.includes(KEY));
});
test('the public page asks the portfolio, every other page asks its own server', async () => {
  const code = fs.readFileSync(path.join(__dirname, '..', 'js', 'afterglow-api.js'), 'utf8');
  for (const [hostname, start] of [['123jols.github.io', 'https://portfolio-iota-sand-jgrv3gwq99.vercel.app/api/discover/'], ['127.0.0.1', '/api/discover/'], ['github.io.evil.example', '/api/discover/']]) {
    let asked; const location = { hostname, protocol: 'https:' }, window = { AG: {}, location };
    new Function('window', 'location', 'fetch', code)(window, location, async url => { asked = url; return new Response(JSON.stringify({ success: true, videos: [] })); });
    await window.AG.discover.getMusicVideos({ title: 'a', artist: 'b' }); assert.equal(asked, start + 'video', hostname);
  }
});
test('only a listed website may ask from another address', async () => {
  const page = 'https://123jols.github.io', p = createProxy({ envFile: path.join(work, 'none'), env: { VERCEL: '1', N8N_WEBHOOK_BASE: 'https://n8n.example/webhook', N8N_WEBHOOK_KEY: KEY, AFTERGLOW_ALLOWED_ORIGINS: page }, fetch: async () => new Response(JSON.stringify({ success: true, videos: [] })) });
  const from = async (method, origin) => { let status; const headers = {}; await p.handler({ method, url: '/api/discover/video', headers: { origin, host: 'portfolio.example', 'content-type': 'application/json', 'x-afterglow': '1', 'sec-fetch-site': 'cross-site' }, body: { title: 'a', artist: 'b' } }, { setHeader(k, v) { headers[k] = v; }, writeHead(s) { status = s; }, end() {} }); return [status, headers['Access-Control-Allow-Origin']]; };
  assert.deepEqual(await from('OPTIONS', page), [204, page]); assert.deepEqual(await from('POST', page), [200, page]); assert.equal((await from('OPTIONS', 'https://evil.example'))[0], 403); assert.equal((await from('POST', 'https://evil.example'))[0], 403);
});
test('the chart is fetched by the server, for a real country code only', async () => {
  let url; const p = createProxy({ envFile: path.join(work, 'none'), env: {}, fetch: async u => { url = u; return new Response(JSON.stringify({ feed: { updated: 'today', results: [{ id: '1', name: 'Gold', artistName: 'Mira' }] } })); } });
  const go = async body => { let said; await p.handle({ method: 'POST', headers: { 'content-type': 'application/json' }, body }, { writeHead() {}, end: t => { said = JSON.parse(t); } }, 'charts'); return said; };
  const r = await go({ country: 'us' }); assert.match(url, /\/us\/music\/most-played\//); assert.equal(r.songs[0].rank, 1); await go({ country: '../x' }); assert.match(url, /\/ph\/music\//);
});
