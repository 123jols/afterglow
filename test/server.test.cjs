const test = require('node:test'), assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const make = require('./make.cjs');
const port = Number(process.env.AFTERGLOW_TEST_PORT || 3110), base = `http://127.0.0.1:${port}`, root = path.join(__dirname, '..');
const work = fs.mkdtempSync(path.join(process.env.AFTERGLOW_TEST_DIR || os.tmpdir(), 'afterglow-')), media = path.join(work, 'media'), watched = path.join(work, 'watched'), whole = path.join(work, 'whole'), outside = path.join(work, 'outside');
const PASSWORD = 'correct horse battery'; let child, session = '';
async function start(password = PASSWORD) { const said = await open(password); session = password ? await signIn(password) : ''; return said; }
function open(password) {
  child = spawn(process.execPath, [path.join(root, 'server.cjs')], { env: { ...process.env, AFTERGLOW_PORT: String(port), AFTERGLOW_MEDIA: media, AFTERGLOW_MAX_MB: '2', AFTERGLOW_ADMIN_PASSWORD: password }, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((resolve, reject) => { let said = ''; child.stdout.on('data', d => /ready[\s\S]*Ctrl/.test(said += d) && resolve(said)); child.stderr.on('data', d => { said += d; }); child.once('exit', () => reject(new Error(said))); });
}
const stop = () => new Promise(resolve => { child.once('exit', resolve); child.kill(); });
// fetch() hides some headers, so requests are made by hand.
const call = (method, target, { body, headers = {}, json = true } = {}) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, method, path: target, headers: { ...(method !== 'GET' && method !== 'HEAD' && { 'X-Afterglow': '1' }), ...(session && { Cookie: session }), ...(body && json && !Buffer.isBuffer(body) && { 'Content-Type': 'application/json' }), ...headers } }, res => {
    const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => { const raw = Buffer.concat(chunks); let data = null; try { data = JSON.parse(raw); } catch { /* not JSON */ } resolve({ status: res.statusCode, headers: res.headers, raw, data }); });
  });
  const bytes = body && !Buffer.isBuffer(body) && json ? JSON.stringify(body) : body;
  if (bytes && !headers['Transfer-Encoding']) req.setHeader('Content-Length', Buffer.byteLength(bytes));
  req.on('error', reject); req.end(bytes);
});
const cookieOf = r => (r.headers['set-cookie'] || [''])[0].split(';')[0];
const signIn = async password => cookieOf(await call('POST', '/api/session', { body: { password } }));
const signedOut = { Cookie: '' };
const upload = async (name, bytes) => (await call('POST', '/api/uploads?name=' + encodeURIComponent(name), { body: bytes })).data?.upload;
const add = async (facts, parts) => { const ready = {}; for (const [k, [name, bytes]] of Object.entries(parts)) ready[k] = { upload: await upload(name, bytes) }; return call('POST', '/api/tracks', { body: { ...facts, parts: ready } }); };
const tracks = async () => (await call('GET', '/api/library')).data.tracks;
const tree = dir => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.relative(dir, path.join(e.parentPath, e.name)).replaceAll('\\', '/')).sort();
const snapshot = dir => tree(dir).map(f => { const s = fs.statSync(path.join(dir, f)); return [f, s.size, s.mtimeMs, fs.readFileSync(path.join(dir, f)).toString('base64')]; });
const put = (dir, name, bytes) => { const file = path.join(dir, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, bytes); return file; };

test.before(async () => { for (const d of [watched, whole, outside]) fs.mkdirSync(d); await start(); });
test.after(async () => { await stop(); fs.rmSync(work, { recursive: true, force: true }); });

test('serves the app and nothing else', async () => {
  for (const [p, type] of [['/', 'text/html'], ['/index.html', 'text/html'], ['/js/match.js', 'text/javascript'], ['/css/app.css', 'text/css'], ['/assets/0.mp3', 'audio/mpeg']]) { const r = await call('GET', p); assert.equal(r.status, 200, p); assert.ok(r.headers['content-type'].startsWith(type)); assert.equal(r.headers['x-content-type-options'], 'nosniff'); }
  for (const p of ['/server.cjs', '/.git/config', '/README.md', '/docs/ARCHITECTURE.md', '/test/make.cjs', '/js/../server.cjs', '/js/%2e%2e/server.cjs', '/js/..%2fserver.cjs', '/assets/..%5c..%5cserver.cjs', '/media/library.json', '/js/', '/js/none.js', '//evil.example/x', '/%00', '/assets/0.mp3::$DATA']) assert.equal((await call('GET', p)).status, 404, p);
  assert.equal((await call('GET', '/admin')).headers.location, base + '/manage'); assert.equal((await call('GET', '/player')).headers.location, base + '/#/playing');
  assert.equal((await call('GET', '/', { headers: { Host: `localhost:${port}` } })).status, 200); // listeners only
  for (const p of ['/admin', '/manage', '/manage.html']) assert.equal((await call('GET', p, { headers: { Host: `localhost:${port}` } })).headers.location, base + '/manage');
  assert.equal((await call('GET', '/', { headers: { Host: 'evil.example' } })).status, 403); assert.equal((await call('GET', '/api/library', { headers: { Host: `evil.example:${port}` } })).status, 403);
  assert.equal((await call('POST', '/')).status, 405);
});

test('refuses other websites', async () => {
  const body = { title: 'x', artist: 'y' };
  for (const headers of [{ Origin: 'https://evil.example' }, { Origin: 'null' }, { Origin: `http://localhost:${port}` }, { 'Sec-Fetch-Site': 'cross-site' }, { 'Sec-Fetch-Site': 'same-site' }, { 'X-Afterglow': '' }, { Host: `localhost:${port}` }])
    for (const [m, p] of [['POST', '/api/tracks'], ['POST', '/api/scan'], ['PUT', '/api/folders'], ['DELETE', '/api/tracks/x'], ['POST', '/api/uploads?name=a.mp3']]) assert.equal((await call(m, p, { body, headers })).status, 403, JSON.stringify(headers) + m + p);
  assert.equal((await call('GET', '/api/library', { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
  assert.equal((await call('OPTIONS', '/api/tracks', { headers: { Origin: 'https://evil.example', 'X-Afterglow': '' } })).status, 403);
  assert.equal((await call('POST', '/api/tracks', { body: 'title=x', json: false, headers: { 'Content-Type': 'text/plain' } })).status, 415);
  assert.deepEqual(await tracks(), []);
});

let song;
test('uploads, organises and streams', async () => {
  const bytes = make.wav({ seconds: 2, seed: 5 });
  const r = await add({ title: 'Into You', artist: 'Ariana Grande', album: 'Dangerous Woman', year: 2016, lines: [{ time: 1, text: 'a' }], colors: ['#ffffff', '#000000', '#123456'] }, { audio: ['x.wav', bytes], art: ['c.png', make.png], video: ['v.mp4', make.mp4({ video: true, tags: { title: 'v1' } })] });
  assert.equal(r.status, 200); song = r.data; assert.equal(song.store, 'server'); assert.equal(song.files.audio.name, 'x.wav'); assert.match(song.files.audio.hash, /^[0-9a-f]{64}$/);
  assert.deepEqual(tree(media).filter(f => f !== 'library.json'), ['Ariana Grande/Dangerous Woman/Into You.cover.png', 'Ariana Grande/Dangerous Woman/Into You.video.mp4', 'Ariana Grande/Dangerous Woman/Into You.wav']);
  assert.ok(!JSON.stringify(r.data).includes(work.slice(3)), 'no disk paths in answers');
  const at = `/api/media/${song.id}/audio`, full = await call('GET', at), tag = full.headers.etag;
  assert.equal(full.status, 200); assert.deepEqual(full.raw, bytes); assert.equal(full.headers['content-type'], 'audio/wav'); assert.equal(full.headers['accept-ranges'], 'bytes'); assert.match(full.headers['content-security-policy'], /sandbox/);
  const range = async (value, more = {}) => call('GET', at, { headers: { Range: value, ...more } });
  let p = await range('bytes=10-19'); assert.equal(p.status, 206); assert.equal(p.headers['content-range'], `bytes 10-19/${bytes.length}`); assert.deepEqual(p.raw, bytes.subarray(10, 20));
  p = await range('bytes=100-'); assert.equal(p.raw.length, bytes.length - 100); p = await range('bytes=-7'); assert.deepEqual(p.raw, bytes.subarray(-7)); p = await range('bytes=5-99999999'); assert.equal(p.headers['content-range'], `bytes 5-${bytes.length - 1}/${bytes.length}`);
  p = await range(`bytes=${bytes.length}-`); assert.equal(p.status, 416); assert.equal(p.headers['content-range'], `bytes */${bytes.length}`);
  for (const odd of ['bytes=9-3', 'bytes=0-1,4-5', 'lines=1-2', 'bytes=-']) assert.equal((await range(odd)).status, 200, odd);
  assert.equal((await range('bytes=0-1', { 'If-Range': tag })).status, 206); assert.equal((await range('bytes=0-1', { 'If-Range': '"old"' })).status, 200); assert.equal((await range('bytes=0-1', { 'If-Range': full.headers['last-modified'] })).status, 206);
  assert.equal((await call('GET', at, { headers: { 'If-None-Match': tag } })).status, 304);
  const head = await call('HEAD', at); assert.equal(head.headers['content-length'], String(bytes.length)); assert.equal(head.raw.length, 0);
  assert.equal((await call('GET', `/api/media/${song.id}/video`)).headers['content-type'], 'video/mp4'); assert.equal((await call('GET', `/api/media/${song.id}/art`)).headers['content-type'], 'image/png');
  for (const bad of [`/api/media/${song.id}/canvas`, `/api/media/${song.id}/files`, '/api/media/../library.json', '/api/media/%2e%2e%2flibrary.json/audio', '/api/media/x/audio', '/api/nothing']) assert.equal((await call('GET', bad)).status, 404, bad);
});

test('refuses duplicates, wrong kinds and files that are too big', async () => {
  const twin = await add({ title: 'Other', artist: 'Someone' }, { audio: ['y.wav', make.wav({ seconds: 2, seed: 5 })] }); assert.equal(twin.status, 409); assert.match(twin.data.error, /Into You/);
  for (const name of ['a.html', 'a.exe', 'a.mp3.html', 'noext', '']) assert.equal((await call('POST', '/api/uploads?name=' + name, { body: Buffer.from('hi') })).status, 415, name);
  assert.equal((await call('POST', '/api/uploads?name=a.mp3', { body: Buffer.alloc(0) })).status, 400);
  assert.equal((await call('POST', '/api/uploads?name=a.mp3', { body: Buffer.alloc(2 * 1048576 + 1) })).status, 413);
  assert.equal((await call('POST', '/api/uploads?name=a.mp3', { body: Buffer.alloc(2 * 1048576 + 1), headers: { 'Transfer-Encoding': 'chunked' } })).status, 413);
  assert.equal((await call('POST', '/api/tracks', { body: { title: 'x', artist: 'y', parts: { audio: { upload: await upload('c.png', make.png) } } } })).status, 415);
  assert.equal((await call('POST', '/api/tracks', { body: { title: 'x', artist: 'y', parts: { audio: { upload: '../../server.cjs' } } } })).status, 400);
  assert.equal((await tracks()).length, 1);
});

test('names from outside stay inside media/', async () => {
  const names = [['../../escape', '..', 'CON'], ['C:\\Windows\\x', 'AUX.txt', 'a/b\\c:d*?"<>|'], ['nul', '. .', 'dots... '], ['\u202egnp', 'x'.repeat(500), '🎵'.repeat(200)], ['com1', '.trash', 'LPT9.mp3']];
  for (const [i, [artist, album, title]] of names.entries()) {
    const r = await add({ artist, album, title }, { audio: [`..\\..\\${i}.wav`, make.wav({ seed: 50 + i })] }); assert.equal(r.status, 200, title); assert.equal((await call('GET', `/api/media/${r.data.id}/audio`)).status, 200);
    assert.equal((await call('DELETE', '/api/tracks/' + r.data.id)).status, 200);
  }
  for (const dir of fs.readdirSync(media).filter(f => !f.startsWith('.') && f !== 'library.json')) assert.ok(!/^(con|nul|aux|com1)$/i.test(dir), dir);
  assert.deepEqual(fs.readdirSync(work).sort(), ['media', 'outside', 'watched', 'whole']);
});

test('edits, replaces and removes; own files go to the trash', async () => {
  let r = await call('POST', '/api/tracks', { body: { id: song.id, title: 'Into You!', videoOffset: 5.25, hidden: true, parts: { video: null }, evil: 1, files: { audio: 'C:/x' }, audio: 'C:/x' } });
  assert.equal(r.data.title, 'Into You!'); assert.equal(r.data.videoOffset, 5.25); assert.equal(r.data.hidden, true); assert.equal(r.data.video, null); assert.equal(r.data.evil, undefined); assert.equal(r.data.artist, 'Ariana Grande'); assert.equal(r.data.lines.length, 1);
  assert.ok(tree(path.join(media, '.trash')).some(f => f.endsWith('Into You.video.mp4')));
  const before = r.data.audio; r = await call('POST', '/api/tracks', { body: { id: song.id, parts: { audio: { upload: await upload('n.wav', make.wav({ seed: 77 })) } } } }); assert.notEqual(r.data.audio, before);
  assert.equal((await call('POST', '/api/tracks', { body: { id: 'gone', title: 'x' } })).status, 404);
  const friend = await call('POST', '/api/tracks', { body: { title: 'Friend', artist: 'Ariana Grande', parts: { art: { from: song.id } } } });
  assert.equal((await call('DELETE', '/api/tracks/' + song.id)).status, 200); assert.equal((await call('GET', `/api/media/${song.id}/audio`)).status, 404);
  assert.equal((await call('GET', `/api/media/${friend.data.id}/art`)).status, 200, 'a shared picture stays while someone uses it');
  await call('DELETE', '/api/tracks/' + friend.data.id); assert.equal((await tracks()).length, 0); assert.ok(tree(path.join(media, '.trash')).some(f => f.endsWith('.cover.png')));
});

test('watched folders are read, never changed', async () => {
  put(watched, 'Music/01 - Ariana Grande - 7 rings.mp3', make.cat(make.id3(3, [['TIT2', make.latin('7 rings')], ['TPE1', make.latin('Ariana Grande')], ['APIC', make.cat('\0image/png\0\x03\0', make.png)]]), make.mp3(200)));
  put(watched, 'Videos/7 Rings_lyrics.mp4', make.mp4({ video: true, tags: { title: 'x9'.slice(0, 0) || 'Track 1' } })); put(watched, 'Music/7 rings (Remix).mp3', make.mp3(50)); put(watched, 'Music/Someone Else - Private.mp3', make.mp3(60)); put(watched, 'Music/7 rings.lrc', '[00:01.00]line');
  put(watched, 'Music/copy/7 rings.mp3', fs.readFileSync(path.join(watched, 'Music/01 - Ariana Grande - 7 rings.mp3'))); put(watched, '.hidden/positions.mp3', make.mp3(70)); put(watched, '$Recycle.Bin/positions.mp3', make.mp3(71)); put(watched, 'Pictures/holiday.jpg', make.png);
  put(outside, 'positions.mp3', make.mp3(72)); fs.symlinkSync(outside, path.join(watched, 'link'), 'junction');
  put(whole, 'Band - Tune.wav', make.wav({ seed: 9 })); put(whole, 'cover.png', make.cat(make.png, 'z')); put(whole, 'broken.mp4', Buffer.alloc(300, 7));
  const before = [snapshot(watched), snapshot(whole)];
  for (const bad of ['relative/x', '..', '\\\\server\\share', '//server/share', '', path.join(work, 'none'), path.join(watched, 'Music/7 rings.lrc'), path.join(media, '.trash')]) assert.equal((await call('PUT', '/api/folders', { body: { folders: [{ path: bad }] } })).status, 400, bad);
  assert.equal((await call('PUT', '/api/folders', { body: { folders: 'x' } })).status, 400);
  assert.equal((await call('PUT', '/api/folders', { body: { folders: [{ path: watched, all: false }, { path: whole, all: true }] } })).status, 200); assert.equal((await call('GET', '/api/folders')).data.folders.length, 2);
  const report = (await call('POST', '/api/scan', { body: {} })).data, list = await tracks(), seven = list.find(t => t.title === '7 rings');
  assert.deepEqual(list.map(t => t.title).sort(), ['7 rings', 'Tune', 'broken']); assert.ok(seven.audio && seven.video && seven.art); assert.equal(seven.album, 'Thank U, Next'); assert.equal(seven.lines.length, 1); assert.ok(seven.duration > 5);
  assert.equal(report.scanned, 10); assert.equal(report.added, 3); assert.equal(report.duplicates, 1); assert.equal(report.errors, 0);
  assert.equal((await call('GET', `/api/media/${seven.id}/audio`)).status, 200);
  const again = (await call('POST', '/api/scan', { body: {} })).data; assert.equal(again.added, 0); assert.equal((await tracks()).length, 3);
  await call('DELETE', '/api/tracks/' + seven.id); await call('POST', '/api/scan', { body: {} });
  assert.ok(!(await tracks()).some(t => t.files.audio?.name === '01 - Ariana Grande - 7 rings.mp3'), 'a removed song does not return by itself');
  assert.deepEqual([snapshot(watched), snapshot(whole)], before);
});

test('a folder that is no longer watched is out of reach, and comes back unchanged', async () => {
  const tune = (await tracks()).find(t => t.title === 'Tune'); await call('POST', '/api/tracks', { body: { id: tune.id, title: 'Tune, renamed' } });
  await call('PUT', '/api/folders', { body: { folders: [] } }); assert.equal((await call('GET', `/api/media/${tune.id}/audio`)).status, 404); assert.ok(!(await tracks()).some(t => t.id === tune.id));
  await call('PUT', '/api/folders', { body: { folders: [{ path: whole, all: true }] } }); assert.equal((await tracks()).find(t => t.id === tune.id).title, 'Tune, renamed');
});

test('files dropped into media/ are found, and everything survives a restart', async () => {
  put(media, 'New Artist/First Album/02 Opening.wav', make.wav({ seed: 31 })); put(media, 'New Artist/First Album/02 Opening.video.mp4', make.mp4({ video: true, seconds: 8, tags: {} }));
  await call('POST', '/api/scan', { body: {} }); const found = (await tracks()).find(t => t.title === 'Opening');
  assert.deepEqual([found.artist, found.album, found.trackNo, !!found.video], ['New Artist', 'First Album', 2, true]);
  const before = await tracks(); await stop(); await start(); assert.deepEqual(await tracks(), before);
  await stop(); fs.writeFileSync(path.join(media, 'library.json'), '{ broken'); await start(); assert.deepEqual(await tracks(), []); assert.ok(fs.readdirSync(media).some(f => f.startsWith('library.broken-')));
  await call('POST', '/api/scan', { body: {} }); assert.ok((await tracks()).some(t => t.title === 'Opening'));
});

test('a stopped upload leaves nothing behind', async () => {
  await new Promise(resolve => { const req = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/api/uploads?name=a.mp3', headers: { 'X-Afterglow': '1', 'Content-Length': 500000 } }); req.on('error', () => {}); req.on('close', resolve); req.write(Buffer.alloc(1000)); setTimeout(() => req.destroy(), 150); });
  await new Promise(next => setTimeout(next, 200)); const left = fs.readdirSync(path.join(media, '.uploads')).length; assert.ok(left <= 0, `${left} left`); assert.equal((await call('GET', '/api/library')).status, 200);
});

// ---------- The private side ----------
test('without a sign-in nothing can be changed or looked into', async () => {
  const before = snapshot(media).filter(f => f[0] !== 'library.json'), id = (await tracks())[0].id;
  for (const [m, p, body] of [['POST', '/api/tracks', { title: 'x' }], ['POST', '/api/tracks', { id, title: 'x' }], ['DELETE', '/api/tracks/' + id], ['POST', '/api/uploads?name=a.mp3', Buffer.from('hi')], ['POST', '/api/scan', {}], ['GET', '/api/folders'], ['PUT', '/api/folders', { folders: [] }], ['GET', '/api/publish'], ['PUT', '/api/publish/folder', { path: work }], ['POST', '/api/publish', {}], ['GET', '/api/publish/cover/one.webp']])
    for (const headers of [signedOut, { Cookie: `afterglow_manage_${port}=` }, { Cookie: `afterglow_manage_${port}=${'A'.repeat(43)}` }]) assert.equal((await call(m, p, { body, headers })).status, 401, m + p);
  assert.deepEqual(snapshot(media).filter(f => f[0] !== 'library.json'), before); assert.ok((await tracks()).some(t => t.id === id && t.title !== 'x'));
});

test('the page and its scripts are served only after a sign-in', async () => {
  for (const p of ['/manage', '/manage.html']) { const no = await call('GET', p, { headers: signedOut }), yes = await call('GET', p); assert.equal(no.status, 401); assert.match(String(no.raw), /Sign in/); assert.ok(!/studio/.test(no.raw)); assert.equal(no.headers['cache-control'], 'no-store'); assert.equal(yes.status, 200); assert.match(String(yes.raw), /noindex/); assert.equal(yes.headers['cache-control'], 'no-store'); }
  for (const p of ['/js/studio.js', '/js/manage.js', '/js/publish.js', '/css/manage.css', '/css/studio.css']) { assert.equal((await call('GET', p, { headers: signedOut })).status, 401, p); assert.equal((await call('GET', p)).status, 200, p); }
  for (const p of ['/JS/studio.js', '/js/STUDIO.js', '/js/Publish.js', '/css/Studio.css', '/Manage.html', '/js/%73tudio.js', '/signin.html', '/.env']) assert.notEqual((await call('GET', p, { headers: signedOut })).status, 200, p);
  for (const p of ['/', '/js/library.js', '/js/player.js']) assert.equal((await call('GET', p, { headers: signedOut })).status, 200, p);
});

test('a listener hears the music and sees no private facts', async () => {
  const mine = (await add({ title: 'Quiet', artist: 'Me', show: true, rights: true, published: { id: 'quiet' }, lines: [{ time: 1, text: 'a' }] }, { audio: ['C-Private Name.wav', make.wav({ seed: 401 })] })).data, hidden = (await add({ title: 'Secret', artist: 'Me', hidden: true }, { audio: ['s.wav', make.wav({ seed: 402 })] })).data;
  const r = await call('GET', '/api/library', { headers: signedOut }), quiet = r.data.tracks.find(t => t.id === mine.id); assert.equal(r.data.app, 'afterglow');
  assert.deepEqual([quiet.title, quiet.artist, quiet.audio, quiet.lines.length], ['Quiet', 'Me', mine.audio, 1]); assert.ok(!r.data.tracks.some(t => t.id === hidden.id));
  for (const t of r.data.tracks) for (const k of ['files', 'published', 'rights', 'show', 'hidden', 'effect', 'parts']) assert.ok(!(k in t), k); assert.ok(!String(r.raw).includes('Private Name') && !String(r.raw).includes(mine.files.audio.hash));
  assert.equal((await call('GET', `/api/media/${mine.id}/audio`, { headers: signedOut })).status, 200); assert.equal((await call('GET', `/api/media/${hidden.id}/audio`, { headers: signedOut })).status, 404); assert.equal((await call('GET', `/api/media/${hidden.id}/audio`)).status, 200);
});

test('signing in, signing out and other websites', async () => {
  const r = await call('POST', '/api/session', { body: { password: PASSWORD }, headers: signedOut }), set = r.headers['set-cookie'][0], other = cookieOf(r);
  assert.equal(r.status, 200); for (const flag of [/; HttpOnly/, /; SameSite=Strict/, /; Path=\//, /; Max-Age=43200/, /=[\w-]{43};/]) assert.match(set, flag); assert.notEqual(other, session); assert.ok(!String(r.raw).includes(other.split('=')[1]));
  assert.equal((await call('GET', '/api/session', { headers: { Cookie: other } })).data.signedIn, true); assert.equal((await call('GET', '/api/session', { headers: signedOut })).data.signedIn, false);
  for (const headers of [{ Origin: 'https://evil.example' }, { 'Sec-Fetch-Site': 'cross-site' }, { 'X-Afterglow': '' }]) for (const m of ['POST', 'DELETE']) assert.equal((await call(m, '/api/session', { body: { password: PASSWORD }, headers })).status, 403);
  const out = await call('DELETE', '/api/session', { headers: { Cookie: other } }); assert.match(out.headers['set-cookie'][0], /=; .*Max-Age=0/); assert.equal((await call('GET', '/api/folders', { headers: { Cookie: other } })).status, 401); assert.equal((await call('GET', '/api/folders')).status, 200, 'the other session stays');
});

test('wrong passwords are refused, and after five there is a pause', async () => {
  for (const password of [PASSWORD + 'x', '', null, 5, 'x'.repeat(5000)]) { const r = await call('POST', '/api/session', { body: { password }, headers: signedOut }); assert.equal(r.status, 401); assert.equal(r.headers['set-cookie'], undefined); }
  const r = await call('POST', '/api/session', { body: { password: PASSWORD }, headers: signedOut }); assert.equal(r.status, 429); assert.ok(+r.headers['retry-after'] > 0 && +r.headers['retry-after'] <= 60); assert.equal((await call('GET', '/api/folders')).status, 200, 'who is signed in stays signed in');
});

test('without a password of your own there is a new code each time', async () => {
  const codeOf = said => /code for Manage: ([A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4})/.exec(said)[1]; await stop(); const first = codeOf(await start('')); await stop(); const second = codeOf(await start('')); assert.notEqual(first, second);
  assert.equal((await call('GET', '/api/folders')).status, 401); assert.equal((await call('POST', '/api/session', { body: { password: first } })).status, 401);
  assert.match(await signIn(second.toLowerCase().replaceAll('-', ' ')), /=[\w-]{43}$/);
});
