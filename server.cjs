// The local Afterglow server: the app, your media folder, and folders you choose to watch. Only this computer can reach it.
// Anyone at this computer can listen. Everything that changes the library or shows private facts needs a sign-in at /manage.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), { pipeline } = require('node:stream/promises'), { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } = require('node:crypto'), { spawn } = require('node:child_process');
const catalog = require('./js/catalog.js'), match = require('./js/match.js'), tags = require('./js/tags.js'), publish = require('./js/publish.js'), discover = require('./afterglow-proxy.cjs');
const fsp = fs.promises;

const port = Number(process.env.AFTERGLOW_PORT || 3000), url = 'http://127.0.0.1:' + port;
// Windows short names (JOELIT~1) and links are written out, so paths can be compared.
const full = p => { try { return fs.realpathSync.native(p); } catch { const up = path.dirname(p); return up === p ? p : path.join(full(up), path.basename(p)); } };
const media = full(path.resolve(process.env.AFTERGLOW_MEDIA || path.join(__dirname, 'media'))), maxUpload = Number(process.env.AFTERGLOW_MAX_MB || 4096) * 1048576;
const trash = path.join(media, '.trash'), incoming = path.join(media, '.uploads'), libraryFile = path.join(media, 'library.json');
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', webmanifest: 'application/manifest+json', ttf: 'font/ttf', woff2: 'font/woff2',
  webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', mp3: 'audio/mpeg', wav: 'audio/wav', flac: 'audio/flac', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', opus: 'audio/ogg', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' };
const PARTS = ['audio', 'video', 'canvas', 'art', 'profile'], FAMILY = { audio: ['audio', 'video'], video: ['video'], canvas: ['video'], art: ['image'], profile: ['image'] };

class Problem extends Error { constructor(status, message) { super(message); this.status = status; } }

// ---------- Library file ----------
// { tracks: [{ …facts, parts: { audio: { path, own, name, size, mtime, hash } } }], folders: [{ path, all }], ignored: [path], seen: { path: [size, mtime, hash] } }
let library = { version: 1, tracks: [], folders: [], ignored: [], seen: {} };
let version = Date.now(); // goes up with every change, so an open page knows when to ask again
function load() {
  for (const dir of [media, trash, incoming]) fs.mkdirSync(dir, { recursive: true });
  for (const name of fs.readdirSync(incoming)) fs.rmSync(path.join(incoming, name), { force: true, recursive: true });
  let text; try { text = fs.readFileSync(libraryFile, 'utf8'); } catch (error) { if (error.code === 'ENOENT') return; throw error; }
  try {
    const found = JSON.parse(text); if (!Array.isArray(found.tracks)) throw new Error('No tracks');
    library = { ...library, ...found, tracks: found.tracks.filter(t => t && typeof t.id === 'string' && t.parts && typeof t.parts === 'object') };
  } catch {
    const aside = path.join(media, `library.broken-${Date.now()}.json`); fs.renameSync(libraryFile, aside);
    console.error('The library file could not be read. It was kept as ' + aside + '. Scan again to rebuild it.');
  }
}
async function store() {
  const temp = libraryFile + '.new', file = await fsp.open(temp, 'w');
  try { await file.writeFile(JSON.stringify(library, null, 1)); await file.sync(); } finally { await file.close(); }
  await retry(() => fsp.rename(temp, libraryFile)); version++;
}
// Windows can hold a file for a moment, for example during a virus check.
async function retry(work) { for (let i = 0; ; i++) try { return await work(); } catch (error) { if (i > 5 || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error; await new Promise(next => setTimeout(next, 40 << i)); } }
let last = Promise.resolve();
const alone = work => { const run = last.then(work); last = run.catch(() => {}); return run; };

// ---------- Paths ----------
const fold = p => process.platform === 'win32' ? p.toLowerCase() : p;
const inside = (dir, file) => { const rel = path.relative(fold(dir), fold(file)); return rel === '' || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel)); };
const real = p => { try { return fs.realpathSync.native(p); } catch { return null; } };
// A name that is safe as one folder or file on Windows, macOS and Linux.
function safeName(text, fallback) {
  let s = String(text ?? '').normalize('NFC').replace(/[<>:"/\\|?*]/g, '-').replace(/[\p{C}]/gu, '').replace(/\s+/g, ' ');
  s = [...s].slice(0, 80).join('').replace(/^[\s.]+|[\s.]+$/g, '') || fallback;
  return /^(con|prn|aux|nul|conin\$|conout\$|com[\d¹²³]|lpt[\d¹²³])(\.|\s|$)/i.test(s) ? '_' + s : s;
}
// A stored file may be served only while it is still inside media/ or a folder that is watched now.
function reach(part) {
  if (!part?.path) return null;
  const file = real(part.own ? path.join(media, part.path) : part.path); if (!file) return null;
  const roots = part.own ? [media] : library.folders.map(f => f.path);
  if (!roots.some(root => { const r = real(root); return r && inside(r, file); })) return null;
  const stat = fs.statSync(file, { throwIfNoEntry: false });
  return stat?.isFile() ? { file, stat } : null;
}
const etag = stat => `"${stat.size.toString(36)}-${Math.floor(stat.mtimeMs).toString(36)}"`;

function show(track) {
  const { parts, ...facts } = track, out = { ...facts, store: 'server', files: {} };
  for (const k of PARTS) { const found = reach(parts[k]); out[k] = found ? etag(found.stat).slice(1, -1) : null; if (found) { const { name, size, hash, embedded, own } = parts[k]; out.files[k] = { name, size, hash, own: !!own, ...(embedded && { embedded }) }; } }
  return out;
}
const showAll = () => library.tracks.map(show).filter((t, i) => t.audio || t.video || !(library.tracks[i].parts.audio || library.tracks[i].parts.video));
// What a listener needs to play a song. A list of what is let through, so a new private field stays private.
const OPEN = ['id', 'store', 'title', 'artist', 'album', 'year', 'trackNo', 'duration', 'added', 'lines', 'lyrics', 'colors', 'sound', 'videoOffset', 'aligned', 'scene', 'tint', 'instrumental', ...PARTS];
const forListener = () => showAll().filter(t => !t.hidden).map(t => Object.fromEntries(OPEN.filter(k => t[k] !== undefined).map(k => [k, t[k]])));

async function freePath(folder, name, ext) {
  const dir = path.join(media, ...folder);
  if (!inside(media, dir)) throw new Problem(400, 'That name cannot be used.');
  await fsp.mkdir(dir, { recursive: true });
  if (!inside(real(media), real(dir))) throw new Problem(400, 'That folder leads out of the media folder.');
  for (let i = 1; ; i++) { const file = path.join(dir, name + (i > 1 ? ` (${i})` : '') + ext); if (!fs.existsSync(file)) return file; }
}
function placeFor(track, kind, ext) {
  const artist = safeName(track.artist, 'Unknown artist');
  if (kind === 'profile') return freePath([artist], 'artist', '.' + ext);
  return freePath([artist, safeName(track.album, 'Singles')], safeName(track.title, 'Untitled'), { audio: '', video: '.video', canvas: '.canvas', art: '.cover' }[kind] + '.' + ext);
}
// Files Afterglow keeps go to the trash. Files in watched folders stay exactly where they are.
async function letGo(part) {
  if (!part) return;
  if (library.tracks.some(t => PARTS.some(k => t.parts[k] && t.parts[k].path === part.path && !!t.parts[k].own === !!part.own))) return;
  if (!part.own) { if (!library.ignored.includes(part.path)) library.ignored.push(part.path); return; }
  const found = reach(part); if (!found) return;
  await retry(() => fsp.rename(found.file, path.join(trash, `${Date.now()}-${randomUUID().slice(0, 4)}-${path.basename(found.file)}`)));
}

// ---------- Changing tracks ----------
const uploads = new Map();
const line = max => v => v === null ? null : String(v).replace(/[\p{Cc}]/gu, ' ').trim().slice(0, max);
const amount = (low, high) => v => v === null ? null : Number.isFinite(+v) ? Math.min(high, Math.max(low, +v)) : undefined;
const CHECKS = {
  title: line(300), artist: line(300), album: line(300), year: amount(0, 9999), trackNo: amount(0, 9999), duration: amount(0, 1e6), hidden: Boolean, aligned: Boolean,
  sound: v => v === 'video' ? 'video' : 'audio', videoOffset: v => amount(-3600, 3600)(v) ?? 0, scene: amount(0, 99), lyrics: v => v === null ? null : String(v).slice(0, 20000),
  show: v => v === true, rights: v => v === true, instrumental: v => v === true, tint: v => /^#[0-9a-f]{6}$/i.test(v) ? v : null, effect: v => publish.EFFECTS.includes(v) ? v : null,
  published: v => v && /^[a-z0-9-]{1,64}$/.test(v.id) ? { id: v.id, ...Object.fromEntries(['audio', 'video', 'canvas', 'art'].filter(k => typeof v[k] === 'string').map(k => [k, v[k].slice(0, 200)])) } : null,
  colors: v => Array.isArray(v) && v.length === 3 && v.every(c => /^#[0-9a-f]{6}$/i.test(c)) ? v : null,
  lines: v => Array.isArray(v) ? v.slice(0, 5000).filter(l => l && Number.isFinite(l.time)).map(l => ({ time: l.time, text: String(l.text ?? '').slice(0, 500), ...(Number.isFinite(l.end) && { end: l.end }),
    ...(Array.isArray(l.words) && l.words.length && { words: l.words.slice(0, 200).filter(w => w && Number.isFinite(w.time)).map(w => ({ time: w.time, text: String(w.text ?? '').slice(0, 200) })) }) })) : null
};
function facts(body) { const out = {}; for (const k in CHECKS) if (body[k] !== undefined) { const v = CHECKS[k](body[k]); if (v !== undefined) out[k] = v; } return out; }

async function saveTrack(body) {
  if (!body || typeof body !== 'object') throw new Problem(400, 'Nothing to save.');
  const old = body.id == null ? null : library.tracks.find(t => t.id === body.id);
  if (body.id != null && !old) throw new Problem(404, 'This track is no longer in the library.');
  const parts = body.parts && typeof body.parts === 'object' ? body.parts : {}, plans = [];
  for (const kind of PARTS) {
    const want = Object.hasOwn(parts, kind) ? parts[kind] : undefined;
    if (want === undefined) continue;
    if (want === null) { plans.push([kind, null]); continue; }
    if (want.from) { const other = library.tracks.find(t => t.id === want.from)?.parts[kind]; if (other) plans.push([kind, { same: other }]); continue; }
    const file = uploads.get(want.upload);
    if (!file) throw new Problem(400, 'The uploaded file is missing. Add it again.');
    if (!FAMILY[kind].includes(match.familyOf(file.name))) throw new Problem(415, `${file.name} cannot be used here.`);
    const twin = ['audio', 'video', 'canvas'].includes(kind) && library.tracks.find(t => t !== old && ['audio', 'video', 'canvas'].some(k => t.parts[k]?.hash === file.hash && reach(t.parts[k])));
    if (twin) { await drop(want.upload); throw new Problem(409, `This file is already in your library, as “${twin.title}”.`); }
    plans.push([kind, { file, id: want.upload, embedded: !!want.embedded }]);
  }
  const track = { title: 'Untitled', artist: 'Unknown artist', album: null, year: null, trackNo: null, duration: null, hidden: false, lines: null, colors: null, sound: 'audio', videoOffset: 0, ...old, ...facts(body), id: old?.id || randomUUID(), added: old?.added || Date.now(), parts: { ...old?.parts } };
  track.title ||= 'Untitled'; track.artist ||= 'Unknown artist';
  if (body.rights !== true && plans.some(([k]) => k !== 'profile')) track.rights = false; // new files need a new confirmation
  const moved = [], released = [];
  try {
    for (const [kind, plan] of plans) {
      if (track.parts[kind]) released.push(track.parts[kind]);
      if (!plan) { delete track.parts[kind]; continue; }
      if (plan.same) { track.parts[kind] = { ...plan.same }; continue; }
      const { file } = plan, target = await placeFor(track, kind, match.extOf(file.name));
      await retry(() => fsp.rename(file.path, target)); moved.push([target, file.path]);
      track.parts[kind] = { path: path.relative(media, target), own: true, name: file.name, size: file.size, mtime: fs.statSync(target).mtimeMs, hash: file.hash, ...(plan.embedded && { embedded: true }) };
    }
    const at = library.tracks.indexOf(old), before = library.tracks;
    library.tracks = at < 0 ? [...before, track] : before.map(t => t === old ? track : t);
    try { await store(); } catch (error) { library.tracks = before; throw error; }
  } catch (error) { for (const [to, from] of moved) await fsp.rename(to, from).catch(() => {}); throw error; }
  for (const [, plan] of plans) if (plan?.id) uploads.delete(plan.id);
  const ignored = library.ignored.length;
  for (const part of released) await letGo(part).catch(error => console.error(error.message));
  if (library.ignored.length !== ignored) await store();
  return show(track);
}
async function removeTrack(id) {
  const track = library.tracks.find(t => t.id === id);
  if (!track) throw new Problem(404, 'This track is no longer in the library.');
  library.tracks = library.tracks.filter(t => t !== track);
  const kept = Object.values(track.parts);
  for (const part of kept) if (!part.own) await letGo(part);
  await store();
  for (const part of kept) if (part.own) await letGo(part).catch(error => console.error(error.message));
}

// ---------- Uploads ----------
async function drop(id) { const file = uploads.get(id); uploads.delete(id); if (file) await fsp.rm(file.path, { force: true }).catch(() => {}); }
async function takeUpload(req, name) {
  name = path.win32.basename(String(name || '')).replace(/[\p{C}]/gu, '').slice(-200);
  if (!match.familyOf(name) || match.familyOf(name) === 'lines') throw new Problem(415, 'Afterglow cannot play this kind of file.');
  const big = () => new Problem(413, `Files can be up to ${Math.round(maxUpload / 1048576)} MB.`);
  if (Number(req.headers['content-length']) > maxUpload) throw big();
  for (const [id, file] of uploads) if (Date.now() - file.at > 6 * 3600e3) await drop(id);
  const id = randomUUID(), target = path.join(incoming, id); let size = 0;
  try {
    await pipeline(req, async function* (source) { for await (const chunk of source) { size += chunk.length; if (size > maxUpload) throw big(); yield chunk; } }, fs.createWriteStream(target, { flags: 'wx' }));
    if (!size) throw new Problem(400, 'This file is empty.');
    const hash = await withFile(target, tags.hash);
    uploads.set(id, { path: target, name, size, hash, at: Date.now() });
    return { upload: id, size, hash };
  } catch (error) { await fsp.rm(target, { force: true }).catch(() => {}); throw error; }
}
async function withFile(file, work) { const reader = await tags.fromFile(file); try { return await work(reader); } finally { await reader.close(); } }

// ---------- Folders and scanning ----------
const SKIP = /^([.$~]|system volume information$|node_modules$|appdata$|windows$|program files|programdata$|recovery$|thumbs\.db$|desktop\.ini$)/i;
async function setFolders(list) {
  if (!Array.isArray(list) || list.length > 50) throw new Problem(400, 'That is not a list of folders.');
  const folders = [];
  for (const item of list) {
    const given = String(item?.path ?? '').trim();
    if (!given || /\0/.test(given) || !path.isAbsolute(given) || /^[\\/]{2}/.test(given) || (process.platform === 'win32' && !/^[a-z]:[\\/]/i.test(given))) throw new Problem(400, `Write the whole folder address, like ${process.platform === 'win32' ? 'C:\\Users\\you\\Music' : '/home/you/Music'}.`);
    const full = path.resolve(given), before = library.folders.some(f => fold(f.path) === fold(full)), place = real(full) || full;
    if (!before && !fs.statSync(place, { throwIfNoEntry: false })?.isDirectory()) throw new Problem(400, `There is no folder at ${given}.`);
    if (inside(real(media), place)) { if (fold(place) === fold(real(media))) continue; throw new Problem(400, 'Afterglow already reads its own media folder.'); }
    if (!folders.some(f => fold(f.path) === fold(full))) folders.push({ path: full, all: !!item.all });
  }
  // A folder that is added again starts fresh: songs removed from it earlier can come back.
  const fresh = folders.filter(f => !library.folders.some(o => fold(o.path) === fold(f.path)));
  library.ignored = library.ignored.filter(p => !fresh.some(f => inside(real(f.path) || f.path, p)));
  library.folders = folders; await store(); watchFolders(); if (fresh.length) lookSoon();
  return folders;
}

async function walk(root, own, found, report) {
  const top = real(root); if (!top) { report.errors.push({ path: root, message: 'This folder is not there now.' }); return; }
  const ours = real(media), todo = [[top, 0]];
  while (todo.length && found.length < 50000) {
    const [dir, depth] = todo.pop();
    let entries; try { const here = real(dir); if (!here || !inside(top, here)) continue; entries = await fsp.readdir(dir, { withFileTypes: true }); } catch (error) { report.errors.push({ path: dir, message: error.code === 'EPERM' || error.code === 'EACCES' ? 'No permission to read this folder.' : 'This folder could not be read.' }); continue; }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      if (SKIP.test(entry.name) || entry.isSymbolicLink() || (!own && fold(full) === fold(ours))) continue;
      if (entry.isDirectory()) { if (depth < 12) todo.push([full, depth + 1]); } else if (entry.isFile() && match.familyOf(entry.name)) found.push({ full, dir, name: entry.name });
    }
  }
}

let scanning = null;
const scan = () => scanning ||= look().then(found => alone(() => take(found))).finally(() => { scanning = null; });
const inUse = () => new Map(library.tracks.flatMap(t => Object.values(t.parts).map(part => [fold(part.own ? path.join(media, part.path) : part.path), t])));
// First look at everything, which can take a while and changes nothing.
async function look() {
  const report = { scanned: 0, matched: 0, errors: [] }, listed = new Map(), taken = inUse(), ignored = new Set(library.ignored.map(fold)), seen = {}, ready = [];
  for (const folder of [{ path: media, all: true, own: true }, ...library.folders]) {
    const found = []; await walk(folder.path, folder.own, found, report);
    for (const { full, dir, name } of found) {
      const id = fold(full); // watched folders can overlap
      if (listed.has(id)) listed.get(id).all ||= folder.all; else listed.set(id, { id, full, dir, name, own: !!folder.own, all: folder.all });
    }
  }
  report.scanned = listed.size;
  for (const item of listed.values()) {
    if (library.seen[item.full]) seen[item.full] = library.seen[item.full];
    if (taken.has(item.id)) { report.matched++; ready.push(item); continue; }
    if (ignored.has(item.id)) continue;
    try {
      const stat = await fsp.stat(item.full); if (!stat.size) continue;
      item.size = stat.size; item.mtime = stat.mtimeMs;
      await withFile(item.full, async file => {
        const found = await tags.read(file, item.name); item.tags = { ...found, cover: null, hasCover: !!found.cover };
        if (item.own) { // media/<Artist>/<Album>/<Title>
          const at = path.relative(media, item.full).split(path.sep);
          if (at.length > 1) item.artist = at[0]; if (at.length > 2 && at[1] !== 'Singles') item.tags.album ||= at[1];
        }
        item.kind = match.kind(item);
        if (!item.all && (!['audio', 'video', 'canvas'].includes(item.kind) || !match.find(item, catalog.wanted))) return; // no need to read the whole file
        const [size, mtime, hash] = library.seen[item.full] || [];
        item.hash = size === item.size && mtime === item.mtime && hash ? hash : await tags.hash(file); seen[item.full] = [item.size, item.mtime, item.hash];
      });
      ready.push(item);
    } catch { report.errors.push({ path: item.full, message: 'This file could not be read.' }); }
  }

  return { report, ready, seen };
}
// Then decide and save, with the library as it is now. A part whose file is gone counts as empty, so a moved file finds its track again.
async function take({ report, ready, seen }) {
  const views = new Map(library.tracks.map(t => [show(t), t])), viewOf = new Map([...views].map(([v, t]) => [t, v])), taken = inUse();
  const fresh = ready.filter(i => reach({ path: i.own ? path.relative(media, i.full) : i.full, own: i.own })).map(i => ({ ...i, track: viewOf.get(taken.get(i.id)) }));
  const { changes, results } = match.plan(fresh, { tracks: [...views.keys()], wanted: catalog.wanted, all: false, keep: true });
  for (const c of changes) for (const item of Object.values(c.put)) item.hash ||= await withFile(item.full, tags.hash);
  const before = library.tracks, next = new Map(before.map(t => [t, { ...t, parts: { ...t.parts } }])), made = new Map(), covers = [];
  const partOf = item => ({ path: item.own ? path.relative(media, item.full) : item.full, own: item.own, name: item.name, size: item.size, mtime: item.mtime, hash: item.hash });
  for (const c of changes) {
    const { files, store: _, ...facts } = c.track;
    const track = c.isNew ? { ...facts, id: randomUUID(), added: Date.now() + made.size, hidden: false, colors: null, videoOffset: 0, parts: {} } : next.get(views.get(c.track));
    for (const k of PARTS) if (c.isNew) delete track[k];
    Object.assign(track, c.fill); if (c.lines) track.lines = c.lines;
    for (const k in c.put) { track.parts[k] = partOf(c.put[k]); track.rights = false; if (k === 'art') track.colors = null; if (k === 'audio' || k === 'video') { track.aligned = false; track.videoOffset = 0; } }
    made.set(c.track, track); if (c.cover) covers.push([track, c.cover]);
  }
  for (const c of changes) if (c.from.profile) { const friend = made.get(c.from.profile) || next.get(views.get(c.from.profile)); if (friend?.parts.profile) made.get(c.track).parts.profile = { ...friend.parts.profile }; }
  for (const [track, item] of covers) try {
    const { cover } = await withFile(item.full, file => tags.read(file, item.name)); if (!cover) continue;
    const ext = cover.type.split('/')[1].replace('jpeg', 'jpg'), target = await placeFor(track, 'art', ext);
    await fsp.writeFile(target, cover.data, { flag: 'wx' });
    track.parts.art = { path: path.relative(media, target), own: true, embedded: true, name: 'cover.' + ext, size: cover.data.length, mtime: 0, hash: await tags.hash(new Blob([cover.data])) };
  } catch { report.errors.push({ path: item.full, message: 'The cover in this file could not be kept.' }); }

  library.tracks = [...before.map(t => next.get(t)), ...changes.filter(c => c.isNew).map(c => made.get(c.track))]; library.seen = seen;
  await store();
  const count = state => results.filter(r => r.state === state).length;
  return { scanned: report.scanned, matched: report.matched + results.filter(r => r.track).length, added: changes.filter(c => c.isNew).length, updated: changes.filter(c => !c.isNew).length, duplicates: count('duplicate'), errors: report.errors.length, problems: report.errors.slice(0, 50) };
}

// Watched folders are read again by themselves: once at the start, and a few seconds after something in them changed. Only new files are opened.
const eyes = new Map(), QUIET = Number(process.env.AFTERGLOW_QUIET_MS) || 4000; let soon = 0, again = 0;
const lookSoon = (wait = QUIET) => { clearTimeout(soon); soon = setTimeout(() => { if (!library.folders.length) return; if (scanning) { lookSoon(); return; } scan().catch(error => console.error('Looking through the folders failed: ' + error.message)); }, wait); soon.unref(); };
function watchFolders() {
  const wanted = new Map(library.folders.map(f => [fold(f.path), f.path])), away = []; for (const [id, eye] of eyes) if (!wanted.has(id)) { eye.close(); eyes.delete(id); }
  for (const [id, dir] of wanted) if (!eyes.has(id)) try {
    const eye = fs.watch(dir, { recursive: true, persistent: false }, (_, name) => {
      if (name) { const file = path.join(dir, String(name)), base = path.basename(file); if (inside(media, file) || SKIP.test(base) || (path.extname(base) && !match.familyOf(base))) return; } // not music, or our own media folder
      lookSoon();
    });
    eye.on('error', () => { eye.close(); eyes.delete(id); }); eyes.set(id, eye);
  } catch { away.push(dir); } // a drive that is not plugged in, or a system that cannot watch
  clearInterval(again); again = library.folders.length ? setInterval(() => { const before = eyes.size; if (eyes.size < library.folders.length) { watchFolders(); if (eyes.size > before) lookSoon(); } }, 600000) : 0; again && again.unref(); // drives come back
}

// ---------- Optional music services ----------
// Off until the owner puts a key of their own into .env. docs/PROVIDERS.md says what each costs and allows.
const setting = name => String(process.env[name] ?? discover.readEnv()[name] ?? '').trim();
const services = () => ({ apple: /^[\w-]+\.[\w-]+\.[\w-]+$/.test(setting('APPLE_MUSIC_TOKEN')), jamendo: /^[a-z0-9]{6,40}$/i.test(setting('JAMENDO_CLIENT_ID')) });
// The key stays here. The page gets facts and the address of the recording at Jamendo.
async function jamendo(ask) {
  if (!services().jamendo) throw new Problem(404, 'Jamendo is not set up.');
  const artist = String(ask.get('artist') || '').trim().slice(0, 200), title = String(ask.get('title') || '').trim().slice(0, 200), words = String(ask.get('query') || '').trim().slice(0, 200); if (!artist && !words) throw new Problem(400, 'Nothing to look for.');
  const query = new URLSearchParams({ client_id: setting('JAMENDO_CLIENT_ID'), format: 'json', limit: '50', include: 'licenses musicinfo', audioformat: 'mp32', ...(artist ? { artist_name: artist, ...(title && { namesearch: title }) } : { search: words }) });
  let data; try { const res = await fetch('https://api.jamendo.com/v3.0/tracks/?' + query, { signal: AbortSignal.timeout(8000), redirect: 'error' }); data = await res.json(); } catch { throw new Problem(502, 'Jamendo cannot be reached right now.'); }
  if (data?.headers?.status !== 'success') throw new Problem(502, 'Jamendo did not answer.');
  return { results: (data.results || []).map(t => ({ id: String(t.id), title: t.name, artist: t.artist_name, album: t.album_name || null, duration: Number(t.duration) || null, art: t.image || t.album_image || null, audio: t.audio || null, licence: t.license_ccurl || null, page: t.shareurl || null, vocal: t.musicinfo?.vocalinstrumental || null })) };
}

// ---------- Publishing to Joelito OS ----------
// Writes only assets/data/music.js and the files it names in assets/os/music/ of the portfolio folder the owner chose. Never runs git.
const inTree = (root, ...parts) => { const place = real(path.join(root, ...parts)); return place && inside(root, place) ? place : null; };
const isFile = file => !!file && !!fs.statSync(file, { throwIfNoEntry: false })?.isFile();
function portfolioAt(given) {
  given = String(given ?? '').trim();
  if (!given || /\0/.test(given) || !path.isAbsolute(given) || /^[\\/]{2}/.test(given) || (process.platform === 'win32' && !/^[a-z]:[\\/]/i.test(given))) throw new Problem(400, 'Write the whole address of the portfolio folder.');
  const root = real(path.resolve(given));
  if (!root || !fs.statSync(root).isDirectory()) throw new Problem(400, `There is no folder at ${given}.`);
  const manifest = inTree(root, 'assets', 'data', 'music.js'), player = inTree(root, 'assets', 'os', 'music.js');
  if (inside(media, root) || inside(root, media) || !isFile(manifest) || !isFile(player)) throw new Problem(400, 'That is not the portfolio. It needs assets/data/music.js and assets/os/music.js.');
  const dir = path.join(path.dirname(player), 'music'), there = fs.lstatSync(dir, { throwIfNoEntry: false });
  if (there && (!there.isDirectory() || !inTree(root, 'assets', 'os', 'music'))) throw new Problem(400, 'The folder assets/os/music cannot be used.');
  return { root, manifest, dir };
}
function readPortfolio(at) {
  const text = fs.readFileSync(at.manifest, 'utf8');
  let data; try { data = publish.check(publish.parse(text)); } catch (error) { throw new Problem(422, error.message); }
  const files = fs.existsSync(at.dir) ? fs.readdirSync(at.dir, { withFileTypes: true }).filter(e => e.isFile()).map(e => ({ name: e.name, size: fs.statSync(path.join(at.dir, e.name)).size })) : [];
  return { folder: at.root, text, manifest: data, files };
}
function showPortfolio() {
  if (!library.portfolio) return { folder: null };
  try { return readPortfolio(portfolioAt(library.portfolio)); } catch (error) { if (!error.status) throw error; return { folder: library.portfolio, problem: error.message }; }
}
async function choosePortfolio(given) {
  const found = readPortfolio(portfolioAt(given)), before = library.portfolio; library.portfolio = found.folder;
  try { await store(); } catch (error) { library.portfolio = before; throw error; }
  return found;
}
async function flush(file) { const handle = await fsp.open(file, 'r+'); try { await handle.sync(); } finally { await handle.close(); } }
async function publishNow(body) {
  if (!library.portfolio) throw new Problem(400, 'Choose the portfolio folder first.');
  const at = portfolioAt(library.portfolio), now = readPortfolio(at), given = Array.isArray(body?.files) ? body.files : [];
  if (body?.base !== now.text) throw new Problem(409, 'The public collection was changed in the meantime. Open it again before you publish.');
  let text; try { text = publish.write(body.manifest); } catch (error) { throw new Problem(400, error.message); }
  const listed = new Set(publish.filesOf(now.manifest)), wanted = new Set(publish.filesOf(body.manifest)), there = new Map(now.files.map(f => [f.name.toLowerCase(), f.name])), jobs = [];
  for (const f of given) {
    const name = f?.name;
    if (typeof name !== 'string' || !publish.FILE.test(name) || !wanted.has(name) || jobs.some(j => j.name === name)) throw new Problem(400, 'A file has a name that cannot be used.');
    if (there.has(name) && !listed.has(name) || fs.lstatSync(path.join(at.dir, name), { throwIfNoEntry: false })?.isSymbolicLink()) throw new Problem(409, `There is already a file called ${name} that is not part of the collection. It was left as it is.`);
    const owner = f.track && library.tracks.find(t => t.id === f.track), from = f.upload ? uploads.get(f.upload)?.path : reach(owner?.parts[f.kind])?.file;
    if (owner && !owner.rights) throw new Problem(403, `You have not confirmed that you may share “${owner.title}”.`);
    if (!from) throw new Problem(400, `The file for ${name} is missing. Review again.`);
    if (match.familyOf(name) !== match.familyOf(f.upload ? uploads.get(f.upload).name : from)) throw new Problem(400, `${name} is another kind of file.`);
    jobs.push({ name, from, upload: f.upload, target: path.join(at.dir, name), temp: path.join(at.dir, `.${name}.new`), old: path.join(at.dir, `.${name}.old`) });
  }
  for (const name of wanted) if (!jobs.some(j => j.name === name) && !there.has(name.toLowerCase())) throw new Problem(400, `${name} is listed but not in the portfolio.`);

  // Keep what is replaced or taken out, then put everything beside its place, and only then swap.
  const stamp = new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID().slice(0, 4), kept = path.join(media, '.published', stamp), gone = [...listed].filter(n => !wanted.has(n) && there.has(n)), draft = at.manifest + '.new', swapped = [];
  await fsp.mkdir(kept, { recursive: true }); await fsp.writeFile(path.join(kept, 'music.js'), now.text);
  for (const name of [...gone, ...jobs.map(j => j.name).filter(n => there.has(n))]) if (!fs.lstatSync(path.join(at.dir, name)).isSymbolicLink()) await fsp.copyFile(path.join(at.dir, name), path.join(kept, name));
  await fsp.mkdir(at.dir, { recursive: true });
  try {
    for (const j of jobs) { await fsp.copyFile(j.from, j.temp); await flush(j.temp); }
    await fsp.writeFile(draft, text); await flush(draft);
    if (!publish.same(publish.check(publish.parse(await fsp.readFile(draft, 'utf8'))), body.manifest)) throw new Error('The new collection reads differently.');
    if (await fsp.readFile(at.manifest, 'utf8') !== now.text) throw new Problem(409, 'The public collection was changed in the meantime. Open it again before you publish.');
    for (const j of jobs) { const had = fs.existsSync(j.target); if (had) await retry(() => fsp.rename(j.target, j.old)); swapped.push([j, had]); await retry(() => fsp.rename(j.temp, j.target)); }
    await retry(() => fsp.rename(draft, at.manifest));
  } catch (error) {
    for (const [j, had] of swapped.reverse()) { await fsp.rm(j.target, { force: true }).catch(() => {}); if (had) await retry(() => fsp.rename(j.old, j.target)).catch(() => {}); }
    for (const file of [draft, ...jobs.map(j => j.temp)]) await fsp.rm(file, { force: true }).catch(() => {});
    throw error;
  }
  for (const [j, had] of swapped) { if (had) await fsp.rm(j.old, { force: true }).catch(() => {}); if (j.upload) await drop(j.upload); }
  for (const name of gone) await retry(() => fsp.unlink(path.join(at.dir, name))).catch(error => console.error(error.message));
  return { ...readPortfolio(at), written: [publish.MANIFEST, ...jobs.map(j => publish.MUSIC + j.name)], removed: gone.map(n => publish.MUSIC + n), backup: kept };
}

// ---------- Sign-in ----------
// One password, sessions in memory: closing the window signs everyone out.
const HOURS = 12, cookieName = 'afterglow_manage_' + port, sessions = new Map(), wrong = { tries: 0, until: 0 };
const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', chosen = String(process.env.AFTERGLOW_ADMIN_PASSWORD ?? discover.readEnv().AFTERGLOW_ADMIN_PASSWORD ?? '').trim();
const password = chosen || Array.from({ length: 12 }, (_, i) => (i && i % 4 === 0 ? '-' : '') + letters[randomInt(letters.length)]).join('');
const digest = text => createHash('sha256').update(text).digest(), plainCode = text => chosen ? text : text.toUpperCase().replace(/[^A-Z0-9]/g, '');
const secret = digest(plainCode(password));
const tokenOf = req => { for (const part of (req.headers.cookie || '').split(';')) { const at = part.indexOf('='); if (part.slice(0, at).trim() === cookieName) return part.slice(at + 1).trim(); } return ''; };
function signedIn(req) { const token = tokenOf(req), until = sessions.get(token); if (until > Date.now()) return true; sessions.delete(token); return false; }
const cookie = (token, seconds) => ({ 'Set-Cookie': `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}` });
function signIn(given) {
  const now = Date.now(); if (now < wrong.until) throw Object.assign(new Problem(429, 'Too many tries. Wait a minute, then try again.'), { headers: { 'Retry-After': String(Math.ceil((wrong.until - now) / 1000)) } });
  if (typeof given !== 'string' || given.length > 1000 || !timingSafeEqual(digest(plainCode(given.trim())), secret)) {
    if (++wrong.tries >= 5) { wrong.tries = 0; wrong.until = now + 60000; }
    throw new Problem(401, chosen ? 'That password is not right.' : 'That code is not right.');
  }
  wrong.tries = 0; for (const [token, until] of sessions) if (until <= now) sessions.delete(token);
  const token = randomBytes(32).toString('base64url'); sessions.set(token, now + HOURS * 3600e3); return token;
}
// Compared in small letters, because Windows opens JS/Studio.js too.
const PRIVATE = new Set(['/manage.html', '/js/manage.js', '/js/studio.js', '/js/publish.js', '/css/manage.css', '/css/studio.css']);

// ---------- HTTP ----------
const base = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Cross-Origin-Resource-Policy': 'same-origin', 'Referrer-Policy': 'no-referrer' };
function reply(res, status, body, headers = {}) {
  const text = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, { ...base, 'Cache-Control': 'no-store', ...(text && { 'Content-Type': 'application/json; charset=utf-8' }), 'Content-Length': Buffer.byteLength(text), ...headers }); res.end(text);
}
async function readJson(req) {
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) throw new Problem(415, 'Send JSON.');
  let size = 0; const chunks = [];
  for await (const chunk of req) { size += chunk.length; if (size > 4 * 1048576) throw new Problem(413, 'That is too much text.'); chunks.push(chunk); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new Problem(400, 'That could not be read.'); }
}
function sendFile(req, res, file, stat, extra = {}) {
  const size = stat.size, tag = etag(stat), modified = new Date(Math.floor(stat.mtimeMs / 1000) * 1000);
  const headers = { ...base, 'Content-Type': types[match.extOf(file)] || types[path.extname(file).slice(1)] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache', ETag: tag, 'Last-Modified': modified.toUTCString(), ...extra };
  if ((req.headers['if-none-match'] || '').split(/\s*,\s*/).includes(tag)) { res.writeHead(304, headers); res.end(); return; }
  let start = 0, end = size - 1, status = 200;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ''), unless = req.headers['if-range'];
  if (range && (range[1] || range[2]) && (!unless || unless === tag || Date.parse(unless) === modified.getTime())) {
    if (range[1]) { start = Number(range[1]); if (range[2]) end = Math.min(Number(range[2]), end); } else start = Math.max(0, size - Number(range[2]));
    if (start > end || start >= size) {
      if (range[1] && range[2] && Number(range[2]) < Number(range[1])) { start = 0; end = size - 1; } // not a valid range: ignore it
      else { res.writeHead(416, { ...base, 'Content-Range': 'bytes */' + size }); res.end(); return; }
    } else { status = 206; headers['Content-Range'] = `bytes ${start}-${end}/${size}`; }
  }
  headers['Content-Length'] = size ? end - start + 1 : 0;
  res.writeHead(status, headers);
  if (req.method === 'HEAD' || !size) { res.end(); return; }
  const stream = fs.createReadStream(file, { start, end });
  stream.on('error', () => res.destroy()); res.on('close', () => stream.destroy()); stream.pipe(res);
}

async function answer(req, res, where) {
  const { pathname } = where, reading = req.method === 'GET' || req.method === 'HEAD', site = req.headers['sec-fetch-site'];
  // Another website open in the same browser must not read or change anything here.
  if (site && site !== 'same-origin' && !(reading && site === 'none')) throw new Problem(403, 'Not allowed from another site.');
  if (req.headers.origin && req.headers.origin !== url && !(req.headers.origin === `http://localhost:${port}` && req.headers.host === 'localhost:' + port)) throw new Problem(403, 'Not allowed from another site.');
  if (!reading && req.headers['x-afterglow'] !== '1') throw new Problem(403, 'Not allowed.');
  if (pathname.startsWith('/api/discover/')) return discover.handle(req, res, pathname.slice(14));
  const route = req.method.replace('HEAD', 'GET') + ' ' + pathname.slice(5), owner = signedIn(req), file = /^GET media\/([\w-]{1,80})\/(audio|video|canvas|art|profile)$/.exec(route), one = /^DELETE tracks\/([\w-]{1,80})$/.exec(route);
  if (route === 'GET session') return reply(res, 200, { signedIn: owner, kind: chosen ? 'password' : 'code' });
  if (route === 'POST session') { const body = await readJson(req); return reply(res, 200, { signedIn: true }, cookie(signIn(body?.password), HOURS * 3600)); }
  if (route === 'DELETE session') { sessions.delete(tokenOf(req)); return reply(res, 200, { signedIn: false }, cookie('', 0)); }
  if (route === 'GET library' && !owner) return reply(res, 200, { app: 'afterglow', version, tracks: forListener() });
  if (route === 'GET version') return reply(res, 200, { version });
  if (route === 'GET services') return reply(res, 200, services());
  if (route === 'GET services/jamendo') return reply(res, 200, await jamendo(where.searchParams));
  if (route === 'GET services/apple') { if (!services().apple) throw new Problem(404, 'Apple Music is not set up.'); return reply(res, 200, { token: setting('APPLE_MUSIC_TOKEN') }); } // MusicKit needs the signed developer token in the page; the private key it was made with never comes here
  if (!file && !owner) throw /^(tracks|uploads|scan|folders|publish)(\/|$)/.test(pathname.slice(5)) ? new Problem(401, 'You are signed out. Sign in on the Manage page in a new tab, then try again.') : new Problem(404, 'There is nothing here.');
  if (file) {
    const found = reach(library.tracks.find(t => t.id === file[1] && (owner || !t.hidden))?.parts[file[2]]);
    if (!found || !match.familyOf(found.file)) throw new Problem(404, 'This file is not there now.');
    return sendFile(req, res, found.file, found.stat, { 'Content-Security-Policy': "default-src 'none'; sandbox" });
  }
  if (one) { await alone(() => removeTrack(one[1])); return reply(res, 200, { removed: one[1] }); }
  if (route === 'GET library') return reply(res, 200, { app: 'afterglow', version, tracks: showAll() });
  if (route === 'POST tracks') { const body = await readJson(req); return reply(res, 200, await alone(() => saveTrack(body))); }
  if (route === 'POST uploads') return reply(res, 200, await takeUpload(req, where.searchParams.get('name')));
  if (route === 'POST scan') { req.resume(); return reply(res, 200, await scan()); }
  if (route === 'GET folders') return reply(res, 200, { folders: library.folders, media });
  if (route === 'PUT folders') { const body = await readJson(req); return reply(res, 200, { folders: await alone(() => setFolders(body?.folders)) }); }
  if (route === 'GET publish') return reply(res, 200, showPortfolio());
  if (route === 'PUT publish/folder') { const body = await readJson(req); return reply(res, 200, await alone(() => choosePortfolio(body?.path))); }
  if (route === 'POST publish') { const body = await readJson(req); return reply(res, 200, await alone(() => publishNow(body))); }
  const picture = /^GET publish\/cover\/([a-z0-9-]+\.(?:webp|png|jpe?g))$/.exec(route);
  if (picture && library.portfolio) { // covers of the public collection, for the Manage page
    const now = readPortfolio(portfolioAt(library.portfolio)), found = publish.filesOf(now.manifest).includes(picture[1]) && inTree(now.folder, 'assets', 'os', 'music', picture[1]);
    if (isFile(found)) return sendFile(req, res, found, fs.statSync(found), { 'Content-Security-Policy': "default-src 'none'; sandbox" });
  }
  throw new Problem(['library', 'tracks', 'uploads', 'scan', 'folders', 'publish', 'publish/folder', 'session'].includes(pathname.slice(5)) ? 405 : 404, 'There is nothing here.');
}

const server = http.createServer((req, res) => {
  const { host } = req.headers, reading = req.method === 'GET' || req.method === 'HEAD';
  if (!['127.0.0.1:' + port, 'localhost:' + port].includes(host)) { reply(res, 403); return; }
  let where; try { where = new URL(req.url, url); } catch { reply(res, 400); return; }
  const { pathname } = where, api = pathname.startsWith('/api/');
  // YouTube's player refuses label videos on a bare number address, so listeners may also use localhost. Managing music stays on 127.0.0.1.
  const home = host === '127.0.0.1:' + port, asking = pathname.startsWith('/api/discover/'), managing = PRIVATE.has((pathname === '/manage' ? '/manage.html' : pathname).toLowerCase()) || pathname === '/api/session';
  if (!reading && (!api || (!home && !asking))) { reply(res, api ? 403 : 405, undefined, { Connection: 'close' }); return; }
  if ((!home && managing) || pathname === '/admin' || pathname === '/player') {
    reply(res, 302, undefined, { Location: url + '/' + (['/admin', '/manage', '/manage.html'].includes(pathname) ? 'manage' : pathname === '/player' ? '#/playing' : '') }); return;
  }
  if (api) {
    answer(req, res, where).catch(error => {
      if (res.headersSent || res.destroyed) { res.destroy(); return; }
      if (!error.status) console.error(error.message);
      const status = error.status || (error.code === 'ENOSPC' ? 507 : 500);
      reply(res, status, { error: error.status ? error.message : error.code === 'ENOSPC' ? 'This disk is full.' : 'Something went wrong. Your files are as they were.' }, { ...error.headers, ...(!reading && { Connection: 'close' }) });
      if (!reading) req.resume();
    });
    return;
  }
  const name = pathname === '/' ? '/index.html' : pathname === '/manage' ? '/manage.html' : pathname, locked = PRIVATE.has(name.toLowerCase());
  if (locked && !signedIn(req)) {
    if (name !== '/manage.html') { reply(res, 401); return; }
    const page = fs.readFileSync(path.join(__dirname, 'signin.html')); res.writeHead(401, { ...base, 'Content-Type': types.html, 'Cache-Control': 'no-store', 'Content-Length': page.length }); res.end(req.method === 'HEAD' ? '' : page); return;
  }
  if (!['/index.html', '/manage.html', '/manifest.webmanifest'].includes(name) && !/^\/(js\/[\w-]+\.js|css\/[\w-]+\.css|assets\/[\w-]+\.(webp|png|jpg|svg|ttf|woff2|mp3|mp4))$/.test(name)) { reply(res, 404); return; }
  const file = path.join(__dirname, name), stat = fs.statSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile()) { reply(res, 404); return; }
  sendFile(req, res, file, stat, locked ? { 'Cache-Control': 'no-store' } : {});
});
server.requestTimeout = 0; // a film can take a while to arrive
server.on('error', error => { console.error(error.code === 'EADDRINUSE' ? `Port ${port} is already in use. Open the HTML file directly or set AFTERGLOW_PORT to a different port.` : error.message); process.exitCode = 1; });
load();
server.listen(port, '127.0.0.1', () => {
  watchFolders(); lookSoon(Math.min(QUIET, 1500));
  console.log(`Afterglow is ready. Leave this window open.\nListen   ${url}/\nManage   ${url}/manage\n${chosen ? 'Sign in to Manage with your own password.' : `Sign-in code for Manage: ${password}  (new each time you start Afterglow)`}\nPress Ctrl+C to stop.`);
  if (chosen && chosen.length < 8) console.log('Your password in AFTERGLOW_ADMIN_PASSWORD is short. Use at least 8 characters.');
  if (process.platform === 'win32' && process.argv.includes('--open')) spawn('explorer.exe', [url], { detached: true, stdio: 'ignore' }).unref();
});
