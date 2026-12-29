// What belongs to the listener: favorites, playlists, history, follows, saved moments and choices. Everything stays in this browser.
(() => {
  'use strict';
  const AG = window.AG, { library, player, ui } = AG, { read, save, fold, plain, same } = ui, DAY = 86400000;
  const handlers = new Set(), changed = what => { for (const fn of handlers) fn(what); };

  // ---------- All music that can play here ----------
  // Openly licensed songs found by searching are remembered once they are kept or played.
  const traits = [['Synthwave', ['drive', 'night', 'nostalgia']], ['Surf', ['golden', 'energy']], ['Ambient', ['night', 'focus']], ['Dream pop', ['drive', 'heart', 'nostalgia']], ['Lo-fi', ['focus', 'heart', 'night']]];
  let kept = read('kept', []), pool = [], index = new Map();
  function gather() {
    const list = [...library.tracks.filter(t => !t.hidden), ...(AG.open?.tracks || AG.openCatalog || []), ...kept]; index = new Map();
    pool = list.filter(t => { if (index.has(t.id)) return false; if (t.store === 'demo' && !t.moods) { [t.genre, t.moods] = traits[t.scene]; t.album = t.album || null; } index.set(t.id, t); return true; }); return pool;
  }
  const byId = id => index.get(id) || null;
  function keep(track) { if (track?.id && !track.store) return note(track); if (!track?.id || index.has(track.id) || track.store !== 'open') return track; kept = [track, ...kept].slice(0, 400); save('kept', kept); gather(); return track; }
  // Songs known by name only. They can be saved, but they never get into what plays.
  let facts = read('facts', []); const factById = id => facts.find(t => t.id === id) || null;
  function note(t) { if (!t?.id || t.store || index.has(t.id) || factById(t.id)) return t; const { id, kind, title, artist, featuredArtists, album, artwork, releaseDate, durationMs, genre, apple } = t; facts = [{ id, kind, title, artist, featuredArtists, album, artwork, releaseDate, durationMs, genre, apple }, ...facts].slice(0, 600); save('facts', facts); return t; }
  const own = () => pool.filter(t => t.store === 'browser' || t.store === 'server');

  // ---------- Favorites ----------
  const likes = new Map(read('hearts', []).map(x => Array.isArray(x) ? x : [x, 0]));
  const liked = t => !!t && likes.has(t.id);
  function like(track) { keep(track); likes.has(track.id) ? likes.delete(track.id) : likes.set(track.id, Date.now()); save('hearts', [...likes].map(([id]) => id)); save('heartTimes', Object.fromEntries(likes)); changed('likes'); return likes.has(track.id); }
  { const times = read('heartTimes', {}); for (const id of likes.keys()) if (times[id]) likes.set(id, times[id]); }
  const likedTracks = () => [...likes].sort((a, b) => b[1] - a[1]).map(([id]) => byId(id)).filter(Boolean);

  const likedAll = () => [...likes].sort((a, b) => b[1] - a[1]).map(([id]) => byId(id) || factById(id)).filter(Boolean);
  const likedFacts = () => [...likes].sort((a, b) => b[1] - a[1]).map(([id]) => factById(id)).filter(Boolean);

  // ---------- Follows and saved albums ----------
  const setOf = key => { let list = read(key, []); return { get list() { return list; }, has: v => list.some(x => same(x, v)), toggle(v) { const on = !this.has(v); list = on ? [v, ...list] : list.filter(x => !same(x, v)); save(key, list); changed(key); return on; } }; };
  const follows = setOf('follows'), saved = setOf('albums');

  // ---------- Playlists ----------
  let playlists = read('playlists', []).filter(p => p && p.id && Array.isArray(p.tracks));
  const write = () => { save('playlists', playlists); changed('playlists'); };
  const lists = {
    get all() { return [...playlists].sort((a, b) => !!b.pinned - !!a.pinned || b.changed - a.changed); }, get: id => playlists.find(p => p.id === id),
    tracks: p => p.tracks.map(byId).filter(Boolean), facts: p => p.tracks.filter(id => !byId(id)).map(factById).filter(Boolean), size: p => p.tracks.filter(id => byId(id) || factById(id)).length,
    create(name, tracks = []) { const p = { id: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), name: name.trim().slice(0, 80) || 'New playlist', tracks: tracks.map(t => keep(t).id), art: null, pinned: false, created: Date.now(), changed: Date.now() }; playlists.push(p); write(); return p; },
    edit(p, data) { Object.assign(p, data, { changed: Date.now() }); write(); },
    add(p, track) { if (p.tracks.includes(track.id)) return false; keep(track); p.tracks.push(track.id); p.changed = Date.now(); write(); return true; },
    take(p, id) { p.tracks = p.tracks.filter(x => x !== id); p.changed = Date.now(); write(); },
    move(p, from, to) { const real = p.tracks.filter(byId), [id] = real.splice(from, 1); real.splice(to, 0, id); p.tracks = [...real, ...p.tracks.filter(x => !byId(x))]; p.changed = Date.now(); write(); },
    remove(p) { const at = playlists.indexOf(p); playlists.splice(at, 1); write(); return () => { playlists.splice(at, 0, p); write(); }; }
  };

  // ---------- Listening ----------
  // Only what was really heard: a song counts after 30 seconds or half of it, a skip is leaving in the first quarter.
  const stats = read('stats', null) || Object.fromEntries(Object.entries(read('plays', {})).map(([id, plays]) => [id, { plays, skips: 0, seconds: 0, last: 0 }]));
  let history = read('history', null) || read('recent', []).map(id => ({ id, at: 0 })), days = read('days', {}), places = read('places', {});
  let now = null, heard = 0, at = 0, counted = false, dirty = false;
  const of = id => stats[id] ||= { plays: 0, skips: 0, seconds: 0, last: 0 }, today = () => new Date().toLocaleDateString('sv');
  function flush() { if (!dirty) return; dirty = false; save('stats', stats); save('history', history); save('days', days); save('places', places); }
  function leave() {
    if (!now || prefs.get('private')) return; const d = player.duration && now === player.current ? player.duration : now.duration || 0;
    if (heard > 1 && !counted && d && at < d * .25) { of(now.id).skips++; dirty = true; }
    if (heard > 5 && d > 90 && at > d * .08 && at < d * .92) places[now.id] = { time: Math.floor(at), of: Math.floor(d), when: Date.now() }; else if (counted) delete places[now.id];
    const ids = Object.keys(places); if (ids.length > 30) delete places[ids.sort((a, b) => places[a].when - places[b].when)[0]];
    flush();
  }
  player.on('track', () => { leave(); now = player.current; heard = 0; at = 0; counted = false; if (now) keep(now); });
  player.on('time', () => {
    const t = player.songTime; if (player.playing && now === player.current && t > at && t - at < 2 && !prefs.get('private')) {
      const step = t - at; heard += step; const s = of(now.id); s.seconds += step; days[today()] = (days[today()] || 0) + step; dirty = true;
      if (!counted && heard >= Math.min(30, (player.duration || 60) / 2)) { counted = true; s.plays++; s.last = Date.now(); history = [{ id: now.id, at: Date.now() }, ...history].slice(0, 1500); flush(); changed('history'); }
    }
    at = t;
  });
  setInterval(flush, 15000); addEventListener('pagehide', () => { leave(); }); document.addEventListener('visibilitychange', () => document.hidden && flush());
  const recent = (n = 24) => [...new Set(history.map(x => x.id))].map(byId).filter(Boolean).slice(0, n);
  const playsSince = since => { const n = new Map(); for (const x of history) if (x.at >= since) n.set(x.id, (n.get(x.id) || 0) + 1); return n; };
  const rotation = () => [...playsSince(Date.now() - 30 * DAY)].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).map(([id]) => byId(id)).filter(Boolean);
  const forgotten = () => pool.filter(t => { const s = stats[t.id]; return s?.last && Date.now() - s.last > 30 * DAY && (liked(t) || s.plays > 2); }).sort((a, b) => stats[b.id].plays - stats[a.id].plays);
  const unfinished = () => Object.entries(places).map(([id, p]) => ({ track: byId(id), ...p })).filter(x => x.track).sort((a, b) => b.when - a.when);
  function topBy(field) { const n = new Map(); for (const [id, s] of Object.entries(stats)) { const t = byId(id), v = t?.[field]; if (v && (s.seconds > 5 || s.plays)) n.set(v, (n.get(v) || 0) + s.seconds + s.plays * 30); } return [...n].sort((a, b) => b[1] - a[1]); }
  function clearHistory() { for (const k in stats) delete stats[k]; for (const k in places) delete places[k]; history = []; days = {}; heard = 0; for (const k of ['plays', 'recent']) try { localStorage.removeItem('ag:' + k); } catch { /* nothing kept */ } dirty = true; flush(); changed('history'); }

  // ---------- Saved moments: a place in a song worth coming back to ----------
  let moments = read('moments', []);
  const memories = { get all() { return moments.filter(m => byId(m.track)); }, add(track, time, note = '') { const m = { id: Date.now().toString(36), track: keep(track).id, time: Math.floor(time), note: note.slice(0, 140), at: Date.now() }; moments = [m, ...moments].slice(0, 300); save('moments', moments); changed('moments'); return m; }, note(m, text) { m.note = text.trim().slice(0, 140); save('moments', moments); changed('moments'); }, remove(m) { moments = moments.filter(x => x !== m); save('moments', moments); changed('moments'); } };

  // ---------- Choices ----------
  const defaults = { name: '', photo: null, theme: 'afterglow', accent: null, artwork: 'classic', timeline: 'classic', brightness: 55, blur: 60, motion: 'full', lyricStyle: 'immersive', lyricSize: 100, autoplay: true, private: false, online: true, genres: [] };
  let choices = { ...defaults, ...read('prefs', {}) };
  const prefs = { defaults, get: key => choices[key], set(key, value) { choices[key] = value; save('prefs', choices); changed('prefs'); }, reset() { choices = { ...defaults, name: choices.name, photo: choices.photo, genres: choices.genres }; save('prefs', choices); changed('prefs'); } };
  let searches = read('searches', []);
  const searched = { get all() { return searches; }, add(q) { q = q.trim(); if (q.length < 2) return; searches = [q, ...searches.filter(x => !same(x, q))].slice(0, 10); save('searches', searches); }, remove(q) { searches = q ? searches.filter(x => x !== q) : []; save('searches', searches); } };

  // What the search may lean on. It never leaves this device.
  const taste = () => ({ artists: [...new Set([...follows.list, ...topBy('artist').slice(0, 8).map(x => x[0]), ...likedFacts().slice(0, 12).map(t => t.artist)])], genres: [...new Set([...choices.genres, ...topBy('genre').slice(0, 3).map(x => x[0])])], songs: [...likes.keys()] });

  // ---------- Collections made from the music itself ----------
  function albums(list = pool) {
    const out = new Map(); for (const t of list) { if (!t.album) continue; const k = plain(t.artist) + '|' + plain(t.album); let a = out.get(k); if (!a) out.set(k, a = { kind: 'album', title: t.album, artist: t.artist, year: t.year, tracks: [], cover: t }); a.tracks.push(t); if (!a.cover.art && t.art) a.cover = t; a.year ||= t.year; }
    for (const a of out.values()) a.tracks.sort((x, y) => (x.trackNo || 999) - (y.trackNo || 999)); return [...out.values()];
  }
  function artists(list = pool) { const out = new Map(); for (const t of list) { const k = plain(t.artist); let a = out.get(k); if (!a) out.set(k, a = { kind: 'artist', name: t.artist, tracks: [], cover: t }); a.tracks.push(t); if (!a.cover.art && t.art) a.cover = t; } return [...out.values()]; }
  const byArtist = name => pool.filter(t => same(t.artist, name));
  const favoriteArtists = () => [...new Set([...follows.list, ...topBy('artist').slice(0, 10).map(x => x[0])])].map(name => artists(byArtist(name))[0]).filter(Boolean);

  // ---------- Mixes ----------
  const seeded = text => { let x = 2166136261; for (const c of text) x = Math.imul(x ^ c.charCodeAt(0), 16777619); x ^= x >>> 15; x = Math.imul(x, 2246822507); return ((x ^ x >>> 13) >>> 0) / 4294967296; };
  const has = mood => t => t.moods?.includes(mood);
  const MIXES = [
    { id: 'your-afterglow', title: 'Your Afterglow', line: 'What you love, with a few songs you have not met yet', scene: 0, pick: () => true, size: 30 },
    { id: 'midnight-drive', title: 'Midnight Drive', line: 'Empty roads and city lights', scene: 0, pick: has('drive') },
    { id: 'golden-hour', title: 'Golden Hour', line: 'The last warm light of the day', scene: 1, pick: has('golden') },
    { id: 'on-repeat', title: 'On Repeat', line: 'The songs you keep going back to', scene: null, from: rotation, min: 3 },
    { id: 'soft-focus', title: 'Soft Focus', line: 'Quiet enough to think', scene: 4, pick: has('focus') },
    { id: 'heartstrings', title: 'Heartstrings', line: 'For everything you did not say', scene: 5, pick: has('heart') },
    { id: 'yesterday', title: 'Yesterday', line: 'It sounds like a place you used to know', scene: 3, pick: has('nostalgia') },
    { id: 'main-character', title: 'Main Character', line: 'Walk a little slower. Someone is filming', scene: 1, pick: has('energy') },
    { id: 'late-night-in-cebu', title: 'Late Night in Cebu', line: 'Warm air, wet streets, one more song', scene: 3, pick: has('night') },
    { id: 'forgotten-favorites', title: 'Forgotten Favorites', line: 'You loved these. It has been a while', scene: 2, from: forgotten, min: 3 }
  ];
  function mix(id) {
    const m = MIXES.find(x => x.id === id); if (!m) return null; let tracks;
    if (m.from) tracks = m.from().slice(0, 30);
    else {
      const top = new Map(topBy('artist').slice(0, 8).map(([name], i) => [name, 1 - i / 10])), genres = new Map(topBy('genre').slice(0, 5).map(([name], i) => [name, .6 - i / 10])), chosen = prefs.get('genres'), day = today(), perArtist = new Map();
      const score = t => { const s = stats[t.id]; return seeded(day + id + t.id) * 1.3 + (liked(t) ? 1 : 0) + (follows.has(t.artist) ? .5 : 0) + (top.get(t.artist) || 0) + (genres.get(t.genre) || 0) + (chosen.includes(t.genre) ? .5 : 0) + Math.min(s?.plays || 0, 8) * .06 - Math.min(s?.skips || 0, 5) * .35; };
      tracks = pool.filter(m.pick).map(t => [t, score(t)]).sort((a, b) => b[1] - a[1]).map(x => x[0]).filter(t => { const n = perArtist.get(t.artist) || 0; perArtist.set(t.artist, n + 1); return n < 4; }).slice(0, m.size || 24);
      // No artist twice in a row where it can be avoided.
      for (let i = 1; i < tracks.length; i++) if (same(tracks[i].artist, tracks[i - 1].artist)) { const j = tracks.findIndex((t, k) => k > i && !same(t.artist, tracks[i - 1].artist)); if (j > 0) tracks.splice(i, 0, ...tracks.splice(j, 1)); }
    }
    return { ...m, kind: 'mix', tracks };
  }
  const mixes = () => MIXES.map(m => mix(m.id)).filter(m => m.tracks.length >= (m.min || 4));
  const similar = (track, n = 12) => { const not = new Set([track.id]); return pool.filter(t => !not.has(t.id)).map(t => [t, (same(t.artist, track.artist) ? 1.2 : 0) + (t.genre && t.genre === track.genre ? 1 : 0) + (t.moods || []).filter(m => track.moods?.includes(m)).length * .4 + (liked(t) ? .3 : 0) - (stats[t.id]?.skips || 0) * .2 + seeded(today() + track.id + t.id) * .5]).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]); };

  // ---------- Search in what is here, forgiving small typing mistakes ----------
  function far(a, b, max) { if (Math.abs(a.length - b.length) > max) return 9; let row = Array.from({ length: b.length + 1 }, (_, i) => i), older = null; for (let i = 1; i <= a.length; i++) { const next = [i]; let best = i; for (let j = 1; j <= b.length; j++) { let v = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); if (older && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, older[j - 2] + 1); next.push(v); best = Math.min(best, v); } if (best > max) return 9; older = row; row = next; } return row[b.length]; }
  function closeness(words, text) { const parts = fold(text).split(' '); let sum = 0; for (const w of words) { let best = 0; for (const p of parts) { if (p === w) best = 3; else if (p.startsWith(w)) best = Math.max(best, 2.4); else if (w.length > 2 && p.includes(w)) best = Math.max(best, 1.4); else if (w.length > 3 && best < 1.2) { const max = w.length > 7 ? 2 : 1; if (far(w, p, max) <= max || (p.length > w.length && far(w, p.slice(0, w.length), 1) <= 1)) best = Math.max(best, 1.2); } if (best === 3) break; } if (!best) return 0; sum += best; } return sum / words.length; }
  function find(query) {
    const words = fold(query).split(' ').filter(Boolean); if (!words.length) return { songs: [], artists: [], albums: [], videos: [], playlists: [] };
    const rank = (list, name, all, more = () => 0) => list.map(x => { const a = closeness(words, name(x)), b = all ? closeness(words, all(x)) : 0; return [x, a ? a + 1 + more(x) : b ? b + more(x) : 0]; }).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    const songs = rank(pool, t => t.title, t => `${t.title} ${t.artist} ${t.album || ''}`, t => (liked(t) ? .3 : 0) + Math.min(stats[t.id]?.plays || 0, 5) * .05);
    return { songs, artists: rank(artists(), a => a.name), albums: rank(albums(), a => a.title, a => `${a.title} ${a.artist}`), videos: songs.filter(t => t.video), playlists: [...rank(lists.all, p => p.name), ...rank(mixes(), m => m.title)] };
  }

  AG.me = { gather, get tracks() { return pool; }, own, byId, keep, liked, like, likedTracks, likedFacts, likedAll, taste, follows, saved, lists, recent, rotation, forgotten, unfinished, topBy, stats, clearHistory, get history() { return history; }, get days() { return days; }, memories, prefs, searched, albums, artists, byArtist, favoriteArtists, mix, mixes, similar, find, on: fn => handlers.add(fn), leave };
})();
