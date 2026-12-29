// The playback engine against a small stand-in for the browser: its own clock, sound elements whose events arrive late, and files that answer when told to.
const test = require('node:test'), assert = require('node:assert'), vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const code = fs.readFileSync(path.join(__dirname, '../js/player.js'), 'utf8');

function world({ store = {}, agent = 'Test', fixedVolume = false, slowFiles = false, playBlocked = false } = {}) {
  const w = { now: 0, timers: new Map(), tasks: [], all: [], bad: new Set(), noCors: new Set(), length: {}, slow: slowFiles, blocked: playBlocked }; let ids = 0;
  class Target { constructor() { this.on = {}; } addEventListener(n, f, o) { const run = o?.once ? e => { this.on[n] = this.on[n].filter(x => x !== run); f(e); } : f; (this.on[n] ||= []).push(run); } dispatchEvent(e) { for (const f of [...(this.on[e.type] || [])]) f(e); } }
  const later = (el, type) => w.tasks.push(() => el.dispatchEvent({ type }));
  class Audio extends Target {
    constructor() { super(); w.all.push(this); this._src = ''; this._v = 1; this.muted = false; this.playbackRate = 1; this.crossOrigin = null; this.reset(); }
    reset() { this.readyState = 0; this.duration = NaN; this._t = 0; this.error = null; this.ended = false; this.paused = true; }
    get volume() { return this._v; } set volume(v) { assert.ok(v >= 0 && v <= 1); if (!fixedVolume) this._v = v; }
    get buffered() { return { length: this.readyState ? 1 : 0, end: () => this.duration }; }
    get currentTime() { return this._t; } set currentTime(t) { this._t = this.readyState ? Math.min(t, this.duration) : t; this.ended = false; if (this.readyState) later(this, 'seeked'); }
    hasAttribute() { return !!this._src; } removeAttribute() { this._src = ''; } load() { this.reset(); }
    get src() { return this._src; } set src(v) { this._src = v; this.reset(); if (!w.held) w.tasks.push(() => this.arrive(v)); }
    arrive(v = this._src) { if (this._src !== v || this.readyState) return; if (w.bad.has(v) || (this.crossOrigin && w.noCors.has(v))) { this.error = { code: 4 }; return later(this, 'error'); } this.readyState = 4; this.duration = w.length[v] || 60; later(this, 'loadedmetadata'); if (!this.paused) later(this, 'playing'); }
    play() { if (w.blocked) return Promise.reject(Object.assign(Error('no'), { name: 'NotAllowedError' })); if (this.paused) { this.paused = false; if (this.ended) { this.ended = false; this._t = 0; } later(this, 'play'); if (this.readyState) later(this, 'playing'); } return Promise.resolve(); }
    pause() { if (!this.paused) { this.paused = true; later(this, 'pause'); } }
  }
  const document = Object.assign(new Target(), { hidden: false }), media = { metadata: null, playbackState: 'none', actions: {}, place: null, setActionHandler(n, f) { this.actions[n] = f; }, setPositionState(p) { this.place = p; } };
  const timer = once => (f, ms = 0) => { w.timers.set(++ids, { f, ms, at: w.now + ms, once }); return ids; }, stop = id => w.timers.delete(id);
  const box = { console, URL, document, Audio, performance: { now: () => w.now }, Event: class { constructor(type) { this.type = type; } }, localStorage: { getItem: k => k in store ? store[k] : null, setItem: (k, v) => { store[k] = v; } }, navigator: { userAgent: agent, maxTouchPoints: 0, mediaSession: media }, location: { protocol: 'http:', origin: 'http://x', href: 'http://x/' }, setInterval: timer(false), clearInterval: stop, setTimeout: timer(true), clearTimeout: stop, addEventListener() {}, MediaMetadata: class { constructor(o) { Object.assign(this, o); } } };
  box.window = box; Object.assign(w, { box, media, store, document, answers: [] });
  box.AG = { library: { url: (t, kind) => kind === 'art' ? Promise.resolve(t.art || null) : w.slow ? new Promise((done, fail) => w.answers.push({ id: t.id, done: () => done(t[kind]), fail })) : Promise.resolve(t[kind] || null) } };
  vm.createContext(box); vm.runInContext(code, box); w.p = box.AG.player;
  w.flush = async () => { for (let i = 0; i < 8; i++) { await new Promise(setImmediate); for (const f of w.tasks.splice(0)) f(); } };
  w.sounding = () => w.all.filter(a => a._src && !a.paused && a.readyState > 2 && !a.muted && a.volume > 0); w.names = () => w.sounding().map(a => a.src).join();
  // Moves time on in small steps: sound plays, timers run, events arrive.
  w.run = async (seconds, each, step = .05) => { for (let i = 0; i < Math.round(seconds / step); i++) { w.now += step * 1000; for (const a of w.all) if (!a.paused && a.readyState > 2) { a._t += step; if (a._t >= a.duration - 1e-6) { a._t = a.duration; a.paused = a.ended = true; later(a, 'timeupdate'); later(a, 'pause'); later(a, 'ended'); } else if (i % 5 === 0) later(a, 'timeupdate'); } for (const [id, t] of [...w.timers]) if (t.at <= w.now + 1e-6) { if (t.once) w.timers.delete(id); else t.at = w.now + t.ms; t.f(); } await w.flush(); each?.(); } };
  return w;
}
const song = (id, more = {}) => ({ id, title: 'T' + id, artist: 'A' + id, album: 'B' + id, duration: 60, store: 'demo', audio: `/${id}.mp3`, video: null, art: `/${id}.webp`, ...more });
const songs = (n = 4) => Array.from({ length: n }, (_, i) => song('s' + i)), ids = p => p.queue.map(t => t.id).join(), EMPTY = { track: null, playing: false, waiting: false, time: 0, duration: 0, error: null };

test('nothing is on before somebody chooses, and no button fails', async () => {
  for (const store of [{}, { 'ag:session': '{"ids":["s1","s2"],"index":0,"time":0}' }, { 'ag:session': '{"ids":["gone"],"index":0,"time":9}' }]) { const w = world({ store }), { p } = w; p.restore(songs()); for (const act of ['toggle', 'next', 'prev', 'pause', 'stop', 'play']) p[act](); p.seek(5); await w.run(.3); assert.deepEqual({ ...p.now }, EMPTY); assert.equal(p.queue.length, 0); assert.equal(w.names(), ''); assert.equal(w.media.metadata, null); }
});
test('the song really played last comes back paused at its place', async () => {
  const store = {}, a = world({ store }), list = songs(); a.p.play(list[1], list); assert.equal(store['ag:session'], undefined); await a.run(8); a.p.pause(); const w = world({ store }), { p } = w; p.restore(list); assert.equal(p.current.id, 's1'); assert.ok(p.time > 7.5); await w.run(.3); assert.ok(p.time > 7.5); assert.equal(w.names(), ''); assert.equal(p.duration, 60); assert.equal(p.now.playing, false); p.play(); await w.run(1); assert.ok(p.time > 8);
});
test('track is told, with the right facts, before the new song is heard', async () => {
  const w = world(), { p } = w, list = songs(); list[1].duration = 33; w.length['/s1.mp3'] = 33.4; p.play(list[0], list); await w.run(12); assert.ok(p.time > 11);
  const seen = []; p.on('track', () => seen.push({ ...p.now, sounds: w.names() })); p.next();
  assert.equal(seen.length, 1); assert.equal(seen[0].track.id, 's1'); assert.equal(seen[0].time, 0); assert.equal(seen[0].duration, 33); assert.equal(seen[0].waiting, true); assert.ok(!seen[0].sounds.includes('s1'));
  await w.run(.5); assert.equal(p.now.duration, 33.4); assert.equal(w.names(), '/s1.mp3'); assert.equal(p.now.waiting, false);
});
test('old time and length never show while the next address is on its way', async () => {
  const w = world({ slowFiles: true }), { p } = w, list = songs(); w.length['/s0.mp3'] = 200; p.play(list[0], list); await w.flush(); w.answers.shift().done(); await w.run(20); assert.ok(p.time > 19); assert.equal(p.duration, 200);
  const wrong = []; p.on('time', () => { if (p.current.id === 's1' && (p.time > 1 || p.duration !== 60)) wrong.push([p.time, p.duration]); }); p.next(); await w.run(5); assert.equal(p.time, 0); assert.equal(p.duration, 60); assert.equal(w.names(), ''); w.answers.at(-1).done(); await w.run(.5); assert.deepEqual(wrong, []); assert.equal(w.names(), '/s1.mp3');
});
test('late answers of overtaken loads are ignored', async () => {
  const w = world({ slowFiles: true }), { p } = w, list = songs(); p.play(list[0], list); p.next(); p.next(); p.play(list[1]); p.next(); await w.flush(); for (const a of w.answers.splice(0).reverse()) { a.done(); await w.flush(); }
  await w.run(1); assert.equal(p.current.id, 's2'); assert.equal(w.names(), '/s2.mp3'); assert.ok(p.playing); assert.equal(p.now.track, p.current);
});
test('the same song pressed twice while it loads', async () => { const w = world({ slowFiles: true }), { p } = w, list = songs(); p.play(list[0], list); p.play(list[0]); await w.flush(); w.answers.forEach(a => a.done()); await w.run(1); assert.equal(w.sounding().length, 1); assert.ok(p.time > .5 && p.playing); });
test('hammering next never leaves two sounds or a stopped player', async () => { const w = world(), { p } = w, list = songs(6); p.play(list[0], list); await w.run(1); for (let i = 0; i < 23; i++) { p.next(); if (i % 3) await w.run(.05, () => assert.ok(w.sounding().length <= 1)); } await w.run(1); assert.equal(p.index, 23 % 6); assert.ok(p.playing); assert.equal(w.names(), `/s${23 % 6}.mp3`); });

test('seeking: exact, inside the song, and also while loading', async () => {
  const w = world(), { p } = w, list = songs(); p.play(list[0], list); await w.run(1); p.seek(30); assert.equal(p.time, 30); p.seek(-5); assert.equal(p.time, 0); p.seek(999); assert.ok(p.time < 60 && p.time > 59.9); p.seek(NaN); assert.equal(p.time, 0);
  w.held = true; p.next(); await w.run(.3); p.seek(21); assert.equal(p.time, 21); assert.ok(p.waiting); w.held = false; w.all.find(a => a.src === '/s1.mp3').arrive(); await w.run(.5); assert.ok(p.time >= 21 && p.time < 22, p.time);
});
test('pause while loading stays paused; play goes on', async () => { const w = world({ slowFiles: true }), { p } = w; p.play(song('a')); p.pause(); await w.flush(); w.answers[0].done(); await w.run(1); assert.equal(w.names(), ''); assert.equal(p.now.playing, false); p.toggle(); await w.run(1); assert.ok(p.time > .8); });
test('quick play and pause end where they should', async () => { const w = world(), { p } = w; p.play(song('a')); await w.run(1); p.pause(); p.play(); await w.run(.2); assert.ok(p.playing); p.pause(); p.play(); p.pause(); await w.run(.2); assert.equal(p.playing, false); });
test('the system stops the sound', async () => { const w = world(), { p } = w; p.play(song('a')); await w.run(1); w.sounding()[0].pause(); await w.flush(); assert.equal(p.playing, false); });
test('a browser that refuses to start says paused', async () => { const w = world({ playBlocked: true }), { p } = w; p.play(song('a')); await w.flush(); assert.equal(p.playing, false); assert.equal(p.current.id, 'a'); });

test('the end leads to the next song; the queue ends once', async () => { const w = world(), { p } = w, list = songs(2), said = []; for (const t of list) w.length[t.audio] = 5; p.on('track', () => said.push(p.current.id)); p.on('end', () => said.push('end')); p.play(list[0], list); await w.run(11.5); assert.deepEqual(said, ['s0', 's1', 'end']); assert.equal(p.playing, false); assert.equal(p.time, 0); });
test('gapless: the next song starts as this one ends', async () => {
  const w = world(), { p } = w, list = songs(3); w.length['/s0.mp3'] = 6; p.play(list[0], list); await w.run(5.5, null, .01); let silent = 0, two = 0, at = null; p.on('track', () => { at = w.all.find(a => a.src === '/s0.mp3').currentTime; });
  await w.run(1, () => { const n = w.sounding().length; if (!n) silent++; if (n > 1) two++; }, .01); assert.equal(p.current.id, 's1'); assert.ok(at > 5.9, at); assert.equal(silent, 0); assert.ok(two <= 5, two); assert.equal(w.names(), '/s1.mp3');
});
test('songs added at the end go on', async () => { const w = world(), { p } = w; w.length['/a.mp3'] = 3; p.on('end', () => p.add(song('b'))); p.play(song('a'), [song('a')]); await w.run(4); assert.equal(p.current.id, 'b'); assert.ok(p.playing); });
test('stopping at the end of this song', async () => { for (const crossfade of ['0', '4']) { const w = world({ store: { 'ag:crossfade': crossfade } }), { p } = w, list = songs(); w.length['/s0.mp3'] = 12; p.play(list[0], list); p.stopAtEnd = true; await w.run(14); assert.equal(p.current.id, 's0'); assert.equal(p.playing, false); assert.equal(p.time, 0); assert.equal(p.stopAtEnd, false); assert.equal(w.names(), ''); } });
test('repeat all, repeat one', async () => { const w = world(), { p } = w, list = songs(2); for (const t of list) w.length[t.audio] = 3; p.play(list[1], list); p.setRepeat(1); await w.run(4); assert.equal(p.current.id, 's0'); p.setRepeat(2); await w.run(7); assert.equal(p.current.id, 's0'); assert.ok(p.playing); p.next(); await w.run(.3); assert.equal(p.current.id, 's1'); });
test('previous goes to the start first', async () => { const w = world(), { p } = w, list = songs(); p.play(list[1], list); await w.run(5); p.prev(); assert.equal(p.current.id, 's1'); assert.equal(p.time, 0); p.prev(); assert.equal(p.current.id, 's0'); });

test('shuffle keeps the song that plays and every song once, and goes back', async () => { const w = world(), { p } = w, list = songs(9); p.play(list[2], list); await w.run(1); p.setShuffle(true); assert.equal(p.current.id, 's2'); assert.equal(p.queue.map(t => t.id).sort().join(), list.map(t => t.id).sort().join()); p.add(song('x')); p.setShuffle(false); assert.equal(ids(p), [...list.map(t => t.id), 'x'].join()); assert.equal(p.index, 2); assert.equal(w.names(), '/s2.mp3'); });
test('queue edits keep now', async () => {
  const w = world(), { p } = w, list = songs(5), now = () => [p.current.id, p.index].join(); p.play(list[2], list); await w.run(5); p.move(0, 4); assert.equal(now(), 's2,1'); p.move(4, 0); assert.equal(now(), 's2,2'); p.move(2, 0); assert.equal(now(), 's2,0'); p.playNext(list[4]); assert.equal(p.queue[1].id, 's4'); p.removeAt(1); assert.equal(now(), 's2,0'); await w.run(1); assert.ok(p.time > 5);
  p.removeAt(0); assert.equal(p.now.track.id, p.queue[0].id); assert.equal(p.time, 0); await w.run(.5); assert.equal(w.names(), p.current.audio); p.clear(); assert.equal(p.queue.length, 1);
});
test('one song twice in the queue', () => { const { p } = world(), a = song('a'), b = song('b'); p.play(a, [a, b, a]); p.playAt(2); assert.equal(p.index, 2); p.move(0, 1); assert.equal(p.index, 2); p.playAt(9); assert.equal(p.index, 2); });
test('an edit after the next song was fetched is respected', async () => { const w = world(), { p } = w, list = songs(); w.length['/s0.mp3'] = 10; p.play(list[0], list); await w.run(6); assert.ok(w.all.some(a => a.src === '/s1.mp3')); p.playNext(list[3]); await w.run(5); assert.equal(p.current.id, 's3'); assert.equal(w.names(), '/s3.mp3'); });

test('a pressed song that fails is not replaced by another one', async () => {
  const w = world(), { p } = w, list = songs(), said = []; w.bad.add('/s1.mp3'); p.on('error', e => said.push(e)); p.play(list[0], list); await w.run(2); p.play(list[1]); await w.run(2);
  assert.equal(p.now.track.id, 's1'); assert.equal(p.now.playing, false); assert.equal(p.now.waiting, false); assert.equal(p.now.time, 0); assert.match(p.now.error, /Ts1/); assert.equal(w.names(), ''); assert.equal(said.length, 1); assert.equal(said[0].title, 'Ts1'); assert.equal(said[0].reason, 'did_not_load');
  w.bad.clear(); p.play(); await w.run(1); assert.equal(p.now.error, null); assert.equal(w.names(), '/s1.mp3');
});
test('next onto a broken song stops there too', async () => { const w = world(), { p } = w, list = songs(); w.bad.add('/s1.mp3'); p.play(list[0], list); await w.run(1); p.next(); await w.run(1); assert.equal(p.current.id, 's1'); assert.equal(p.playing, false); });
test('a rejected address is a plain failure', async () => { const w = world({ slowFiles: true }), { p } = w; p.play(song('a')); await w.flush(); w.answers[0].fail(Error('x')); await w.run(.2); assert.equal(p.playing, false); assert.match(p.now.error, /did not play/); });
test('a song without any file is refused and what is heard stays shown', async () => { const w = world(), { p } = w, list = songs(), far = song('olivia', { audio: null }), said = []; p.on('error', e => said.push(e.reason)); p.play(list[0], list); await w.run(2); p.play(far, [far, list[2]]); await w.run(1); assert.deepEqual(said, ['no_source']); assert.equal(p.now.track.id, 's0'); assert.ok(p.now.playing); assert.equal(ids(p), 's0,s1,s2,s3'); assert.equal(w.names(), '/s0.mp3'); });
test('a queue that runs by itself skips a broken song and says so', async () => { const w = world(), { p } = w, list = songs(3), said = []; w.length['/s0.mp3'] = 3; w.bad.add('/s1.mp3'); p.on('error', e => said.push(e.message)); p.play(list[0], list); await w.run(5); assert.equal(p.current.id, 's2'); assert.ok(p.playing); assert.equal(p.now.error, null); assert.match(said[0], /Ts1.*Going on with “Ts2”/); });
test('a queue of broken songs ends', async () => { const w = world(), { p } = w, list = songs(3); w.length['/s0.mp3'] = 3; list.slice(1).forEach(t => w.bad.add(t.audio)); p.setRepeat(1); p.play(list[0], list); await w.run(2.8); w.bad.add('/s0.mp3'); await w.run(6); assert.equal(p.playing, false); assert.ok(p.now.error); });
test('a video file of your own is played for its sound', async () => { const w = world(), { p } = w; p.play(song('a', { audio: null, video: '/a.mp4' })); await w.run(1); assert.equal(w.names(), '/a.mp4'); });
test('a host that does not allow listening in still plays', async () => { const w = world(), { p } = w, t = song('a', { audio: 'https://h.org/a.mp3' }); w.noCors.add(t.audio); let n = 0; p.decks.forEach(d => d.addEventListener('play', () => n++)); p.play(t); await w.run(1); assert.equal(w.names(), t.audio); assert.equal(w.sounding()[0].crossOrigin, null); assert.ok(n >= 1); });

test('crossfade: overlap, equal power, never two at full loudness, one left', async () => {
  const w = world(), { p } = w, list = songs(3); w.length['/s0.mp3'] = 20; p.setVolume(.8); p.crossfade = 4; assert.equal(w.store['ag:crossfade'], '4'); p.play(list[0], list); await w.run(15.5); assert.equal(p.current.id, 's0'); let both = 0, max = 0, first = null; p.on('track', () => { first = w.names(); });
  await w.run(5, () => { const s = w.sounding(); assert.ok(s.length <= 2); if (s.length === 2) { both++; const sum = s.reduce((n, a) => n + (a.volume / .8) ** 2, 0); max = Math.max(max, sum); assert.ok(sum < 1.02, sum); assert.ok(Math.min(...s.map(a => a.volume)) < .6); } });
  assert.equal(first, '/s0.mp3'); assert.ok(both > 60, both); assert.ok(max > .97); assert.equal(p.current.id, 's1'); assert.deepEqual(w.sounding().map(a => a.volume), [.8]); assert.ok(p.time > 3 && p.time < 5, p.time);
});
test('during a crossfade: next, pause and seek leave one song', async () => {
  for (const act of ['next', 'pause', 'seek']) { const w = world({ store: { 'ag:crossfade': '4' } }), { p } = w, list = songs(3); w.length['/s0.mp3'] = 20; p.play(list[0], list); await w.run(18); assert.equal(w.sounding().length, 2, act); act === 'seek' ? p.seek(30) : p[act](); await w.run(.4); if (act === 'pause') { assert.equal(w.names(), ''); p.play(); await w.run(.2); } assert.equal(w.names(), act === 'next' ? '/s2.mp3' : '/s1.mp3', act); assert.equal(w.sounding()[0].volume, .75); if (act === 'seek') assert.ok(p.time >= 30); }
});
test('no crossfade: repeat one, last song, jump near the end, iPhone, fixed volume', async () => {
  for (const kind of ['one', 'last', 'jump', 'iphone', 'fixed']) { const w = world({ store: { 'ag:crossfade': '4' }, agent: kind === 'iphone' ? 'iPhone' : 'Test', fixedVolume: kind === 'fixed' }), { p } = w, list = songs(kind === 'last' ? 1 : 3); w.length['/s0.mp3'] = 20; if (kind === 'one') p.setRepeat(2); let two = 0; p.play(list[0], list); await w.run(kind === 'jump' ? 6 : 1); if (kind === 'jump') p.seek(17); await w.run(kind === 'jump' ? 3.6 : 20, () => { if (w.sounding().length > 1) two++; }); assert.ok(two <= 4, kind + two); assert.equal(p.current.id, kind === 'one' || kind === 'last' ? 's0' : 's1', kind); assert.equal(p.canCrossfade, !['iphone', 'fixed'].includes(kind)); }
});
test('crossfade stays inside 0 and 12', () => { const { p } = world(); p.crossfade = 99; assert.equal(p.crossfade, 12); p.crossfade = -3; assert.equal(p.crossfade, 0); p.crossfade = 'x'; assert.equal(p.crossfade, 0); });
test('volume, mute and dim', async () => { const w = world(), { p } = w; p.play(song('a')); await w.run(.5); const el = w.sounding()[0]; p.setVolume(.4); assert.equal(el.volume, .4); p.dim = .5; assert.equal(el.volume, .2); assert.equal(p.volume, .4); p.dim = 1; p.mute(); assert.ok(el.muted); assert.equal(p.volume, 0); p.mute(); assert.equal(p.volume, .4); assert.equal(el.muted, false); });

test('library changes', async () => {
  const w = world(), { p } = w, list = songs(), far = song('far', { store: 'open' }); p.play(list[1], [...list, far]); await w.run(5);
  p.refresh([list[1], list[2], list[3]].map(t => ({ ...t }))); assert.equal(ids(p), 's1,s2,s3,far'); assert.equal(p.index, 0); assert.ok(p.time > 4); assert.ok(p.playing);
  p.refresh([{ ...list[1], audio: '/new.mp3' }, list[2], list[3]]); assert.ok(p.time > 4); await w.run(.5); assert.equal(w.names(), '/new.mp3'); assert.ok(p.time > 4);
  p.refresh([list[2], list[3]]); assert.deepEqual({ ...p.now }, EMPTY); await w.run(.5); assert.equal(w.names(), ''); assert.equal(w.media.metadata, null); assert.equal(ids(p), 's2,s3,far');
  p.play(far); await w.run(1); p.refresh([]); assert.equal(p.current.id, 'far'); assert.ok(p.playing);
});

test('system controls', async () => {
  const w = world(), { p } = w, m = w.media, list = songs(); list[1].art = 'https://is1-ssl.mzstatic.com/image/thumb/a/b.jpg/600x600bb.jpg'; p.play(list[0], list); assert.equal(m.metadata.title, 'Ts0'); await w.run(2); assert.deepEqual([m.metadata.title, m.metadata.artist, m.metadata.album, m.metadata.artwork[0].src, m.playbackState], ['Ts0', 'As0', 'Bs0', 'http://x/s0.webp', 'playing']);
  assert.deepEqual(Object.keys(m.actions).sort(), ['nexttrack', 'pause', 'play', 'previoustrack', 'seekbackward', 'seekforward', 'seekto', 'stop']); m.actions.seekto({ seekTime: 40 }); assert.equal(p.time, 40); assert.deepEqual({ ...m.place }, { duration: 60, position: 40, playbackRate: 1 }); m.actions.seekbackward({}); assert.equal(p.time, 30); m.actions.seekforward({ seekOffset: 5 }); assert.equal(p.time, 35); m.actions.pause(); assert.equal(m.playbackState, 'paused'); m.actions.play();
  m.actions.nexttrack(); assert.equal(m.metadata.title, 'Ts1'); assert.equal(m.place.position, 0); await w.run(.5); assert.deepEqual([...m.metadata.artwork].map(a => a.sizes), ['96x96', '256x256', '512x512']); m.actions.stop(); await w.run(.5); assert.equal(m.metadata, null); assert.equal(m.playbackState, 'none'); assert.equal(w.names(), ''); m.actions.play(); assert.equal(m.metadata.title, 'Ts1'); assert.equal(m.playbackState, 'playing');
});
test('a fault in a listener does not stop the music', async () => { const w = world(), { p } = w, old = console.error; console.error = () => {}; try { p.on('track', () => { throw Error('page'); }); p.play(song('a')); await w.run(1); assert.equal(w.names(), '/a.mp3'); } finally { console.error = old; } });
test('loudness is zero when nothing plays', () => { const { p } = world(); assert.deepEqual({ ...p.levels() }, { bass: 0, mid: 0, treble: 0, energy: 0, hit: 0 }); });
