const test = require('node:test'), assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm'), { spawn, spawnSync } = require('node:child_process');
const make = require('./make.cjs'), P = require('../js/publish.js');
const root = path.join(__dirname, '..'), port = Number(process.env.AFTERGLOW_PUBLISH_PORT || 3118);
const run = text => { const box = { window: {} }; vm.runInNewContext(text, box, { timeout: 500 }); return JSON.parse(JSON.stringify(box.window.MUSIC)); };
const peaks = '0z'.repeat(60);
const song = (id, more = {}) => ({ id, title: id, artist: 'Someone', album: null, year: 2026, duration: 8, audio: `assets/os/music/${id}.mp3`, art: `assets/os/music/${id}.webp`, video: null, canvas: null, instrumental: true, lines: null, tint: '#F6A08A', colors: ['#F6A08A', '#A2465E', '#3A2C5C'], focus: '50%', effect: null, peaks, ...more });
const base = () => ({ version: 1, tracks: [song('one'), song('two')], playlists: [{ id: 'mix', name: 'Joelito’s Mix', note: '', cover: 'glow', tracks: ['one', 'two'] }, { id: 'empty', name: 'Empty', note: '', cover: 'loop', tracks: [] }], featured: 'mix', projects: { afterglow: 'mix' } });
const NASTY = ['</script><script>alert(1)</script>', "it's \\ 'quoted' \"twice\"", '`${process.exit()}`', 'line\u2028and\u2029paragraph', 'tab\tnew\nline\r\0nul', '<!-- x -->', '*/ // */', '\ud83c\udf19 moon', 'lone \ud800 half', "\\'); window.bad = 1; ('"];

// ---------- The manifest ----------
test('a collection survives writing, reading and running', () => {
  const m = base(); m.tracks[0].lines = [{ time: 1, text: 'one' }, { time: 2.5, text: 'two words', end: 4, words: [{ time: 2.5, text: 'two ' }, { time: 3, text: 'words' }] }]; m.projects['low-tide'] = 'one';
  const text = P.write(m); assert.deepEqual(P.parse(text), m); assert.deepEqual(run(text), m); assert.equal(P.write(P.parse(text)), text);
  assert.ok(text.startsWith('// The public music collection of Joelito OS.')); assert.match(text, /'low-tide': 'one'/);
});
const real = path.join(process.env.PORTFOLIO || path.join(root, '..', 'portfolio'), 'assets', 'data', 'music.js');
test('the real portfolio collection comes back letter for letter', { skip: !fs.existsSync(real) && 'the portfolio is not next to Afterglow' }, () => {
  const text = fs.readFileSync(real, 'utf8').replace(/\r\n/g, '\n'), m = P.check(P.parse(text)); assert.deepEqual(m, run(text)); assert.equal(P.write(m), text);
});
test('hostile text stays text', () => {
  for (const title of NASTY) {
    const m = base(); Object.assign(m.tracks[0], { title, artist: title, album: title, lines: [{ time: 0, text: title }] }); m.playlists[0].name = title; m.playlists[0].note = title;
    const text = P.write(m); assert.deepEqual(P.parse(text), m, title); assert.deepEqual(run(text), m, title);
    assert.ok(!/<\/script|<!--|[\u2028\u2029]/i.test(text)); assert.ok(!/[\0-\x08\x0b-\x1f]/.test(text));
  }
});
test('the reader takes data and nothing else', () => {
  const ok = s => P.parse(`window.MUSIC = ${s};`);
  assert.deepEqual(ok(`{ a: [1, -2.5, .5, 1e3,], "b c": 'x\\u0041\\x42', /* note */ c: { d: null, }, } // end`), { a: [1, -2.5, .5, 1000], 'b c': 'xAB', c: { d: null } });
  for (const s of ['alert(1)', '{ a: alert }', '{ a: 1 + 1 }', '{ a: `x` }', '{ ...b }', '{ [a]: 1 }', '{ a() {} }', '{ get a() { return 1 } }', '{ __proto__: { x: 1 } }', '{ "constructor": 1 }', '{ a: 1, a: 2 }', '{ a: 0x10 }', '{ a: 1n }', '{ a: undefined }', "{ a: 'x\ny' }", '{ a: 1 } ; alert(1)', '[[[[[[[[[[1]]]]]]]]]]', '{ a: 1', "{ a: 'x", '{ a 1 }', '/* open']) assert.throws(() => ok(s), /could not be read/, s);
  for (const s of ['', 'MUSIC = {}', 'alert(1); window.MUSIC = {}', 'window.MUSIC == {}', 'var x']) assert.throws(() => P.parse(s), /could not be read/, s);
});
test('a wrong or private collection is refused', () => {
  const wrong = change => { const m = base(); change(m); assert.throws(() => P.write(m), undefined, change.toString()); };
  for (const audio of ['../../x.mp3', 'assets/os/music/../x.mp3', 'assets/os/music/x.exe', 'https://x.test/x.mp3', 'assets/os/music/a/b.mp3', 'assets/os/music/X.mp3', 'assets/os/music/.x.mp3', 'assets/os/music/x.js', 'assets\\os\\music\\x.mp3', 'C:/x.mp3', null]) wrong(m => { m.tracks[0].audio = audio; });
  for (const key of ['files', 'hash', 'path', 'lyrics', 'rights', 'show', 'published', 'store', 'profile']) wrong(m => { m.tracks[0][key] = 'secret'; });
  wrong(m => { m.tracks[1].id = 'one'; }); wrong(m => { m.tracks[0].id = '../x'; }); wrong(m => { m.tracks[1].audio = m.tracks[0].audio; }); wrong(m => { m.playlists[0].tracks.push('ghost'); }); wrong(m => { m.featured = 'ghost'; }); wrong(m => { m.projects.x = 'ghost'; });
  wrong(m => { m.tracks[0].effect = 'neon'; }); wrong(m => { m.tracks[0].tint = 'red;'; }); wrong(m => { m.tracks[0].lines = [{ time: 1, text: 'x', file: 'C:/x' }]; }); wrong(m => { m.version = 2; }); wrong(m => { m.tracks[0].duration = NaN; });
});
test('ids and file names are short and safe', () => {
  assert.equal(P.safeId("we can't be friends (wait for your love)"), 'we-cant-be-friends-wait-for-your-love'); assert.equal(P.safeId('Café Déjà'), 'cafe-deja'); assert.equal(P.safeId('夜'), 'song'); assert.equal(P.safeId('CON'), 'con-song');
  assert.equal(P.safeId('One', new Set(['one', 'one-2'])), 'one-3'); for (const t of [...NASTY, '../../etc', 'x'.repeat(500)]) assert.match(P.safeId(t) + '.mp3', P.FILE);
});

// ---------- Putting it together ----------
const own = (id, more = {}) => ({ id, store: 'server', title: 'New Song', artist: 'Joelito', album: 'Mine', year: 2026, duration: 8.123, audio: 'k1', video: null, canvas: null, art: 'k2', lines: null, lyrics: 'private words', instrumental: true, show: true, rights: true, tint: null, colors: ['#aabbcc', '#112233', '#445566'], effect: 'silk', videoOffset: 0, published: null, files: { audio: { name: 'C:/Users/me/Private Name.mp3', size: 9, hash: 'secrethash' }, art: { name: 'cover.png', size: 5, hash: 'arthash' } }, ...more });
const tools = { get: async (t, k) => new Blob([k + t.id]), peaks: async () => peaks, cover: async () => new Blob(['c'], { type: 'image/webp' }) };
const build = (b, tracks, change = () => {}, taken = []) => { const plan = P.planOf(b); change(plan); return P.build({ base: b, tracks, plan, taken, ...tools }); };
test('only marked and confirmed songs are taken, without private facts', async () => {
  const b = base(), made = await build(b, [own('a'), own('b', { show: false, title: 'Secret' }), { ...own('c'), store: 'demo', title: 'Demo' }], p => p.playlists[1].tracks.push('lib:a', 'lib:b'));
  assert.deepEqual(made.manifest.tracks.map(t => t.id), ['one', 'two', 'new-song']); assert.deepEqual(made.manifest.playlists[1].tracks, ['new-song']); assert.deepEqual(made.files.map(f => f.name), ['new-song.mp3', 'new-song.webp']);
  const text = P.write(made.manifest); assert.ok(!/Private Name|secrethash|arthash|private words|Users|lib:|Secret|Demo/.test(text)); assert.match(text, /tint: '#AABBCC'.*effect: 'silk'/); assert.equal(made.blocked, false); assert.deepEqual(b, base());
  const no = await build(base(), [own('a', { rights: false })]); assert.equal(no.blocked, true); assert.equal(no.files.length, 0); assert.match(no.report.at(-1).blocks[0], /not confirmed/); assert.ok(!no.manifest.tracks.some(t => t.title === 'New Song'));
});
test('warnings name what the owner should know', () => {
  const MB = 1048576, w = more => P.look(own('a', more)), f = (name, size) => ({ files: { audio: { name, size } } });
  assert.match(w(f('a.mp3', 60 * MB)).warnings.join(), /over 50 MB/); assert.match(w(f('a.mp3', 101 * MB)).blocks.join(), /100 MB/); assert.match(w(f('a.flac', 9)).warnings.join(), /FLAC/); assert.match(w({ art: null }).warnings.join(), /no cover/);
  assert.match(w({ instrumental: false }).warnings.join(), /lyrics/); assert.deepEqual(w({}), { blocks: [], warnings: [] }); assert.match(w({ audio: null }).blocks.join(), /no song file/);
});
test('publishing again sends only what changed, and taking out removes', async () => {
  const first = await build(base(), [own('a')]), mark = first.marks.get('a'), track = own('a', { published: mark, title: 'New Song, renamed' });
  const again = await build(first.manifest, [track]); assert.equal(again.files.length, 0); assert.equal(again.manifest.tracks[2].id, 'new-song'); assert.equal(again.manifest.tracks[2].title, 'New Song, renamed');
  const still = await build(first.manifest, [own('a', { published: mark })]); assert.equal(still.changed, false);
  const swapped = await build(first.manifest, [own('a', { published: mark, files: { ...track.files, audio: { name: 'x.m4a', size: 3, hash: 'other' } } })]); assert.deepEqual(swapped.files.map(f => f.name), ['new-song.m4a']); assert.deepEqual(swapped.drop, ['new-song.mp3']);
  const out = await build(first.manifest, [own('a', { published: mark, show: false })], p => p.removed.push('one')); assert.deepEqual(out.manifest.tracks.map(t => t.id), ['two']); assert.deepEqual(out.manifest.playlists[0].tracks, ['two']); assert.deepEqual(out.drop.sort(), ['new-song.mp3', 'new-song.webp', 'one.mp3', 'one.webp']);
  const taken = await build(base(), [own('a')], undefined, ['new-song.mp3']); assert.equal(taken.files[0].name, 'new-song-2.mp3');
});
test('loudness is 120 steps, normalised', () => {
  const quiet = new Float32Array(12000).map((_, i) => (i < 6000 ? .01 : .02) * (i % 2 ? 1 : -1)), p = P.steps(quiet); assert.match(p, /^i{60}z{60}$/); assert.equal(P.steps(new Float32Array(500)), '0'.repeat(120));
});
test('the zip opens and holds the right bytes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-zip-'));
  try {
    const big = Buffer.alloc(200000, 7), entries = [{ name: P.MANIFEST, data: new TextEncoder().encode(P.write(base())) }, { name: P.MUSIC + 'one.mp3', data: big }, { name: P.MUSIC + 'none.webp', data: new Uint8Array(0) }];
    const file = path.join(dir, 'a.zip'); fs.writeFileSync(file, Buffer.concat(P.zip(entries)));
    const tar = spawnSync(process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'unzip', process.platform === 'win32' ? ['-xf', file, '-C', dir] : ['-q', file, '-d', dir]); assert.equal(tar.status, 0, String(tar.stderr));
    for (const e of entries) assert.ok(fs.readFileSync(path.join(dir, e.name)).equals(Buffer.from(e.data)), e.name);
    for (const name of ['../x', '/x', 'a\\b', 'C:x', 'a//b']) assert.throws(() => P.zip([{ name, data: big }]));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// ---------- The local server ----------
const work = fs.realpathSync.native(fs.mkdtempSync(path.join(process.env.AFTERGLOW_TEST_DIR || os.tmpdir(), 'afterglow-pub-'))), media = path.join(work, 'media'), site = path.join(work, 'portfolio'), music = path.join(site, 'assets/os/music'), manifest = path.join(site, 'assets/data/music.js');
const call = (method, target, body, headers = {}) => new Promise((resolve, reject) => {
  const bytes = body === undefined ? null : Buffer.isBuffer(body) ? body : JSON.stringify(body);
  const req = http.request({ host: '127.0.0.1', port, method, path: '/api/' + target, headers: { ...(session && { Cookie: session }), ...(method !== 'GET' && { 'X-Afterglow': '1' }), ...(bytes && !Buffer.isBuffer(body) && { 'Content-Type': 'application/json' }), ...(bytes && { 'Content-Length': Buffer.byteLength(bytes) }), ...headers } }, res => { const all = []; res.on('data', c => all.push(c)); res.on('end', () => { const raw = Buffer.concat(all); let data = null; try { data = JSON.parse(raw); } catch { /* not JSON */ } resolve({ status: res.statusCode, data, raw, cookie: res.headers['set-cookie']?.[0].split(';')[0] }); }); });
  req.on('error', reject); req.end(bytes);
});
const reset = () => { fs.rmSync(site, { recursive: true, force: true }); fs.mkdirSync(path.join(site, 'assets/data'), { recursive: true }); fs.mkdirSync(music, { recursive: true }); fs.writeFileSync(path.join(site, 'assets/os/music.js'), '// player'); fs.writeFileSync(manifest, P.write(base())); for (const n of ['one', 'two']) { fs.writeFileSync(path.join(music, n + '.mp3'), n); fs.writeFileSync(path.join(music, n + '.webp'), n); } fs.writeFileSync(path.join(music, 'notes.mp3'), 'not listed'); fs.writeFileSync(path.join(site, 'secret.txt'), 'x'); };
const tree = dir => Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => { const f = path.join(e.parentPath, e.name); return [path.relative(dir, f).replaceAll('\\', '/'), fs.readFileSync(f, 'latin1')]; }));
const upload = async (name, bytes) => (await call('POST', 'uploads?name=' + name, Buffer.from(bytes))).data.upload;
let child, session = '';
test.before(async () => { reset(); child = spawn(process.execPath, [path.join(root, 'server.cjs')], { env: { ...process.env, AFTERGLOW_PORT: String(port), AFTERGLOW_MEDIA: media, AFTERGLOW_ADMIN_PASSWORD: 'only for this test' }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise((ok, no) => { child.stdout.on('data', d => /ready/.test(d) && ok()); child.once('exit', no); }); session = (await call('POST', 'session', { password: 'only for this test' })).cookie; });
test.after(async () => { await new Promise(done => { child.once('exit', done); child.kill(); }); fs.rmSync(work, { recursive: true, force: true }); });

test('only the portfolio is accepted as the folder', async () => {
  assert.deepEqual((await call('GET', 'publish')).data, { folder: null }); assert.equal((await call('POST', 'publish', { base: '', manifest: base(), files: [] })).status, 400);
  const half = path.join(work, 'half'); fs.mkdirSync(path.join(half, 'assets/data'), { recursive: true }); fs.writeFileSync(path.join(half, 'assets/data/music.js'), P.write(base()));
  const evil = path.join(work, 'evil'); fs.cpSync(site, evil, { recursive: true }); fs.writeFileSync(path.join(evil, 'assets/data/music.js'), 'window.MUSIC = alert(1);');
  for (const p of ['', 'portfolio', '../portfolio', half, work, media, path.join(site, 'assets'), '\\\\server\\share', path.join(work, 'nowhere'), null, 5, site + '\0']) { const r = await call('PUT', 'publish/folder', { path: p }); assert.equal(r.status, 400, String(p)); }
  assert.equal((await call('PUT', 'publish/folder', { path: evil })).status, 422);
  const ok = await call('PUT', 'publish/folder', { path: site }); assert.equal(ok.status, 200); assert.deepEqual(ok.data.manifest, base()); assert.equal((await call('GET', 'publish')).data.folder, site);
});
test('a folder that leads somewhere else is refused', async t => {
  const other = path.join(work, 'linked'), away = path.join(work, 'away'); fs.mkdirSync(away); fs.cpSync(site, other, { recursive: true }); fs.rmSync(path.join(other, 'assets/os/music'), { recursive: true });
  try { fs.symlinkSync(away, path.join(other, 'assets/os/music'), 'junction'); } catch { return t.skip('links are not allowed here'); }
  assert.equal((await call('PUT', 'publish/folder', { path: other })).status, 400);
});
test('other websites cannot reach it', async () => {
  const before = tree(site);
  for (const headers of [{ Origin: 'https://evil.test' }, { 'Sec-Fetch-Site': 'cross-site' }, { 'X-Afterglow': '' }]) { assert.equal((await call('POST', 'publish', { base: '', manifest: base() }, headers)).status, 403); assert.equal((await call('PUT', 'publish/folder', { path: site }, headers)).status, 403); }
  assert.equal((await call('GET', 'publish', undefined, { Origin: 'https://evil.test' })).status, 403); assert.deepEqual(tree(site), before);
});
test('covers of the collection can be seen, other files cannot', async () => {
  assert.equal((await call('GET', 'publish/cover/one.webp')).raw.toString(), 'one'); fs.writeFileSync(path.join(music, 'other.webp'), 'x');
  for (const f of ['other.webp', 'one.mp3', '..%2f..%2f..%2fsecret.txt', '../music.js']) assert.notEqual((await call('GET', 'publish/cover/' + f)).status, 200, f);
});
test('publishing writes the songs and the list, keeps a copy and touches nothing else', async () => {
  reset(); const before = tree(site), text = before['assets/data/music.js'], old = fs.readFileSync(manifest, 'utf8'), next = base();
  next.tracks.splice(0, 1); next.tracks.push(song('new-song', { title: '</script>' })); next.tracks[0].audio = 'assets/os/music/two.mp3'; next.playlists[0].tracks = ['two', 'new-song'];
  const files = [{ name: 'new-song.mp3', upload: await upload('a.mp3', 'fresh') }, { name: 'new-song.webp', upload: await upload('a.webp', 'art') }, { name: 'two.mp3', upload: await upload('b.mp3', 'two again') }];
  const r = await call('POST', 'publish', { base: old, manifest: next, files }); assert.equal(r.status, 200, r.data?.error);
  const after = tree(site); assert.deepEqual(run(fs.readFileSync(manifest, 'utf8')), next); assert.equal(after['assets/os/music/new-song.mp3'], 'fresh'); assert.equal(after['assets/os/music/two.mp3'], 'two again');
  assert.deepEqual(Object.keys(after).sort(), [...Object.keys(before).filter(f => !/one\./.test(f)), 'assets/os/music/new-song.mp3', 'assets/os/music/new-song.webp'].sort()); assert.equal(after['assets/os/music/notes.mp3'], 'not listed'); assert.equal(after['secret.txt'], 'x');
  assert.ok(r.data.backup.startsWith(media)); const kept = tree(r.data.backup); assert.equal(kept['music.js'], text); assert.deepEqual(Object.keys(kept).sort(), ['music.js', 'one.mp3', 'one.webp', 'two.mp3']); assert.equal(kept['two.mp3'], 'two');
  await call('POST', 'scan', {}); assert.equal((await call('GET', 'library')).data.tracks.length, 0, 'backups do not turn up as songs');
});
test('nothing changes when something is wrong', async () => {
  reset(); const before = tree(site), old = fs.readFileSync(manifest, 'utf8'), next = () => { const m = base(); m.tracks.push(song('three')); return m; }, up = async () => [{ name: 'three.mp3', upload: await upload('a.mp3', 'x') }, { name: 'three.webp', upload: await upload('a.webp', 'x') }];
  const refuse = async (status, body) => { const r = await call('POST', 'publish', { base: old, manifest: next(), files: await up(), ...body }); assert.equal(r.status, status, r.data?.error); assert.deepEqual(tree(site), before); };
  await refuse(409, { base: old + ' ' }); await refuse(400, { files: [] }); await refuse(400, { manifest: { ...next(), featured: 'ghost' } }); await refuse(400, { manifest: null });
  for (const name of ['../three.mp3', 'three.js', 'x/three.mp3', 'THREE.mp3', '.three.mp3', 'other.mp3', 'three.mp3 ', null]) await refuse(400, { files: [...(await up()), { name, upload: await upload('a.mp3', 'x') }] });
  await refuse(400, { files: [{ name: 'three.mp3', upload: 'gone' }, (await up())[1]] }); await refuse(400, { files: [{ name: 'three.mp3', upload: await upload('a.webp', 'x') }, (await up())[1]] });
  const m = next(); m.tracks[2].audio = 'assets/os/music/notes.mp3'; await refuse(409, { manifest: m, files: [{ name: 'notes.mp3', upload: await upload('a.mp3', 'x') }, (await up())[1]] });
});
test('the server asks for the confirmation too, and a new file clears it', async () => {
  reset(); const old = fs.readFileSync(manifest, 'utf8'), wav = make.wav({ seed: 90 });
  const t = (await call('POST', 'tracks', { title: 'Mine', artist: 'Me', show: true, tint: 'red', effect: 'neon', instrumental: true, parts: { audio: { upload: await upload('mine.wav', wav) } } })).data;
  assert.deepEqual([t.show, t.rights, t.tint, t.effect, t.instrumental], [true, false, null, null, true]);
  const next = base(); next.tracks.push(song('mine', { audio: 'assets/os/music/mine.wav', art: null })); const send = () => call('POST', 'publish', { base: old, manifest: next, files: [{ name: 'mine.wav', track: t.id, kind: 'audio' }] });
  assert.equal((await send()).status, 403);
  assert.equal((await call('POST', 'tracks', { id: t.id, rights: true, tint: '#abcdef', effect: 'silk' })).data.rights, true);
  assert.equal((await call('POST', 'tracks', { id: t.id, parts: { video: { upload: await upload('v.mp4', make.mp4({ video: true, seconds: 5, tags: {} })) } } })).data.rights, false, 'a new video');
  await call('POST', 'tracks', { id: t.id, rights: true }); assert.equal((await call('POST', 'tracks', { id: t.id, title: 'Mine too' })).data.rights, true, 'a new title');
  assert.equal((await send()).status, 200); assert.ok(fs.readFileSync(path.join(music, 'mine.wav')).equals(wav));
});
