// The pages: home, search, library, artist, album, song, playlist, mix, profile and "Make it yours".
(() => {
  'use strict';
  const AG = window.AG, { ui, me, player, library } = AG, { h, icon, glyph, iconButton, cover, picture, press, toast, sheet, close, item, clock, count, plain, same, web } = ui, prefs = me.prefs;
  const enc = encodeURIComponent, go = path => AG.go(path), photo = i => i === 5 ? 'assets/flowers.webp' : `assets/${i}.webp`;
  const to = { artist: name => 'artist/' + enc(name), album: a => `album/${enc(a.artist)}/${enc(a.title)}`, song: t => `song/${enc(t.artist)}/${enc(t.title)}`, playlist: p => 'playlist/' + p.id, mix: m => 'mix/' + m.id };
  const isNow = t => !!player.current && player.current.id === t.id, year = d => /\d{4}/.exec(d || '')?.[0] || '';
  const known = new Map(), remember = t => { known.set(plain(t.artist) + '|' + plain(t.title), t); if (known.size > 300) known.delete(known.keys().next().value); return t; };
  let life = new AbortController(); // stops requests of a page that was left

  // ---------- What can be played ----------
  // AG.providers decides. What this device knows is answered at once, the rest is asked for a whole page in one go, after the list is on screen.
  const answers = new Map(), nameOf = t => plain(t.artist) + '|' + plain(t.title), playable = t => !t ? null : t.store ? t : AG.providers?.local(t) || answers.get(nameOf(t))?.track || null, settled = t => !!playable(t) || answers.has(nameOf(t)) || !AG.providers?.check;
  let asking = [], refresh = null;
  function learn(songs, fn, always = false) {
    const open = songs.filter(t => !settled(t)).slice(0, 80); if (!open.length || asking.push([open, fn, always]) > 1) return;
    setTimeout(async () => {
      const jobs = asking, { signal } = life, list = [...new Map(jobs.flatMap(j => j[0]).map(t => [nameOf(t), t])).values()]; asking = []; let r = [];
      try { r = await AG.providers.check(list, { signal }); } catch { /* the facts stay */ } if (signal.aborted) return;
      if (answers.size > 1500) answers.clear(); list.forEach((t, i) => answers.set(nameOf(t), r[i] || { playable: false, track: null })); for (const [l, f, all] of jobs) if (all || l.some(playable)) f();
    });
  }
  // A folder that is being read reports again and again. The page follows at its own pace.
  let changed = 0; AG.providers?.on?.('change', () => { if (changed) return; const busy = AG.providers.list().some(x => x.folders?.some(f => f.busy)); changed = setTimeout(() => { changed = 0; answers.clear(); refresh ? refresh() : AG.render?.(); }, busy && !location.hash.startsWith('#/settings') ? 2500 : 300); });
  const once = list => { const have = new Set(); return list.filter(t => { const id = playable(t)?.id; return !id || !have.has(id) && have.add(id); }); }; // the same recording is listed one time

  // A folder of the listener, chosen from a click. Songs that fit turn playable by themselves when it has been read.
  const folder = () => AG.providers?.list?.().find(x => x.id === 'folder');
  async function connect(id, values) { try { if (await AG.providers.connect(id, values)) toast('Connected. Songs that fit will play as soon as they are read.'); } catch (e) { toast(e?.message || 'That could not be connected.'); } }
  const folderButton = () => folder() ? h('button.btn', { onclick: () => connect('folder') }, 'Connect a folder') : null, ownFile = (cls = '.solid') => h('button.btn' + cls, { onclick: () => AG.addMusic() }, 'Add your own file');

  // ---------- Playing ----------
  function play(list, start = 0, from = '') { const t = list[start]; if (!t) return; AG.from = from; player.play(t, list); }
  function shuffled(list, from = '') { if (!list.length) return; AG.from = from; player.setShuffle(true); player.play(list[Math.floor(Math.random() * list.length)], list); }
  const toggleOr = (t, list, from) => isNow(t) ? player.toggle() : play(list, list.indexOf(t), from);
  const inList = list => list.some(isNow);
  function playButton(list, from, cls = '') {
    const el = h('button.play' + cls, { onclick: e => { e.stopPropagation(); e.preventDefault(); if (inList(list)) player.toggle(); else play(list, 0, from); } });
    el.sync = () => { const on = inList(list) && player.playing; ui.setIcon(el, on ? 'pause' : 'play', (on ? 'Pause ' : 'Play ') + (from || list[0]?.title || '')); }; el.sync(); el.classList.add('syncs'); return el;
  }
  const bars = () => { const el = h('span.eq', { 'aria-hidden': 'true' }); el.innerHTML = '<i></i><i></i><i></i>'; return el; };
  const heart = track => { const el = iconButton('heart', 'Favorite', () => { const on = me.like(track); toast(on ? 'Added to your favorites' : 'Removed from your favorites'); }, '.heart'); el.sync = () => { const on = me.liked(track); press(el, on); el.setAttribute('aria-label', (on ? 'Remove from favorites: ' : 'Add to favorites: ') + track.title); }; el.classList.add('syncs'); el.sync(); return el; };

  // ---------- Building blocks ----------
  const link = (text, path, cls = '') => h('a' + cls, { href: '#/' + path }, text);
  function shelf(title, content, { more, note, cls = '' } = {}) { return h('section.shelf' + cls, { 'aria-label': title }, h('div.shelf-head', {}, h('h2', {}, title), note ? h('p', {}, note) : null, more || null), content); }
  const strip = (cls, ...children) => h('div.strip.' + cls, { tabIndex: -1 }, children);
  function row(track, list, { n, rank, from = '', album = true, extra } = {}) {
    if (!track.store) return factRow(track);
    const main = h('button.row-main', { 'aria-label': `Play ${track.title} by ${track.artist}`, onclick: () => toggleOr(track, list, from) }, n ? h('span.num', { 'aria-hidden': 'true' }, String(n)) : h('span.thumb', {}, cover(track), h('i.go', {}, glyph('play'))), h('span.names', {}, h('b', {}, track.title), h('small', {}, track.artist + (rank ? ` · No. ${rank} today` : ''))));
    const el = h('div.row.syncs', {}, main, album ? h('span.of', {}, track.album ? link(track.album, to.album({ artist: track.artist, title: track.album })) : '') : null, extra || heart(track), h('span.time', {}, track.duration ? clock(track.duration) : ''), iconButton('more', `Options for ${track.title}`, () => options(track), '.more'));
    el.sync = () => { const on = isNow(track); el.classList.toggle('current', on); const has = main.querySelector('.eq'); if (on && !has) (main.querySelector('.thumb') || main.firstChild).append(bars()); else if (!on) has?.remove(); }; el.sync();
    el.oncontextmenu = e => { e.preventDefault(); options(track); }; return el;
  }
  // A song without a recording that may be played here: information only. It opens its own page.
  function factRow(t, { rank, n, album = true, extra } = {}) {
    remember(t); const el = h('div.row.fact', {}, h('a.row-main', { href: '#/' + to.song(t), 'aria-label': `${t.title} by ${t.artist}, information only` }, n ? h('span.num', { 'aria-hidden': 'true' }, String(n)) : null, h('span.thumb', {}, cover({ ...t, kind: 'song' })), h('span.names', {}, h('b', {}, t.title), h('small', {}, t.artist + (rank ? ` · No. ${rank} today` : '')))), album ? h('span.of', {}, t.album ? link(t.album.replace(/ - (Single|EP)$/, ''), to.album({ artist: t.artist, title: t.album.replace(/ - (Single|EP)$/, '') })) : '') : null, h('span.only', { title: 'There is no recording of this song to play here' }, 'Info only'), extra || (t.id ? heart(t) : null), h('span.time', {}, t.durationMs ? clock(t.durationMs / 1000) : ''), t.id ? iconButton('more', `Options for ${t.title}`, () => options(t), '.more') : null);
    if (t.id) el.oncontextmenu = e => { e.preventDefault(); options(t); }; return el;
  }
  const rows = (list, from, more = {}) => h('div.rows', {}, list.map((t, i) => row(t, list, { from, ...more, ...(more.numbered && { n: i + 1 }) })));
  function tile({ title, sub, href, track, list, from, round, img }) {
    const pic = h('span.pic' + (round ? '.round' : ''), {}, img || cover(track));
    return h('div.tile', {}, h('a', { href: '#/' + href }, pic, h('b', {}, title), sub ? h('small', {}, sub) : null), list?.length ? playButton(list, from || title, '.over') : null);
  }
  const albumTile = a => tile({ title: a.title, sub: a.artist, href: to.album(a), track: a.cover, list: a.tracks });
  const portrait = (name, t) => t?.art || t?.artwork ? cover(t) : h('span.initial', { style: `background:${ui.inkOf(name)}`, 'aria-hidden': 'true' }, name[0].toUpperCase());
  const artistTile = a => tile({ title: a.name, href: to.artist(a.name), img: portrait(a.name, a.cover), round: true });
  const songTile = (t, list, from) => h('div.tile', {}, h('button', { 'aria-label': `Play ${t.title} by ${t.artist}`, onclick: () => toggleOr(t, list, from) }, h('span.pic', {}, cover(t)), h('b', {}, t.title), h('small', {}, t.artist)));
  // Every mix has its own face, drawn from one photograph and its name.
  function mixCover(m, big = false) {
    const el = h('span.mix.mix-' + m.id + (big ? '.big' : ''), { 'aria-hidden': 'true' }, m.scene === null ? cover(m.tracks[0]) : h('img', { src: photo(m.scene), alt: '', loading: 'lazy', draggable: false }), h('span', {}, m.title.split(' ').map(w => h('i', {}, w + ' ')))); return el;
  }
  const mixTile = m => h('div.tile.poster', {}, h('a', { href: '#/' + to.mix(m), 'aria-label': m.title }, mixCover(m), h('small', {}, m.line)), playButton(m.tracks, m.title, '.over'));
  function playlistCover(p) {
    if (p.art) return h('img.art', { src: p.art, alt: '' }); const pic = x => x.art || x.artwork, t = [...me.lists.tracks(p), ...me.lists.facts(p)].filter(pic), different = t.filter((x, i) => t.findIndex(y => pic(y) === pic(x)) === i);
    if (different.length >= 4) return h('span.four', {}, different.slice(0, 4).map(x => cover(x))); if (t[0]) return cover(t[0]); return h('img.art', { src: ui.sleeve(p.name), alt: '' });
  }
  const playlistTile = p => tile({ title: p.name, sub: count(me.lists.size(p), 'song'), href: to.playlist(p), img: playlistCover(p), list: me.lists.tracks(p) });
  const seen = new IntersectionObserver(list => { for (const e of list) if (e.isIntersecting) { seen.unobserve(e.target); e.target.show?.(); } }, { rootMargin: '150px' });
  const waiting = (n, cls = 'rows') => h('div.skeleton.' + cls, { 'aria-hidden': 'true' }, Array.from({ length: n }, () => h('i')));
  const empty = (title, text, ...actions) => h('div.empty', {}, h('h2', {}, title), h('p', {}, text), actions.length ? h('div.actions', {}, actions) : null);

  // ---------- Song options ----------
  function options(track) {
    if (!track) return; const mine = track.store === 'browser', real = playable(track), here = !!real, now = isNow(track), then = fn => () => { close(); fn(); };
    const who = document.createDocumentFragment(); who.append(cover(track), h('div', {}, h('b', {}, track.title), h('small', {}, [track.artist, track.album].filter(Boolean).join(' · '))));
    sheet(who,
      item('heart', me.liked(track) ? 'Remove from favorites' : 'Add to favorites', then(() => { toast(me.like(track) ? 'Added to your favorites' : 'Removed from your favorites'); })),
      item('plus', 'Add to a playlist', () => pickPlaylist(track)),
      here && !now && item('next', 'Play next', then(() => { player.playNext(me.keep(real)); toast('Plays next'); })), here && !now && item('queue', 'Add to queue', then(() => { player.add(me.keep(real)); toast('Added to the queue'); })),
      now && item('mark', 'Save this moment', then(() => { me.memories.add(track, player.songTime); toast(`Saved ${clock(player.songTime)} to your moments`, 'View', () => go('library/moments')); })),
      now && item('type', 'Lyrics and timing', () => AG.now.lyricSheet()), now && item('moon', 'Sleep timer', () => sleepSheet()),
      item('person', 'Go to artist', then(() => go(to.artist(track.artist)))), track.album && item('album', 'Go to album', then(() => go(to.album({ artist: track.artist, title: track.album })))),
      mine && item('pen', 'Edit details', () => edit(track)), !here && item('disc', 'Add your own file', () => AG.addMusic()), item('info', 'Song credits', () => credits(track)));
  }
  function credits(t) {
    const out = (text, url) => web(url) ? h('a', { href: web(url), target: '_blank', rel: 'noopener noreferrer' }, text) : text;
    const facts = [['Song', t.title], ['Artist', t.artist], ['Album', t.album], ['Year', t.year || year(t.releaseDate)], ['Genre', t.genre], ['Licence', t.licence && out(t.licence.name, t.licence.url)], ['Shared by', t.source && out(t.source.name, t.source.url)], ['Recording', t.store === 'demo' ? 'An Afterglow original' : t.store === 'open' || !t.store ? null : 'From your own files']].filter(x => x[1]);
    sheet('Song credits', h('dl.facts', {}, facts.map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, b)))), t.licence ? h('p.quietly', {}, 'The artist shares this recording under an open licence, so it can be played here free of charge.') : null);
  }
  function pickPlaylist(track) {
    const list = me.lists.all, add = p => { const fresh = me.lists.add(p, track); close(); toast(fresh ? `Added to ${p.name}` : `Already in ${p.name}`); };
    sheet('Add to a playlist', h('button.item', { onclick: () => newPlaylist([track]) }, glyph('plus'), h('span', {}, 'New playlist')), list.map(p => h('button.item.with-art', { onclick: () => add(p) }, playlistCover(p), h('span', {}, p.name, h('small', {}, count(me.lists.size(p), 'song'))))));
  }
  function newPlaylist(tracks = []) {
    const field = h('input.field', { type: 'text', maxLength: 80, placeholder: 'Give it a name', 'aria-label': 'Playlist name' });
    sheet('New playlist', h('form', { onsubmit: e => { e.preventDefault(); const p = me.lists.create(field.value, tracks); close(); if (tracks.length) toast(`Added to ${p.name}`, 'View', () => go(to.playlist(p))); else go(to.playlist(p)); } }, field, h('div.actions', {}, h('button.btn', { onclick: close }, 'Cancel'), h('button.btn.solid', { type: 'submit' }, 'Create')))); field.focus();
  }
  function pickFile(accept, done, multiple = false) { const f = h('input', { type: 'file', accept, multiple, hidden: true, onchange: () => { f.remove(); if (f.files.length) done(multiple ? [...f.files] : f.files[0]); } }); document.body.append(f); f.click(); }
  // A picture from the listener's device, made small enough to remember.
  async function smallPicture(file, size = 480) { const url = URL.createObjectURL(file); try { const img = new Image(); img.src = url; await img.decode(); const side = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas'); c.width = c.height = Math.min(size, side); c.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, c.width, c.width); return c.toDataURL('image/webp', .82); } finally { URL.revokeObjectURL(url); } }
  const choosePicture = done => pickFile('image/*', async file => { try { done(await smallPicture(file)); } catch { toast('That picture could not be opened.'); } });
  function edit(t) {
    const field = (label, key, type = 'text') => { const el = h('input.field', { type, value: t[key] ?? '', maxLength: 200 }); el.key = key; return h('label', {}, h('span', {}, label), el); }, form = h('form.stack', {}, field('Title', 'title'), field('Artist', 'artist'), field('Album', 'album'), field('Year', 'year', 'number'));
    const put = (label, kind, accept) => h('button.btn', { onclick: () => pickFile(accept, async file => { try { if (kind === 'lines') { const lines = AG.lyrics.parse(await file.text()); if (!lines.length) return toast('That file has no timed lines.'); await library.save({ ...t, lines }); } else await library.save(t, { [kind]: file }); toast('Saved'); edit(t); } catch (e) { toast(e.message); } }) }, label);
    form.append(h('div.actions.wrap', {}, put(t.art ? 'Change artwork' : 'Add artwork', 'art', 'image/*'), put(t.lines ? 'Change lyrics' : 'Add lyrics', 'lines', '.lrc,.txt')), h('div.actions', {}, h('button.btn.warn', { onclick: async () => { if (await ui.confirm('Remove this song?', `“${t.title}” will be removed from this browser. Your original file is not touched.`, 'Remove')) { await library.remove(t.id); toast('Removed'); if (location.hash.includes('song')) go('library'); } } }, 'Remove song'), h('button.btn.solid', { type: 'submit' }, 'Save')));
    form.onsubmit = async e => { e.preventDefault(); const data = { ...t }; for (const el of form.querySelectorAll('input')) data[el.key] = el.type === 'number' ? +el.value || null : el.value.trim() || null; try { await library.save(data); close(); toast('Saved'); } catch (x) { toast(x.message); } };
    sheet('Edit details', form);
  }
  function sleepSheet() { const s = AG.sleep, pick = v => () => { s.set(v); close(); toast(v === 'end' ? 'Stops after this song' : v ? `Stops in ${v} minutes` : 'Sleep timer off'); }; sheet('Sleep timer', s.on ? h('p.quietly', {}, s.text()) : null, [15, 30, 45, 60].map(m => item('clock', `${m} minutes`, pick(m))), item('disc', 'End of this song', pick('end')), s.on ? item('x', 'Turn off', pick(null)) : null); }

  // ---------- Home ----------
  function hello() { const x = new Date().getHours(), name = prefs.get('name'); return (x < 5 ? 'Still up' : x < 12 ? 'Good morning' : x < 18 ? 'Good afternoon' : 'Good evening') + (name ? ', ' + name : '') + (x < 5 ? '?' : ''); }
  let turning = 0;
  function hero(m) {
    // The photographs follow the songs that come first, so the picture always belongs to the music.
    const shots = m.tracks.filter(t => t.store === 'demo').slice(0, 4), first = shots.length ? shots : m.tracks.slice(0, 1), pics = first.map((t, i) => h('img' + (i ? '' : '.on'), { alt: '', ...(i ? { loading: 'lazy' } : { fetchPriority: 'high' }) })); let at = 0;
    first.forEach((t, i) => t.store === 'demo' ? pics[i].src = photo(t.scene) : ui.artUrl(t).then(u => pics[i].src = u));
    const feature = h('div.feature'), names = [...new Set(m.tracks.slice(0, 8).map(t => t.artist))].slice(0, 3);
    const draw = () => { const t = first[at]; feature.replaceChildren(h('button.feature-main', { 'aria-label': `Play ${t.title} by ${t.artist}`, onclick: () => toggleOr(t, m.tracks, m.title) }, cover(t), h('span', {}, h('b', {}, t.title), h('small', {}, t.artist))), heart(t)); }; draw();
    clearInterval(turning); if (first.length > 1) turning = setInterval(() => { if (ui.calm() || document.hidden || !feature.isConnected || feature.matches(':hover,:focus-within')) return; pics[at].classList.remove('on'); at = (at + 1) % first.length; pics[at].classList.add('on'); feature.classList.add('turn'); setTimeout(() => { draw(); feature.classList.remove('turn'); }, 450); }, 11000);
    return h('section.hero', { 'aria-label': m.title }, h('div.hero-pics', {}, pics), h('div.hero-text', {}, h('h1', {}, link(m.title, to.mix(m))), h('p', {}, names.join(', ') + ' and more'), h('div.hero-actions', {}, playButton(m.tracks, m.title, '.wide'), iconButton('shuffle', 'Shuffle', () => shuffled(m.tracks, m.title), '.ring'))), feature);
  }
  function resume({ track, time, of }) { return h('div.resume', {}, h('button', { 'aria-label': `Continue ${track.title} at ${clock(time)}`, onclick: () => { AG.from = 'Continue listening'; const list = [track, ...me.similar(track, 15)]; player.play(track, list, time); } }, cover(track), h('span.names', {}, h('b', {}, track.title), h('small', {}, `${track.artist} · ${clock(of - time)} left`)), h('i.done', { style: `--at:${Math.min(1, time / of)}` }))); }
  function home() {
    const mixes = me.mixes(), lead = mixes[0], hour = new Date().getHours(), page = h('div.page.home'), late = hour >= 21 || hour < 5, all = me.tracks; if (!lead) { page.append(empty('It is quiet in here', 'Add a few songs of your own to begin.', h('button.btn.solid', { onclick: AG.addMusic }, 'Add music'))); return page; }
    page.append(hero(lead)); const add = (list, min, make) => { if (list.length >= min) page.append(make(list)); };
    const listenedTo = new Set(me.recent(400).map(t => t.id)), fresh = me.similar({ id: '', artist: me.topBy('artist')[0]?.[0] || '', genre: me.topBy('genre')[0]?.[0], moods: [] }, all.length).filter(t => !listenedTo.has(t.id) && t.store === 'open'), first = [], artists = new Set(); for (const t of fresh) if (!artists.has(plain(t.artist))) { artists.add(plain(t.artist)); first.push(t); }
    add(me.unfinished().filter(x => !isNow(x.track)).slice(0, 3), 1, l => shelf('Continue listening', h('div.resumes', {}, l.map(resume))));
    add(me.rotation().slice(0, 8), 4, l => shelf('Your rotation', h('div.two', {}, rows(l, 'Your rotation', { album: false }))));
    add(mixes.slice(1), 2, l => shelf('Made for you', strip('posters', l.map(mixTile))));
    add(me.recent(12), 3, l => shelf('Recently played', strip('small', l.map(t => songTile(t, l, 'Recently played')))));
    add(me.favoriteArtists().slice(0, 10), 2, l => shelf('Favorite artists', strip('people', l.map(artistTile))));
    add(first.slice(0, 5), 5, l => shelf('Discover something new', h('div.discover', {}, h('div.discover-lead', {}, h('a', { href: '#/' + to.artist(l[0].artist) }, cover(l[0])), h('div', {}, h('small', {}, l[0].genre || ''), h('h3', {}, l[0].title), h('p', {}, link(l[0].artist, to.artist(l[0].artist))), playButton([l[0], ...l.slice(1)], 'Discover something new', '.wide.light'))), rows(l.slice(1), 'Discover something new', { album: false }))));
    const albums = me.albums().filter(a => a.tracks.length > 2).sort((a, b) => order(a.title) - order(b.title)); add(albums.slice(0, 12), 3, l => shelf('Albums for tonight', strip('covers', l.map(albumTile)), { more: link('See all', 'library/albums', '.see') }));
    add(me.forgotten().slice(0, 8), 3, l => shelf('Forgotten favorites', strip('small', l.map(t => songTile(t, l, 'Forgotten favorites')))));
    const night = me.mix('late-night-in-cebu'); if (night.tracks.length > 4) { const l = night.tracks.slice(0, 6), band = h('section.band', { 'aria-label': 'Late-night listening' }, h('img', { src: photo(late ? 4 : 2), alt: '', loading: 'lazy' }), h('div', {}, h('h2', {}, 'Late-night listening'), h('p', {}, late ? 'The city is asleep. Keep it low.' : 'Save these for after dark.'), playButton(night.tracks, 'Late-night listening', '.wide.light')), rows(l, 'Late-night listening', { album: false })); page.append(band); }
    return page;
  }
  const day = new Date().toDateString(), order = text => { let x = 7; for (const c of day + text) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x; };

  // ---------- Search ----------
  const MOODS = [['Night drive', 'drive', 0], ['Golden hour', 'golden', 1], ['Focus', 'focus', 4], ['Heart', 'heart', 5], ['Nostalgia', 'nostalgia', 3], ['After midnight', 'night', 2]], FILTERS = [['all', 'All'], ['songs', 'Songs'], ['artists', 'Artists'], ['albums', 'Albums']];
  let filter = 'all';
  // One page for a song, an artist or an album. AG.find decides what was meant and in which order it is shown.
  const SORTS = [['relevant', 'Most relevant'], ['popular', 'Most popular now'], ['newest', 'Recently released'], ['artist', 'Artist'], ['az', 'Alphabetical']]; let sortBy = 'relevant', onlyPlays = ui.read('playable', false) === true, last = { q: '', found: null };
  function search(path) {
    let q = ''; try { q = decodeURIComponent(path[0] || '').slice(0, 120); } catch { /* a broken link */ }
    const field = h('input', { type: 'search', value: q, placeholder: 'What do you want to hear?', 'aria-label': 'Search songs, artists and albums', autocomplete: 'off', maxLength: 120, spellcheck: false }), clear = iconButton('x', 'Clear search', () => { field.value = ''; field.oninput(); field.focus(); }, '.clear'), body = h('div.results'), status = h('p.sr', { role: 'status' });
    const chips = h('div.chips', { role: 'group', 'aria-label': 'Show' }), playing = h('button.playing-only', { onclick: () => { onlyPlays = !onlyPlays; ui.save('playable', onlyPlays); draw(); } }, h('i', { 'aria-hidden': 'true' }), 'Playable only'), sorter = h('select.sort', { 'aria-label': 'Sort songs', onchange: () => { sortBy = sorter.value; draw(); } }), bar = h('div.search-bar', {}, chips, h('div.search-tools', {}, playing, sorter)), hints = h('div.hints', { role: 'group', 'aria-label': 'Suggestions' });
    let run = 0, timer, stop, state = 'idle', found = last.q === q ? last.found : null, all = false;
    async function ask(query) {
      const mine = ++run; stop?.abort(); stop = new AbortController(); const { signal } = stop, here = me.find(query).songs, taste = me.taste(), gone = () => mine !== run; life.signal.addEventListener('abort', () => stop.abort(), { once: true });
      const show = (r, how = 'done') => { if (gone()) return; found = r; last = { q: query, found: r }; state = how; draw(); }; if (state !== 'early' && (!last.found || last.q !== query)) { state = 'loading'; draw(); }
      if (!prefs.get('online')) return show(AG.find.arrange(query, { library: here, taste }));
      const ways = [AG.open?.search(query, { signal, limit: 20 }), AG.providers?.search?.(query, { signal, limit: 20 })].map(x => Promise.resolve(x).then(l => l || [], () => [])), open = Promise.all(ways).then(l => [...new Map(l.flat().map(t => [t.id, t])).values()]);
      try {
        const first = await AG.find.explore(query, { signal, library: here, taste, onFirst: r => show(r, 'early') }); show(first);
        // Free recordings answer more slowly. They join the list without asking for the rest again.
        const have = new Set(here.map(t => t.id)), more = (await open).filter(t => !have.has(t.id)); if (more.length && !gone()) show(await AG.find.explore(query, { signal, library: [...here, ...more], taste }));
      } catch (e) { if (gone() || signal.aborted) return; const more = await open; show(AG.find.arrange(query, { library: [...here, ...more.filter(t => !here.some(x => x.id === t.id))], taste }), 'failed'); }
    }
    function suggest() {
      const text = field.value.trim(), list = text ? AG.find.complete(text, { recent: me.searched.all, tracks: me.tracks, limit: 6 }) : []; hints.hidden = !list.length;
      hints.replaceChildren(...list.map(s => h('button', { onclick: () => { field.value = s.text; field.oninput(null, true); field.focus(); } }, glyph({ recent: 'clock', artist: 'person', album: 'album', song: 'search' }[s.kind]), s.text)));
    }
    function draw() {
      const query = field.value.trim(); clear.hidden = !query; bar.hidden = !query; if (!query) { hints.hidden = true; return body.replaceChildren(...idle(field)); }
      chips.replaceChildren(...FILTERS.map(([id, name]) => { const b = h('button', { onclick: () => { filter = id; draw(); } }, name); press(b, filter === id); return b; })); press(playing, onlyPlays);
      const busy = state === 'loading'; body.setAttribute('aria-busy', String(busy)); if (!found) { sorter.hidden = true; body.replaceChildren(waiting(6)); status.textContent = 'Searching'; return; }
      const whole = found, f = onlyPlays ? playableOnly(found, draw) : found, ranked = f.ranks.size > 0, how = sortBy === 'popular' && !ranked ? 'relevant' : sortBy; sorter.replaceChildren(...SORTS.filter(s => s[0] !== 'popular' || ranked).map(([v, t]) => new Option(t, v, false, v === how))); sorter.hidden = !['all', 'songs'].includes(filter) || f.songs.length + (f.star?.songs.length || 0) < 2;
      const top = f.top, lead = top?.kind === 'song' ? top.song : null, order1 = l => how === 'relevant' ? AG.find.playableFirst(l, playable, query, lead) : l, songs = once(order1(AG.find.sort(lead ? [lead, ...f.songs.filter(t => t !== lead)] : f.songs, how, f))), page = [], from = `Results for ${query}`, wants = x => filter === 'all' || filter === x, here = me.find(query);
      const star = f.star, popular = star ? once(order1(AG.find.sort(star.songs, how, f))) : [], put = (list, more) => songRows(list, from, { found: f, ...more }); for (const a of f.albums) known.set(plain(a.artist) + '|album:' + plain(a.title), { ...a, album: a.title, albumId: '' });
      if (f.corrected && f.top) page.push(h('p.meant', {}, 'Showing results for ', h('b', {}, f.corrected)));
      const asked = whole.top?.kind === 'song' ? whole.top.song : null; if (onlyPlays && lead && asked && asked !== lead && !playable(asked) && settled(asked) && (!same(asked.title, lead.title) || whole.top.rank || f.intent === 'song and artist')) { remember(asked); page.push(h('p.meant', {}, link(`“${asked.title}” by ${asked.artist}`, to.song(asked)), ' cannot be played here. These other recordings have your words in their names.')); }
      const favorites = () => star && popular.length ? shelf(`Popular songs by ${star.name}`, h('div', {}, put(all ? popular : popular.slice(0, 5), { album: !!lead }), popular.length > 5 ? h('button.see.all', { onclick: () => { all = !all; draw(); } }, all ? 'Show fewer' : `Show all ${popular.length}`) : null), { note: !onlyPlays && popular.some(playable) && !popular.every(playable) ? 'Songs that play here come first.' : null }) : null;
      if (filter === 'all') {
        if (top) { const rest = songs.filter(t => t !== lead && !(lead && playable(t) && playable(t) === playable(lead))), byStar = !lead && popular.length; page.push(h('div.top', {}, topResult(top, f, draw), byStar ? favorites() : rest.length ? shelf('Songs', put(rest.slice(0, 5), { album: false })) : null)); if (byStar) { if (songs.length) page.push(shelf('Songs', put(songs.slice(0, 5)))); } else if (rest.length > 5) page.push(shelf('More songs', h('div.two', {}, put(rest.slice(5, 11), { album: false })))); }
        if (f.artists.length > (lead ? 0 : 1)) page.push(shelf('Artists', strip('people', f.artists.slice(0, 10).map(artistTile)))); if (lead) page.push(favorites());
        if (f.albums.length) page.push(shelf('Albums', strip('covers', f.albums.slice(0, 12).map(recordTile)), { more: f.albums.length > 6 ? h('button.see', { onclick: () => { filter = 'albums'; draw(); } }, 'See all') : null }));
        if (here.playlists.length) page.push(shelf('Playlists', h('div.grid', {}, here.playlists.slice(0, 4).map(p => p.kind === 'mix' ? mixTile(p) : playlistTile(p)))));
        const mood = lead || star?.songs[0], other = mood ? near(mood, 6) : null, list = (other?.list || []).filter(t => !songs.includes(t)); if (list.length > 3) page.push(shelf(other.alike ? 'Similar songs that play in full' : 'Other songs that play in full', h('div.two', {}, rows(list, 'Songs that play in full', { album: false }))));
      }
      if (filter === 'songs') { const list = once(AG.find.sort([...f.songs, ...(star?.songs || []).filter(t => !f.songs.includes(t))], how, f)); if (list.length) page.push(shelf('Songs', put(list))); }
      if (filter === 'artists' && f.artists.length) page.push(shelf('Artists', h('div.grid.people', {}, f.artists.map(artistTile))));
      if (filter === 'albums' && f.albums.length) page.push(shelf('Albums', h('div.grid', {}, f.albums.map(recordTile))));
      if (onlyPlays && !f.songs.length && !f.star?.songs.length && !['artists', 'albums'].includes(filter) || onlyPlays && !page.some(Boolean)) {
        page.length = 0; const n = new Set([...whole.songs, ...(whole.star?.songs || [])]).size; page.push(f.checking || busy || state === 'early' ? waiting(4) : empty(`Nothing playable for “${query}”`, n ? `${count(n, 'song')} found, but only with ${n === 1 ? 'its' : 'their'} details: there is no recording here that may be played. Your own files play in full.` : 'No song with these words was found.', ownFile(), folderButton(), h('button.btn', { onclick: () => playing.click() }, 'Show everything')));
      }
      if (state === 'failed') page.unshift(h('p.meant', { role: 'status' }, 'The wider search is resting, so this is only what is already here. ', h('button', { onclick: () => ask(query) }, 'Try again')));
      if (!page.some(x => x && !x.matches?.('.meant'))) page.push(state === 'failed' ? '' : empty(`Nothing for “${query}”`, filter === 'all' ? 'Check the spelling, or try the name of the artist.' : 'Try another filter.'));
      body.replaceChildren(...page.filter(Boolean)); if (!onlyPlays) learn([...f.songs, ...(star?.songs || [])], draw); status.textContent = busy || state === 'early' ? 'Searching' : (onlyPlays ? 'Playable only: ' : '') + `${count(f.songs.length, 'song')}, ${count(f.artists.length, 'artist')}, ${count(f.albums.length, 'album')}`;
    }
    // Waits for a pause in typing, unless the answer is already on this device.
    field.oninput = (e, now) => {
      const query = field.value.trim(); AG.replace('search' + (query ? '/' + enc(query) : '')); clearTimeout(timer); stop?.abort(); run++; all = false; suggest();
      const enough = query.length > 1 || /[^\x00-\u024f]/.test(query), known = enough && !AG.quick.hasSearch(query) ? AG.find.glance(query, { library: me.find(query).songs, taste: me.taste() }) : null; if (!query) { filter = 'all'; sortBy = 'relevant'; found = null; } if (known) found = known;
      state = known ? 'early' : enough ? 'loading' : 'idle'; draw(); if (enough) timer = setTimeout(ask, now || AG.quick.hasSearch(query) ? 0 : 260, query);
    };
    const step = (list, from, by) => { const next = list[list.indexOf(from) + by]; next ? next.focus() : by < 0 && field.focus(); }, first = () => body.querySelector('button,a')?.focus();
    field.onkeydown = e => { if (e.key === 'ArrowDown') { e.preventDefault(); hints.hidden ? first() : hints.firstChild.focus(); } if (e.key === 'Enter') { me.searched.add(field.value); clearTimeout(timer); if (['loading', 'early'].includes(state) && field.value.trim()) ask(field.value.trim()); field.blur(); } if (e.key === 'Escape' && field.value) { e.stopPropagation(); clear.click(); } };
    hints.onkeydown = e => { const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!by && !['ArrowDown', 'ArrowUp', 'Escape'].includes(e.key)) return; e.preventDefault(); e.stopPropagation(); by ? step([...hints.children], document.activeElement, by) : e.key === 'ArrowDown' ? first() : field.focus(); };
    body.addEventListener('click', e => { if (field.value.trim() && e.target.closest('a,button')) me.searched.add(found?.corrected || field.value); });
    body.addEventListener('keydown', e => { if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return; const list = [...body.querySelectorAll('.row-main,.top-result h2 a,.tile a')], i = list.indexOf(document.activeElement); if (i < 0) return; e.preventDefault(); e.stopPropagation(); const next = list[i + (e.key === 'ArrowDown' ? 1 : -1)]; next ? next.focus() : e.key === 'ArrowUp' && field.focus(); });
    const page = h('div.page.search', {}, h('h1.sr', {}, 'Search'), h('div.search-field', {}, glyph('search'), field, clear), hints, bar, status, body); hints.hidden = true; draw(); if (q) ask(q); if (prefs.get('online')) AG.find.charts();
    page.ready = () => { if (!ui.phone.matches || AG.typed) field.focus({ preventScroll: true }); AG.typed = false; }; page.sync = () => { if (!field.value.trim()) draw(); }; refresh = draw; return page;
  }
  // The same answer with nothing but recordings that can be played. Everything is asked for in one batch.
  function playableOnly(f, again) {
    const every = [...f.songs, ...(f.star?.songs || [])], songs = f.songs.filter(playable), popular = (f.star?.songs || []).filter(playable), open = every.some(t => !settled(t)); if (open) learn(every, again, true);
    const names = new Set([...songs, ...popular].map(t => plain(playable(t).artist))), artists = f.artists.filter(a => names.has(plain(a.name)) || me.byArtist(a.name).length), star = popular.length ? { ...f.star, songs: popular } : null, person = f.top?.kind === 'artist' && star && plain(star.name) === plain(f.top.name) ? f.top : null, song = f.top?.kind === 'song' && playable(f.top.song) ? f.top.song : songs[0];
    return { ...f, songs, star, artists, albums: f.albums.map(a => me.albums().find(x => same(x.title, a.title) && same(x.artist, a.artist))).filter(Boolean), top: person || (song ? { kind: 'song', song, rank: f.ranks.get(song) || null } : null), corrected: songs.length || star ? f.corrected : null, checking: open };
  }
  const GENRE = { 'R&B/Soul': 'R&B', 'Hip-Hop/Rap': 'Trip-hop', Pop: 'Synth-pop', 'Singer/Songwriter': 'Indie folk' };
  // Songs that play here and songs that are information only, in one list. The player only ever gets the first kind.
  function songRows(list, from, { found, extra, ...more } = {}) {
    const here = [], box = h('div.rows'), make = (t, i) => { const track = playable(t), opts = { rank: found?.ranks.get(t), ...more, extra: extra?.(t), ...(more.numbered && { n: i + 1 }) }; return track ? row(track, here, { from, ...opts }) : factRow(t, opts); }, gather = () => here.splice(0, here.length, ...list.map(playable).filter(Boolean));
    gather(); box.append(...list.map(make)); learn(list, () => { gather(); list.forEach((t, i) => { const old = box.children[i]; if (old?.matches('.fact') && playable(t)) old.replaceWith(make(t, i)); }); }); return box;
  }
  const recordTile = a => tile({ title: a.title, sub: [a.artist, year(a.releaseDate) || a.year].filter(Boolean).join(' · '), href: to.album(a), track: { ...a, kind: 'album', album: a.title, artwork: a.artwork || a.cover?.artwork }, list: a.tracks });
  // The only listening figure shown: the place in Apple Music's daily list of a country.
  const placeOf = (rank, found) => { let where = found?.chart?.country || ''; try { where = new Intl.DisplayNames(['en'], { type: 'region' }).of(where); } catch { /* keep the letters */ } return h('span.badge', { title: 'From Apple Music’s daily list of the most played songs' }, `No. ${rank} today${where ? ' in ' + (/^(Philippines|United|Netherlands)/.test(where) ? 'the ' : '') + where : ''}`); };
  function topResult(top, found, again) {
    const person = top.kind === 'artist', t = person ? top.cover : top.song, track = person ? null : playable(t), here = [...new Set(person ? [...me.byArtist(top.name), ...(found.star?.songs || []).map(playable)] : track ? [track, ...found.songs.map(playable)] : [])].filter(Boolean), href = '#/' + (person ? to.artist(top.name) : to.song(t)); if (!person && !t.store) remember(t); if (!person) learn([t], again);
    const facts = person ? ['Artist', t.genre] : [t.album && link(t.album.replace(/ - (Single|EP)$/, ''), to.album({ artist: t.artist, title: t.album.replace(/ - (Single|EP)$/, '') })), year(t.releaseDate) || t.year, t.duration ? clock(t.duration) : t.durationMs ? clock(t.durationMs / 1000) : null];
    const follow = person && h('button.btn', { onclick: () => { const on = me.follows.toggle(top.name); label(on); toast(on ? `Following ${top.name}` : `Not following ${top.name} anymore`); } }), label = on => { follow.textContent = on ? 'Following' : 'Follow'; press(follow, on); }; if (person) label(me.follows.has(top.name));
    const play = here.length ? playButton(here, person ? top.name : t.title, '.wide.light') : null;
    const el = h('article.top-result', { 'aria-label': 'Top result' }, h('a.pic' + (person ? '.round' : ''), { href, tabIndex: -1, 'aria-hidden': 'true' }, cover({ ...t, kind: 'song' })), h('div.top-text', {}, h('small', {}, 'Top result'), h('h2', {}, h('a', { href }, person ? top.name : t.title)), person ? null : h('p.by', {}, link(t.artist, to.artist(t.artist))), h('p', {}, facts.filter(Boolean).flatMap((x, i) => i ? [' · ', x] : [x])), top.rank ? placeOf(top.rank, found) : null, person || play ? null : h('p.silent', {}, 'Not available to play here'),
      h('div.actions', {}, play, person || play ? null : link('Open song', to.song(t), '.btn'), person ? [follow, link('Open artist', to.artist(top.name), '.btn')] : [heart(t), iconButton('plus', `Add ${t.title} to a playlist`, () => pickPlaylist(t)), iconButton('more', `Options for ${t.title}`, () => options(t))])));
    glow(el, t); return el;
  }
  function idle(field) {
    const out = [], put = q => { field.value = q; field.oninput(); field.focus(); }, recent = me.searched.all, genres = [...new Set(me.tracks.map(t => t.genre).filter(Boolean))].sort();
    if (recent.length) out.push(shelf('Recent searches', h('div.recents', {}, recent.map(q => h('span', {}, h('button', { onclick: () => put(q) }, q), iconButton('x', `Forget ${q}`, e => { me.searched.remove(q); field.oninput(); })))), { more: h('button.see', { onclick: () => { me.searched.remove(); field.oninput(); } }, 'Clear') }));
    const favorites = me.favoriteArtists(); if (favorites.length > 1) out.push(shelf('Favorite artists', strip('people', favorites.slice(0, 10).map(artistTile))));
    out.push(shelf('Moods', h('div.moods', {}, MOODS.filter(m => me.tracks.some(t => t.moods?.includes(m[1]))).map(([name, id, scene]) => h('a', { href: '#/mood/' + id }, h('img', { src: photo(scene), alt: '', loading: 'lazy' }), h('b', {}, name))))));
    if (genres.length > 2) out.push(shelf('Genres', h('div.genres', {}, genres.map(g => link(g, 'genre/' + enc(g))))));
    const found = me.tracks.filter(t => t.store === 'open' && !me.stats[t.id]?.plays).sort((a, b) => order(a.id) - order(b.id)).slice(0, 6); if (found.length) out.push(shelf('Recommended for you', h('div.two', {}, rows(found, 'Recommended for you', { album: false }))));
    return out;
  }
  function collection(title, tracks, scene, text) { return h('div.page', {}, head({ title, text, image: scene === undefined ? null : photo(scene), tracks }), rows(tracks, title)); }
  const mood = path => { const m = MOODS.find(x => x[1] === path[0]); return m ? collection(m[0], me.tracks.filter(t => t.moods?.includes(m[1])).sort((a, b) => order(a.id) - order(b.id)), m[2]) : missing(); };
  const genre = path => { const g = decodeURIComponent(path[0] || ''), list = me.tracks.filter(t => t.genre === g); return list.length ? collection(g, list) : missing(); };
  const missing = () => h('div.page', {}, empty('This page is not here', 'It may have been removed.', link('Go home', '', '.btn')));

  // ---------- Heads of collections ----------
  function head({ kind, title, text, facts, art, image, tracks = [], from = title, actions = [], round }) {
    const el = h('header.head' + (image ? '.pictured' : '') + (round ? '.of-artist' : ''), {}, image ? h('img.back', { src: image, alt: '' }) : null, art ? h('div.head-art' + (round ? '.round' : ''), {}, art) : null, h('div.head-text', {}, kind ? h('small', {}, kind) : null, h('h1', {}, title), text ? h('p', {}, text) : null, facts ? h('p.quietly', {}, facts) : null, h('div.actions', {}, tracks.length ? [playButton(tracks, from, '.wide'), tracks.length > 1 ? iconButton('shuffle', 'Shuffle', () => shuffled(tracks, from), '.ring') : null] : null, actions)));
    if (!image && tracks[0]) glow(el, tracks[0]); return el;
  }
  async function glow(el, track) { const url = await ui.artUrl(track), colors = track.colors || await library.colors(url).catch(() => null); if (colors) { track.colors ||= colors; el.style.setProperty('--glow', colors[1] || colors[0]); el.classList.add('glows'); } }
  const long = tracks => { const s = tracks.reduce((n, t) => n + (t.duration || (t.durationMs || 0) / 1000), 0), m = Math.round(s / 60); return m > 59 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m} min`; };

  function album(path) {
    const [artist, title] = path.map(x => { try { return decodeURIComponent(x); } catch { return ''; } }), a = me.albums().find(x => same(x.title, title) && same(x.artist, artist)), page = h('div.page');
    const save = iconButton('heart', 'Save album', () => { const on = me.saved.toggle(`${artist} | ${title}`); press(save, on); toast(on ? 'Album saved to your library' : 'Album removed from your library'); }, '.ring'); press(save, me.saved.has(`${artist} | ${title}`));
    if (a) { const t = a.tracks, licence = t[0].licence; page.append(head({ kind: 'Album', title: a.title, text: link(a.artist, to.artist(a.artist)), facts: [a.year, count(t.length, 'song'), long(t)].filter(Boolean).join(' · '), art: cover(a.cover), tracks: t, actions: save }), rows(t, a.title, { numbered: true, album: false })); if (licence) page.append(h('p.fine', {}, 'Shared by the artist under ', h('a', { href: licence.url, target: '_blank', rel: 'noopener noreferrer' }, licence.name), t[0].source ? [' at ', h('a', { href: t[0].source.url, target: '_blank', rel: 'noopener noreferrer' }, t[0].source.name)] : '')); const other = me.albums(me.byArtist(a.artist)).filter(x => x.title !== a.title); if (other.length) page.append(shelf(`More by ${a.artist}`, strip('covers', other.map(albumTile)))); alike(page, t[0]); return page; }
    const body = h('div', {}, waiting(6)), seenSong = [...known.values()].find(t => same(t.album, title) && same(t.artist, artist)), top = h('div', {}, head({ kind: 'Album', title, text: link(artist, to.artist(artist)), art: cover({ title, album: title, artwork: seenSong?.artwork }) })); page.append(top, body);
    const ask = { album: title, artist, albumId: seenSong?.albumId, apple: seenSong?.apple }, how = { signal: life.signal };
    // Some albums are missing from a search by name, but not from the artist's own list.
    const listed = () => AG.quick.artist(artist, { ...how, enrich: false }).then(r => { const x = Object.values(r).filter(Array.isArray).flat().find(x => x.kind === 'album' && same(x.title, title)); if (!x) throw new Error('not here'); return AG.quick.album(x, how); });
    Promise.resolve(AG.quick?.album ? AG.quick.album(ask, how).catch(e => e.code === 'not_found' ? listed() : Promise.reject(e)) : AG.discover.getAlbumDetails(ask, how)).then(r => {
      const x = r.album || r; if (!x.tracks?.length) throw new Error(); const artwork = x.artwork || seenSong?.artwork, name = x.title || title, list = x.tracks.map(t => ({ ...t, artist: t.artist || x.artist || artist, album: name, artwork })), silent = h('p.unavailable', {}, 'These songs cannot be played here. If you own the album, you can ', h('button', { onclick: () => AG.addMusic() }, 'add your own files'), '.');
      const look = () => { silent.hidden = list.some(playable); top.replaceChildren(head({ kind: 'Album', title: name, text: link(artist, to.artist(artist)), facts: [year(x.releaseDate), count(list.length, 'song'), long(list)].filter(Boolean).join(' · '), art: cover({ title, album: title, artwork }), tracks: list.map(playable).filter(Boolean) })); }; look(); learn(list, look); body.replaceChildren(silent, songRows(list, name, { album: false, numbered: true })); alike(page, { artist, title, id: '', genre: seenSong?.genre });
    }).catch(() => { if (life.signal.aborted) return; body.replaceChildren(h('p.unavailable', {}, 'This album could not be found right now.')); alike(page, { artist, title, id: '', genre: seenSong?.genre }); });
    return page;
  }
  // Playable songs near this one. They are called similar only when the genre or the artist really is the same.
  const GENRES = t => GENRE[t.genre] || t.genre, near = (t, n = 8) => { const l = me.similar({ moods: [], ...t, genre: GENRES(t), id: t.id || '' }, n * 2).filter(x => x.id !== t.id && !same(x.title, t.title)), close = l.filter(x => same(x.artist, t.artist) || GENRES(t) && x.genre === GENRES(t)); return close.length > 3 ? { list: close.slice(0, n), alike: true } : { list: l.slice(0, n), alike: false }; };
  function alike(page, t, title) { const { list, alike } = near(t); if (list.length > 3) { title ||= alike ? 'Similar songs that play in full' : 'Other songs that play in full'; page.append(shelf(title, h('div.two', {}, rows(list, title, { album: false })), { note: alike ? 'Other recordings with the same kind of sound.' : null })); } }

  function artist(path) {
    let name = ''; try { name = decodeURIComponent(path[0] || '').slice(0, 120); } catch { /* a broken link */ } if (!name) return missing();
    const list = me.byArtist(name).sort((a, b) => (me.stats[b.id]?.plays || 0) - (me.stats[a.id]?.plays || 0)), entry = AG.catalog.artists.find(x => same(x.name, name)), page = h('div.page'), { signal } = life; name = list[0]?.artist || name;
    const follow = h('button.btn', { onclick: () => { const on = me.follows.toggle(name); draw(); toast(on ? `Following ${name}` : `Not following ${name} anymore`); } }), draw = () => { const on = me.follows.has(name); follow.textContent = on ? 'Following' : 'Follow'; press(follow, on); }; draw();
    const demo = list.find(t => t.store === 'demo'), met = [...known.values()].find(t => same(t.artist, name)), online = prefs.get('online') && !demo && AG.quick?.artist, top = h('div'), more = h('div'), about = h('div'), related = h('div');
    const title = (cover, genre) => { const el = head({ title: name, facts: [list.length ? count(list.length, 'song') + ' to play here' : null, genre].filter(Boolean).join(' · ') || null, art: demo || entry?.banner ? null : portrait(name, list.find(t => t.art) || cover), image: entry?.banner || (demo && photo(demo.scene)), round: true, tracks: list, actions: follow }); if (cover && !list.length && !entry?.banner) glow(el, cover); top.replaceChildren(el); }; title(met, met?.genre); page.append(top);
    if (list.length) page.append(shelf(online ? 'Play here' : 'Songs', rows(list.slice(0, 8), name))); const albums = me.albums(list); if (albums.length) page.append(shelf(online ? 'Albums to play here' : 'Albums', strip('covers', albums.map(albumTile)))); page.append(more, about, related);
    const offline = () => { const rest = (AG.catalog.index[entry?.name] || []).filter(([t]) => !list.some(x => AG.match.sameTitle(x.title, t))); more.replaceChildren(rest.length ? shelf(list.length ? 'More songs' : 'Songs', h('div.rows', {}, rest.map(([t, al, y]) => factRow({ title: t, artist: name, album: al, releaseDate: y })))) : list.length ? '' : h('p.unavailable', {}, `Songs by ${name} cannot be looked up right now.`)); };
    if (online) { more.append(waiting(5)); Promise.all([AG.quick.artist(name, { signal, enrich: false }), Promise.race([AG.find.charts(), new Promise(ok => setTimeout(ok, 1200, null))])]).then(([a, chart]) => {
      const place = new Map(a.topSongs.map(t => [t, chart?.rank(t)]).filter(x => x[1])), popular = [...a.topSongs].filter(t => !t.versions?.some(v => v !== 'remaster')).sort((x, y) => (place.get(x) || 999) - (place.get(y) || 999)), found = { ranks: place, chart }, out = []; if (popular[0]) title(popular[0], a.genre);
      const box = h('div'), show = all => box.replaceChildren(songRows(popular.slice(0, all ? 50 : 5), name, { found, numbered: true }), popular.length > 5 ? h('button.see.all', { onclick: () => show(!all) }, all ? 'Show fewer' : `Show all ${popular.length}`) : ''); show(false); if (popular.length) out.push(shelf('Popular songs', box, { note: place.size ? 'Today’s most played first, then Apple Music’s order.' : 'In Apple Music’s order.' }));
      for (const x of [...a.albums, ...a.singles]) known.set(plain(x.artist) + '|album:' + plain(x.title), { ...x, album: x.title, albumId: '' }); const newest = [...a.albums, ...a.singles].sort((x, y) => y.releaseDate.localeCompare(x.releaseDate))[0];
      if (newest) { const day = new Date(newest.releaseDate); out.push(shelf('Latest release', h('a.latest', { href: '#/' + to.album(newest) }, h('span.pic', {}, cover({ ...newest, album: newest.title })), h('span', {}, h('small', {}, newest.releaseType), h('b', {}, newest.title), h('small', {}, [isNaN(day) ? '' : day.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }), newest.trackCount && count(newest.trackCount, 'song')].filter(Boolean).join(' · ')))))); }
      if (a.albums.length) out.push(shelf('Albums', strip('covers', a.albums.map(recordTile)))); if (a.singles.length) out.push(shelf('Singles and EPs', strip('covers', a.singles.map(recordTile))));
      const together = popular.filter(t => t.featuredArtists?.length || !same(t.artist, name)).slice(0, 6); if (together.length > 1) out.push(shelf('With other artists', h('div.two', {}, songRows(together, name, { found, album: false }))));
      more.replaceChildren(...out);
      // Other names with the same kind of music in today's list. Nothing is guessed.
      const names = new Set([plain(name)]), near = (chart?.list || []).filter(t => t.genre && t.genre === a.genre && !/,|&/.test(t.artist) && !names.has(plain(t.artist)) && names.add(plain(t.artist))).slice(0, 10); if (near.length > 2 && !related.childNodes.length) related.append(shelf('You might also like', strip('people', near.map(t => artistTile({ name: t.artist, cover: t }))), { note: `More ${a.genre} that is played a lot today.` }));
    }).catch(() => { if (!signal.aborted) offline(); }); } else if (!demo) offline();
    if (!online || demo) { const near = me.artists().filter(a => !same(a.name, name)).map(a => [a, a.tracks.some(t => list.some(x => x.genre && x.genre === t.genre)) ? 1 : 0]).sort((a, b) => b[1] - a[1] || order(a[0].name) - order(b[0].name)).slice(0, 8).map(x => x[0]); if (near.length > 2) related.append(shelf('Similar artists', strip('people', near.map(artistTile)))); }
    // The life story comes from the slower service, so it is asked only when somebody scrolls that far.
    about.className = 'later'; if (prefs.get('online') && !demo) { about.show = () => AG.discover.getArtistDetails(name, { signal }).then(r => { const a = r.artist || r; if (r.sameName === false || !a.biography?.text) return; const out = (text, url) => web(url) ? h('a', { href: web(url), target: '_blank', rel: 'noopener noreferrer' }, text) : text; about.append(shelf('About', h('div.bio', {}, web(a.photo?.url) ? h('img', { src: web(a.photo.url), alt: name, loading: 'lazy', referrerPolicy: 'no-referrer' }) : null, h('div', {}, h('p', {}, a.biography.text), h('p.fine', {}, 'From ', out(a.biography.source, a.biography.url), a.biography.license ? `, ${a.biography.license}` : '', a.photo?.credit ? [' · Photo: ', out(a.photo.credit, a.photo.source), a.photo.license ? `, ${a.photo.license}` : ''] : ''))))); }).catch(() => {}); seen.observe(about); }
    return page;
  }

  // ---------- A song's own page ----------
  // It looks like Now Playing: the artwork left, the words right, living silk behind. One player for everything stays below.
  // With a recording it plays, without one it says so. It never plays something else instead.
  const SILENT = { instrumental: 'This one is instrumental.', not_licensed: 'The words of this song may not be shown here.', wrong_match: 'The words that were found belong to another recording.', offline: 'The words could not be looked up. Check your connection.', not_found: 'There are no timed words for this song yet.' };
  const wordsNow = t => { if (AG.songWords) return AG.songWords.now(t); const lines = AG.now.songFor(t).lines; return lines.length ? { state: 'ready', lines } : { state: 'none', reason: t.instrumental ? 'instrumental' : 'not_found' }; };
  function song(path) {
    const [a, b] = path.map(x => { try { return decodeURIComponent(x).slice(0, 200); } catch { return ''; } }); if (!a || !b) return missing();
    const page = h('div.page.song-page'), key = plain(a) + '|' + plain(b), { signal } = life, online = prefs.get('online') && AG.quick; let turn = 0, undo = [];
    const clean = () => { for (const f of undo.splice(0)) f(); }; signal.addEventListener('abort', clean, { once: true });
    function build() {
      clean(); const my = ++turn, alive = () => my === turn && !signal.aborted, again = () => alive() && build(), base = known.get(key) || { artist: a, title: b }, track = me.tracks.find(t => same(t.artist, a) && same(t.title, b)) || playable(base), t = track || base;
      // Opened from a link: the cover and the album come first, then the page is drawn with them.
      const bare = !track && !base.artwork && !base.looked && online; if (bare) AG.quick.search(`${b} ${a}`, { signal }).then(r => r.results.find(x => x.artwork && AG.quick.sameSong(x, base)), () => null).then(x => { known.set(key, { ...(x || base), looked: true }); again(); });
      const waits = !track && !bare && AG.providers?.resolve && (!settled(base) || answers.get(nameOf(base))?.reason === 'unknown'); if (waits) AG.providers.resolve(base, { signal }).catch(() => null).then(r => { if (!alive()) return; answers.set(nameOf(base), r?.track ? r : { playable: false, track: null, reason: 'no_source' }); build(); });
      const album = t.album?.replace(/ - (Single|EP)$/, ''), length = t.duration || (t.durationMs || 0) / 1000, list = track ? [track, ...me.similar(track, 15)] : [];
      const place = h('span'), facts = h('p.song-facts', {}, [t.year || year(t.releaseDate), length ? clock(length) : null, t.genre].filter(Boolean).join(' · '), place), name = h('h1', { 'aria-label': t.title }, t.title.split(' ').map((w, i) => h('span', { style: `--i:${i}`, 'aria-hidden': 'true' }, w + ' ')));
      const right = h('div.song-right'), silk = h('div.song-silk', { 'aria-hidden': 'true' }), box = h('section.song-stage', { 'aria-label': t.title }, silk, h('i.song-shade', { 'aria-hidden': 'true' }), h('div.song-left', {}, h('div.song-art', {}, cover({ ...t, kind: 'song' })),
        h('div.song-line', {}, h('div.song-names', {}, name, h('p.by', {}, link(t.artist, to.artist(t.artist))), album ? h('p.on', {}, link(album, to.album({ artist: t.artist, title: album }))) : null), t.id ? heart(t) : null, t.id ? iconButton('more', `Options for ${t.title}`, () => options(t)) : null), facts), right);
      if (online) AG.find.charts().then(c => { const n = alive() && c?.rank(t); if (n) place.append(facts.textContent ? ' · ' : '', placeOf(n, { chart: c })); });
      // What is heard now may be another song. The page says so, the player below always shows the one that plays.
      const other = h('p.song-other.syncs', { role: 'status' }); other.sync = () => { const n = player.current, on = n && player.playing && !isNow(t) && !isNow(track || t); other.hidden = !on; if (on) other.textContent = `Playing now: “${n.title}” by ${n.artist}. That is another song.`; }; other.sync();
      if (track) {
        const go = h('div.song-go.syncs'); go.sync = () => { const on = isNow(track); if (go.on === on) return; go.on = on; go.replaceChildren(on ? h('button.song-open', { onclick: () => AG.now.open() }, bars(), 'Open the player') : h('button.btn.solid', { onclick: () => play(list, 0, t.title), 'aria-label': `Play ${t.title}` }, glyph('play'), 'Play')); }; go.sync(); box.querySelector('.song-left').append(go, other);
        let sheetOf = null; const link = { source: () => { const n = player.now || {}; return isNow(track) ? { time: player.songTime + AG.now.offsetOf(track), duration: player.duration, playing: player.playing, waiting: n.waiting } : { time: 0, duration: length, playing: false }; }, song: () => ({ id: track.id, title: track.title, artist: track.artist, lines: wordsNow(track).lines || [] }),
          on: fn => { for (const n of ['track', 'state']) player.on(n, fn); return () => { for (const n of ['track', 'state']) player.off(n, fn); }; }, offset: () => AG.now.offsetOf(track), seek: s => isNow(track) ? player.seek(Math.max(0, s + player.time - player.songTime)) : (AG.from = t.title, player.play(track, list, Math.max(0, s))) };
        const words = () => { if (!alive()) return; const w = wordsNow(track), ready = w.state === 'ready' && !!w.lines?.length; box.classList.toggle('alone', !ready); if (ready) { if (!AG.liveView?.lines) return; if (sheetOf) return sheetOf.paint(); const host = h('div.song-words'); right.replaceChildren(host, w.credit ? h('p.song-credit', {}, web(w.credit.url) ? h('a', { href: web(w.credit.url), target: '_blank', rel: 'noopener noreferrer' }, w.credit.text) : w.credit.text) : ''); sheetOf = AG.liveView.lines(host, link); return; }
          sheetOf?.destroy(); sheetOf = null; const said = w.state === 'none' || w.state === 'ready'; right.replaceChildren(h('p.song-note' + (said ? '' : '.waits'), { role: 'status' }, said ? SILENT[w.reason] || SILENT.not_found : 'Listening for the words')); };
        words(); undo.push(() => sheetOf?.destroy()); if (AG.songWords) { const off = AG.songWords.on(words); undo.push(() => off?.()); AG.songWords.get(track, { signal }).then(words, () => {}); } AG.now.loadLive().then(words, () => {});
      } else {
        const some = near(t, 4); box.classList.add('silent'); right.append(h('div.song-why', {}, bare || waits ? h('p.song-note.waits', { role: 'status' }, 'Looking for a recording') : [h('h2', {}, 'This recording can’t be played here'), h('p', {}, 'Afterglow plays your own files and music that artists share openly. This recording is neither, so only its details are here.'), h('div.actions.wrap', {}, ownFile(), folderButton()), other, some.list.length > 2 ? h('div.song-else', {}, h('h3', {}, some.alike ? 'Similar songs that play in full' : 'Other songs that play in full'), rows(some.list, 'Songs that play in full', { album: false })) : null]));
      }
      refresh = () => { if (alive() && (playable(base)?.id !== track?.id || !track && waits)) build(); };
      const rest = h('div.song-rest'); if (track) alike(rest, t);
      // The rest of the record, from the same catalogue as the search.
      if (online && t.apple?.album && !/ - Single$/.test(t.album || '')) { const more = h('div'); rest.append(more); AG.quick.album({ ...t, title: album }, { signal, enrich: false }).then(x => { const others = x.tracks.filter(y => !same(y.title, t.title)).slice(0, 8).map(y => ({ ...y, album: x.title, artwork: x.artwork || y.artwork })); if (alive() && others.length > 1) more.append(shelf(`More from ${x.title}`, h('div.two', {}, songRows(others, x.title, { album: false })), { more: link('Open album', to.album({ artist: t.artist, title: album }), '.see') })); }).catch(() => {}); }
      page.replaceChildren(box, rest); ui.artUrl({ ...t, kind: 'song' }).then(async url => { const colors = t.colors || await library.colors(url).catch(() => null); if (!alive() || !colors) return; t.colors ||= colors; colors.forEach((c, i) => box.style.setProperty('--art' + i, c)); });
      // One stage at a time: it leaves while the big player or the full screen lyrics are open.
      let stage = null, making = false; const covered = () => /\b(now-open|live-on)\b/.test(document.body.className), set = () => {
        if (!alive()) return; if (covered()) { stage?.destroy(); stage = null; box.classList.remove('living'); return; } if (stage || making) return; making = true;
        AG.now.loadLive().then(() => { making = false; if (!alive() || covered() || stage) return; stage = AG.liveView.beside(silk, { bare: true, titles: false, source: () => ({ time: player.time || 0, duration: length, playing: isNow(t) && player.playing, levels: null }), song: () => ({ id: key, title: '', artist: '', lines: [], colors: t.colors || null, image: t.artwork || null, duration: length, wordless: false }), on: fn => { player.on('state', fn); return () => player.off('state', fn); } }); stage.hush(true); ink(); stage.stage.ready?.().then(() => alive() && box.classList.add('living')); }, () => { making = false; });
      }, ink = () => box.classList.toggle('ink', !!AG.live?.themes[AG.live.prefs.get('theme')]?.light), watch = new MutationObserver(set); watch.observe(document.body, { attributes: true, attributeFilter: ['class'] }); set(); AG.now.loadLive().then(() => { if (alive()) undo.push(AG.live.prefs.on(ink)); }, () => {}); undo.push(() => { watch.disconnect(); stage?.destroy(); stage = null; });
    }
    build(); return page;
  }

  function mix(path) { const m = me.mix(path[0]); if (!m?.tracks.length) return missing(); return h('div.page', {}, head({ title: m.title, text: m.line, facts: `${count(m.tracks.length, 'song')} · ${long(m.tracks)}`, art: mixCover(m, true), tracks: m.tracks, actions: iconButton('plus', 'Save as a playlist', () => { const p = me.lists.create(m.title, m.tracks); toast('Saved to your playlists', 'View', () => go(to.playlist(p))); }, '.ring') }), rows(m.tracks, m.title)); }
  function likedPage() { const all = me.likedAll(), l = all.filter(t => t.store), page = h('div.page'); page.append(head({ title: 'Liked songs', facts: all.length ? `${count(all.length, 'song')} · ${long(all)}` : null, art: h('span.liked-cover', {}, glyph('heart')), tracks: l }), all.length ? songRows(all, 'Liked songs') : empty('Nothing here yet', 'Tap the heart on a song and it will wait for you here.', link('Find something', 'search', '.btn'))); return page; }

  // ---------- Playlists ----------
  function playlist(path) {
    const p = me.lists.get(path[0]); if (!p) return missing(); const l = me.lists.tracks(p), away = me.lists.facts(p), page = h('div.page');
    page.append(head({ kind: 'Playlist', title: p.name, facts: l.length + away.length ? `${count(l.length + away.length, 'song')} · ${long([...l, ...away])}` : 'No songs yet', art: h('button.change-art', { 'aria-label': 'Change artwork', title: 'Change artwork', onclick: () => choosePicture(art => me.lists.edit(p, { art })) }, playlistCover(p)), tracks: l, from: p.name, actions: iconButton('more', 'Playlist options', () => playlistSheet(p), '.ring') }));
    if (!l.length && !away.length) { page.append(empty('Ready when you are', 'Search for a song and add it from its options.', link('Find songs', 'search', '.btn'))); return page; }
    const box = h('div.rows.sortable', {}, l.map((t, i) => { const el = row(t, l, { from: p.name, extra: iconButton('x', `Remove ${t.title}`, () => { me.lists.take(p, t.id); toast('Removed', 'Undo', () => { me.lists.add(p, t); me.lists.move(p, me.lists.tracks(p).length - 1, i); }); }) }), grip = iconButton('grip', `Move ${t.title}. Use the up and down arrow keys.`, null, '.grip'); el.append(grip); return el; })); if (l.length) page.append(box); sortable(box, (a, b) => me.lists.move(p, a, b));
    if (away.length) page.append(shelf('Saved to find again', songRows(away, p.name, { extra: t => iconButton('x', `Remove ${t.title}`, () => { me.lists.take(p, t.id); toast('Removed', 'Undo', () => me.lists.add(p, t)); }) }), { note: 'Information only until there is a recording to play.' })); return page;
  }
  // Drag by the handle, or move with the arrow keys.
  function sortable(box, move) {
    [...box.children].forEach((el, from) => { const grip = el.querySelector('.grip'); if (!grip) return;
      grip.onkeydown = e => { const to = from + ({ ArrowUp: -1, ArrowDown: 1 }[e.key] || 0); if (to === from || !box.children[to]) return; e.preventDefault(); e.stopPropagation(); move(from, to); setTimeout(() => document.querySelectorAll(`${box.id ? '#' + box.id : '.sortable'} .grip`)[to]?.focus()); };
      grip.onpointerdown = e => { e.preventDefault(); const items = [...box.children], size = el.offsetHeight, y = e.clientY; let to = from; grip.setPointerCapture(e.pointerId); el.classList.add('lifted');
        grip.onpointermove = m => { const by = m.clientY - y; to = Math.max(0, Math.min(items.length - 1, from + Math.round(by / size))); el.style.translate = `0 ${by}px`; items.forEach((x, i) => { if (x !== el) x.style.translate = `0 ${i > from && i <= to ? -size : i < from && i >= to ? size : 0}px`; }); };
        grip.onpointerup = grip.onpointercancel = end => { grip.onpointermove = grip.onpointerup = grip.onpointercancel = null; items.forEach(x => { x.style.translate = ''; }); el.classList.remove('lifted'); if (to !== from && end.type === 'pointerup') move(from, to); }; }; });
  }
  function playlistSheet(p) {
    const rename = () => { const f = h('input.field', { value: p.name, maxLength: 80, 'aria-label': 'Playlist name' }); sheet('Rename playlist', h('form', { onsubmit: e => { e.preventDefault(); if (f.value.trim()) me.lists.edit(p, { name: f.value.trim() }); close(); } }, f, h('div.actions', {}, h('button.btn', { onclick: close }, 'Cancel'), h('button.btn.solid', { type: 'submit' }, 'Save')))); f.select(); };
    sheet(p.name, item('pen', 'Rename', rename), item('image', 'Choose artwork', () => { close(); choosePicture(art => me.lists.edit(p, { art })); }), p.art && item('album', 'Use the album covers', () => { me.lists.edit(p, { art: null }); close(); }), item('pin', p.pinned ? 'Unpin' : 'Pin to the top', () => { me.lists.edit(p, { pinned: !p.pinned }); close(); }), item('queue', 'Add all to queue', () => { me.lists.tracks(p).forEach(t => player.add(t)); close(); toast('Added to the queue'); }), item('trash', 'Delete playlist', () => { const undo = me.lists.remove(p); close(); go('library'); toast(`Deleted ${p.name}`, 'Undo', undo); }));
  }

  // ---------- Library ----------
  const TABS = [['', 'Playlists'], ['songs', 'Songs'], ['albums', 'Albums'], ['artists', 'Artists'], ['recent', 'Recently played'], ['moments', 'Moments']]; let sorting = ui.read('sort', 'added'), words = '';
  function libraryPage(path) {
    const tab = TABS.some(t => t[0] === path[0]) ? path[0] : '', box = h('div'), field = h('input', { type: 'search', placeholder: 'Search your library', 'aria-label': 'Search your library', value: words, oninput: () => { words = field.value; draw(); } }), sort = h('select', { 'aria-label': 'Sort by', onchange: () => { sorting = sort.value; ui.save('sort', sorting); draw(); } }, [['added', 'Recently added'], ['title', 'Title'], ['artist', 'Artist'], ['plays', 'Most played']].map(([v, t]) => new Option(t, v, false, v === sorting)));
    const by = { added: (a, b) => (b.added || 0) - (a.added || 0), title: (a, b) => (a.title || a.name).localeCompare(b.title || b.name), artist: (a, b) => (a.artist || a.name).localeCompare(b.artist || b.name), plays: (a, b) => played(b) - played(a) }, played = x => x.tracks ? x.tracks.reduce((n, t) => n + (me.stats[t.id]?.plays || 0), 0) : me.stats[x.id]?.plays || 0, fits = text => ui.fold(words).split(' ').every(w => ui.fold(text).includes(w));
    const saved = () => { const l = [...me.own(), ...me.likedAll()]; return l.filter((t, i) => l.indexOf(t) === i); };
    function draw() {
      const out = []; if (tab === '') {
        const l = me.lists.all.filter(p => fits(p.name)); if (!words) out.push(h('a.liked-band', { href: '#/liked' }, h('span.liked-cover', {}, glyph('heart')), h('span', {}, h('b', {}, 'Liked songs'), h('small', {}, count(me.likedAll().length, 'song'))), me.likedTracks().length ? playButton(me.likedTracks(), 'Liked songs') : ''));
        out.push(h('div.grid', {}, l.map(playlistTile), h('div.tile.new', {}, h('button', { onclick: () => newPlaylist() }, h('span.pic', {}, glyph('plus')), h('b', {}, 'New playlist')))));
        if (!words) out.push(shelf('Made for you', strip('posters', me.mixes().map(mixTile))));
      } else if (tab === 'songs') { const l = saved().filter(t => fits(`${t.title} ${t.artist} ${t.album || ''}`)).sort(by[sorting]); out.push(l.length ? songRows(l, 'Your songs') : empty(words ? 'No match' : 'Keep the ones you love', words ? 'Try fewer letters.' : 'Songs you favorite or add yourself live here.', h('button.btn', { onclick: AG.addMusic }, 'Add your own music'))); }
      else if (tab === 'albums') { const mine = me.albums().filter(a => me.saved.has(`${a.artist} | ${a.title}`) || a.tracks.some(t => me.liked(t) || t.store === 'browser' || t.store === 'server')), rest = me.albums().filter(a => !mine.includes(a) && a.tracks.length > 1), put = (l, title) => { l = l.filter(a => fits(`${a.title} ${a.artist}`)).sort(by[sorting]); if (l.length) out.push(shelf(title, h('div.grid', {}, l.map(albumTile)))); }; put(mine, 'Your albums'); put(rest, mine.length ? 'More albums' : 'Albums'); }
      else if (tab === 'artists') { const all = me.artists().filter(a => fits(a.name)), mine = all.filter(a => me.follows.has(a.name)), rest = all.filter(a => !mine.includes(a)).sort(by[sorting]); if (mine.length) out.push(shelf('Following', h('div.grid.people', {}, mine.map(artistTile)))); if (rest.length) out.push(shelf(mine.length ? 'More artists' : 'Artists', h('div.grid.people', {}, rest.map(artistTile)))); }
      else if (tab === 'recent') { const l = me.recent(100).filter(t => fits(`${t.title} ${t.artist}`)); out.push(l.length ? rows(l, 'Recently played') : empty('No history yet', 'Songs show up here after you have listened to them.', link('Go home', '', '.btn'))); }
      else { const l = me.memories.all.filter(m => fits(`${m.note} ${me.byId(m.track).title}`)); out.push(l.length ? h('div.moments', {}, l.map(momentCard)) : empty('Moments worth keeping', 'While a song plays, open its options and choose Save this moment. You can come back to that exact second.')); }
      box.replaceChildren(...out);
    }
    const page = h('div.page.library', {}, h('div.title-line', {}, h('h1', {}, 'Library'), h('button.btn', { onclick: AG.addMusic }, 'Add music')), h('nav.tabs', { 'aria-label': 'Library' }, TABS.map(([id, name]) => { const a = link(name, 'library' + (id ? '/' + id : '')); if (id === tab) a.setAttribute('aria-current', 'page'); return a; })), h('div.tools', {}, h('div.small-search', {}, glyph('search'), field), ['songs', 'albums', 'artists'].includes(tab) ? sort : null), box); draw(); page.sync = draw; return page;
  }
  function momentCard(m) {
    const t = me.byId(m.track), note = h('input', { value: m.note, placeholder: 'Write what it reminds you of', maxLength: 140, 'aria-label': `Note for ${t.title}`, onchange: () => me.memories.note(m, note.value) });
    return h('article.moment', {}, h('button', { 'aria-label': `Play ${t.title} from ${clock(m.time)}`, onclick: () => { AG.from = 'Saved moments'; player.play(t, [t, ...me.similar(t, 10)], m.time + (t.store !== 'demo' && !t.audio ? 0 : 0)); } }, cover(t), h('span', {}, clock(m.time))), h('div', {}, note, h('small', {}, `${t.title} · ${t.artist} · ${new Date(m.at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}`)), iconButton('x', 'Remove moment', () => me.memories.remove(m)));
  }

  // ---------- Profile ----------
  const face = () => prefs.get('photo') ? h('img', { src: prefs.get('photo'), alt: '' }) : prefs.get('name') ? h('span', {}, prefs.get('name')[0].toUpperCase()) : glyph('user');
  function profile() {
    const name = h('input.name', { value: prefs.get('name'), placeholder: 'Your name', maxLength: 40, 'aria-label': 'Your name', onchange: () => prefs.set('name', name.value.trim()) }), page = h('div.page.profile'), week = Array.from({ length: 7 }, (_, i) => { const d = new Date(Date.now() - (6 - i) * 86400000); return { d, s: me.days[d.toLocaleDateString('sv')] || 0 }; }), total = Object.values(me.days).reduce((a, b) => a + b, 0), max = Math.max(...week.map(x => x.s)), top = me.topBy('artist').slice(0, 5), genres = me.topBy('genre').slice(0, 5), minutes = s => s < 3600 ? `${Math.max(1, Math.round(s / 60))} min` : `${(s / 3600).toFixed(1)} hr`;
    page.append(h('header.who', {}, h('button.avatar', { 'aria-label': 'Change your picture', title: 'Change your picture', onclick: () => choosePicture(p => prefs.set('photo', p)) }, face()), h('div', {}, name, h('p.quietly', {}, [count(me.lists.all.length, 'playlist'), count(me.likedAll().length, 'liked song'), count(me.follows.list.length, 'artist') + ' followed'].join(' · '))), link('Make it yours', 'settings', '.btn')));
    if (total > 59) page.append(shelf('Your listening', h('div.listening', {}, h('div.week', { role: 'img', 'aria-label': `This week: ${week.map(x => `${x.d.toLocaleDateString('en', { weekday: 'long' })} ${Math.round(x.s / 60)} minutes`).join(', ')}` }, week.map(x => h('span', { title: x.s ? minutes(x.s) : 'Nothing' }, h('i', { style: `height:${max ? Math.max(x.s ? 4 : 0, 100 * x.s / max) : 0}%` }), h('small', {}, x.d.toLocaleDateString(undefined, { weekday: 'narrow' }))))), h('dl', {}, h('div', {}, h('dt', {}, 'This week'), h('dd', {}, minutes(week.reduce((n, x) => n + x.s, 0)))), h('div', {}, h('dt', {}, 'All time'), h('dd', {}, minutes(total))), h('div', {}, h('dt', {}, 'Songs played'), h('dd', {}, String(Object.values(me.stats).filter(s => s.plays).length)))), top.length > 1 ? h('ol', {}, top.map(([a, s]) => h('li', {}, link(a, to.artist(a)), h('span', {}, minutes(s))))) : null)));
    const all = [...new Set(me.tracks.map(t => t.genre).filter(Boolean))].sort(), picks = h('div.chips.free', {}, all.map(g => { const b = h('button', { onclick: () => { const l = prefs.get('genres'), on = !l.includes(g); prefs.set('genres', on ? [...l, g] : l.filter(x => x !== g)); press(b, on); } }, g); press(b, prefs.get('genres').includes(g)); return b; })); page.append(shelf('Favorite genres', picks, { note: 'Your mixes lean towards these.' }));
    const people = me.favoriteArtists().slice(0, 10); if (people.length) page.append(shelf('Favorite artists', strip('people', people.map(artistTile)))); const l = me.lists.all; if (l.length) page.append(shelf('Your playlists', strip('covers', l.map(playlistTile)))); const recent = me.recent(6); if (recent.length) page.append(shelf('Recently played', h('div.two', {}, rows(recent, 'Recently played', { album: false })), { more: link('See all', 'library/recent', '.see') })); const m = me.memories.all.slice(0, 3); if (m.length) page.append(shelf('Saved moments', h('div.moments', {}, m.map(momentCard)), { more: link('See all', 'library/moments', '.see') }));
    page.append(shelf('Privacy', h('div.settings', {}, toggle('Private listening', 'Songs you play are not added to your history or mixes.', 'private'), toggle('Search beyond your library', 'What you type is looked up online. Nothing about you is sent.', 'online'), h('div.setting', {}, h('div', {}, h('b', {}, 'Listening history'), h('p', {}, 'Kept in this browser only.')), h('button.btn', { onclick: async () => { if (await ui.confirm('Clear your listening history?', 'Play counts, recent songs and listening time will be erased. Your favorites and playlists stay.', 'Clear')) { me.clearHistory(); toast('History cleared'); } } }, 'Clear')))));
    page.sync = null; return page;
  }
  function toggle(name, text, key, onchange) { const box = h('input', { type: 'checkbox', checked: !!prefs.get(key), role: 'switch', onchange: () => { prefs.set(key, box.checked); onchange?.(box.checked); } }); return h('label.setting', {}, h('div', {}, h('b', {}, name), text ? h('p', {}, text) : null), box); }

  // ---------- Make it yours ----------
  const THEMES = [['afterglow', 'Afterglow Original', '#09090b', '#ffac87'], ['midnight', 'Midnight Black', '#05070d', '#9db7ff'], ['cherry', 'Cherry Wine', '#14060b', '#f0708f'], ['sunset', 'Sunset Boulevard', '#160b07', '#ff9a5c'], ['moonlight', 'Moonlight', '#0b1018', '#c9d8ee'], ['rosewater', 'Rosewater', '#f6e9e7', '#b8475f'], ['silver', 'Silver Mist', '#e9ebee', '#3f5673'], ['matcha', 'Matcha', '#0c110b', '#b5d08a'], ['amoled', 'AMOLED', '#000000', '#ffffff'], ['adaptive', 'Adaptive Album Colors', null, null]];
  const ACCENTS = ['#ffac87', '#ee829c', '#b6a1de', '#8fb8e8', '#9fcf9a', '#e8c46a', '#f8f7f5'], ART = [['classic', 'Classic'], ['floating', 'Floating'], ['vinyl', 'Vinyl'], ['cd', 'Rotating CD']], LINES = [['classic', 'Classic'], ['waveform', 'Waveform'], ['minimal', 'Minimal'], ['rounded', 'Rounded'], ['dotted', 'Dotted']];
  const SOUNDS = [['Flat', [0, 0, 0, 0, 0]], ['Warm', [3, 2, 0, -1, -2]], ['Deep bass', [6, 3, 0, 0, 0]], ['Voice', [-2, 0, 3, 3, 0]], ['Bright', [0, 0, 0, 3, 5]], ['Late night', [-3, 0, 1, 1, -3]]];
  // How long two songs overlap. Not every browser can do it, then the choice is not shown.
  function fade() {
    if (player.canCrossfade === false || !('crossfade' in player)) return null; const say = v => v ? `${v} s` : 'Off', out = h('output', {}, say(player.crossfade)), f = h('input.slide', { type: 'range', min: 0, max: 12, step: 1, value: player.crossfade, 'aria-label': 'Crossfade in seconds', oninput: () => { player.crossfade = +f.value; out.textContent = say(+f.value); fill(); } }), fill = () => { f.style.setProperty('--at', f.value / 12); f.setAttribute('aria-valuetext', say(+f.value)); }; fill();
    return h('div.setting', {}, h('div', {}, h('b', {}, 'Crossfade'), h('p', {}, 'The end of a song flows into the next one.')), h('div.fade', {}, f, out));
  }
  function sourceSheet(x) {
    const inputs = x.fields.map(f => { const el = h('input.field', { type: f.type || 'text', autocomplete: 'off', required: true, placeholder: f.placeholder || '' }); el.key = f.key; return h('label', {}, h('span', {}, f.label), el); });
    const form = h('form.stack', { onsubmit: e => { e.preventDefault(); const v = Object.fromEntries([...form.querySelectorAll('input')].map(el => [el.key, el.value.trim()])); close(); connect(x.id, v); } }, inputs, h('div.actions', {}, h('button.btn', { onclick: close }, 'Cancel'), h('button.btn.solid', { type: 'submit' }, 'Connect'))); sheet(x.name, x.note ? h('p.quietly', {}, x.note) : null, form);
  }
  function settings() {
    const page = h('div.page.studio-page'), t = player.current || me.tracks[0], line = ui.timeline('Preview position'), pic = h('div.now-art', { data: { style: prefs.get('artwork') } }, AG.now.artwork(t)), back = h('div.pv-back', {}, cover(t)), sample = h('p.pv-line', {}, h('span', {}, 'Windows down, '), h('b', {}, 'the city turned to embers'));
    const preview = h('aside.preview', { 'aria-label': 'Preview' }, back, pic, sample, h('div.pv-names', {}, h('b', {}, t.title), h('small', {}, t.artist)), line), sections = h('div.sections'); page.append(h('h1', {}, 'Make it yours'), h('div.yours', {}, sections, preview));
    const group = (title, ...c) => sections.append(h('section.group', { 'aria-label': title }, h('h2', {}, title), c)), pick = (list, key, cls, make) => { const box = h('div.' + cls, { role: 'group' }, list.map(([id, name, ...x]) => { const b = h('button', { onclick: () => { prefs.set(key, id); draw(); } }, make ? make(id, ...x) : null, h('span', {}, name)); b.id2 = id; return b; })), draw = () => { for (const b of box.children) press(b, prefs.get(key) === b.id2); }; draw(); return box; };
    const slider = (name, key, min, max, unit = '%') => { const out = h('output', {}, prefs.get(key) + unit), f = h('input.slide', { type: 'range', min, max, value: prefs.get(key), oninput: () => { prefs.set(key, +f.value); out.textContent = f.value + unit; fill(); } }), fill = () => f.style.setProperty('--at', (f.value - min) / (max - min)); fill(); return h('label.slider', {}, h('span', {}, name), f, out); };
    group('Theme', pick(THEMES, 'theme', 'themes', (id, bg, ink) => h('i', { style: bg ? `background:${bg};--dot:${ink}` : '' , className: bg ? '' : 'adaptive' })));
    const dots = h('div.accents', { role: 'group', 'aria-label': 'Accent color' }), dotsDraw = () => dots.replaceChildren(h('button.auto', { onclick: () => { prefs.set('accent', null); dotsDraw(); }, 'aria-pressed': String(!prefs.get('accent')) }, 'From theme'), ...ACCENTS.map((c, i) => h('button', { style: `background:${c}`, 'aria-label': ['Sunset peach', 'Cherry rose', 'Soft lavender', 'Sky', 'Sage', 'Amber', 'White'][i], 'aria-pressed': String(prefs.get('accent') === c), onclick: () => { prefs.set('accent', c); dotsDraw(); } }))); dotsDraw(); group('Accent color', dots);
    group('Artwork', pick(ART, 'artwork', 'arts', id => h('i.now-art', { data: { style: id } }, AG.now.artwork(t))));
    group('Timeline', pick(LINES, 'timeline', 'lines', id => { const x = h('i.timeline.demo', { data: { line: id } }, h('i.rail'), h('i.knob')); x.style.setProperty('--at', .42); return x; }));
    group('Lyrics', slider('Reading size', 'lyricSize', 70, 150));
    group('Motion', pick([['full', 'Full'], ['gentle', 'Gentle'], ['off', 'Still']], 'motion', 'chips.free'));
    const EQ = ['Bass', 'Low', 'Mid', 'High', 'Air'], eq = h('div.equalizer'), presets = h('div.chips.free'), drawEq = () => { const g = player.equalizer; eq.replaceChildren(...g.map((v, i) => { const f = h('input', { type: 'range', min: -12, max: 12, step: 1, value: v, 'aria-label': EQ[i], oninput: () => { const next = [...player.equalizer]; next[i] = +f.value; player.equalize(next); f.style.setProperty('--at', (+f.value + 12) / 24); out.textContent = (f.value > 0 ? '+' : '') + f.value; marks(); } }), out = h('output', {}, (v > 0 ? '+' : '') + v); f.style.setProperty('--at', (v + 12) / 24); return h('label', {}, out, f, h('span', {}, EQ[i])); })); marks(); }, marks = () => { const g = String(player.equalizer); for (const b of presets.children) press(b, g === String(b.gains)); }; presets.append(...SOUNDS.map(([name, gains]) => { const b = h('button', { onclick: () => { player.equalize(gains); drawEq(); } }, name); b.gains = gains; return b; })); drawEq(); if (location.protocol !== 'file:') group('Equalizer', presets, eq);
    const sources = h('div.settings'), drawSources = () => sources.replaceChildren(...(AG.providers?.list?.() || []).map(x => {
      const again = x.connected && x.needs, drop = async part => { try { await AG.providers.disconnect(x.id, part); } catch (e) { toast(e?.message || 'That did not work. Try again.'); } drawSources(); }, does = (text, run) => h('button.btn', { onclick: run }, text), many = x.folders?.length;
      const act = again ? does('Allow again', () => connect(x.id)) : x.connected ? [x.id === 'folder' ? does('Add another', () => connect(x.id, { another: true })) : null, many ? null : does('Disconnect', () => drop())] : x.can ? does('Connect', () => x.fields ? sourceSheet(x) : connect(x.id)) : h('span.quietly', {}, x.ready ? 'Ready' : '');
      const terms = (x.terms || []).filter(t => web(t.url)).flatMap((t, i) => [i ? ', ' : '', h('a', { href: web(t.url), target: '_blank', rel: 'noopener noreferrer' }, t.name)]);
      return [h('div.setting', {}, h('div', {}, h('b', {}, x.name), x.note ? h('p', {}, x.note) : null, x.needs && (again || !x.can && !x.ready) && typeof x.needs === 'string' ? h('p', {}, x.needs) : null, terms.length && !x.connected ? h('p', {}, 'By connecting you accept: ', terms) : null), h('div.source-do', {}, act)), ...(x.folders || []).map(f => h('div.setting.sub', {}, h('div', {}, h('b', {}, f.name), h('p', {}, f.busy ? 'Being read now' : f.allowed === false ? 'Needs your permission again' : count(f.songs || 0, 'song'))), h('button.btn', { onclick: () => drop(f.id), 'aria-label': `Disconnect ${f.name}` }, 'Disconnect')))]; }).flat());
    drawSources(); refresh = drawSources; if (sources.childNodes.length) { group('Where music plays from', sources); page.sources = true; }
    group('Playback', h('div.settings', {}, toggle('Keep the music going', 'When your queue ends, similar songs follow.', 'autoplay'), fade(), h('div.setting', {}, h('div', {}, h('b', {}, 'Sleep timer'), h('p', {}, AG.sleep.on ? AG.sleep.text() : 'Let the music fade out while you fall asleep.')), h('button.btn', { onclick: sleepSheet }, AG.sleep.on ? 'Change' : 'Set'))));
    sections.append(h('div.actions', {}, h('button.btn', { onclick: () => { prefs.reset(); player.equalize(null); AG.render(); toast('Back to the original look'); } }, 'Reset everything')));
    const look = () => { pic.dataset.style = prefs.get('artwork'); }; look(); page.look = look; ui.wave(t).then(w => w && page.style.setProperty('--wave', ui.waveMask(w))); return page;
  }

  // ---------- Showing a page ----------
  const PAGES = { '': home, search, library: libraryPage, liked: likedPage, artist, album, song, playlist, mix, mood, genre, profile, settings }, TITLES = { '': 'Afterglow', search: 'Search', library: 'Library', liked: 'Liked songs', profile: 'Profile', settings: 'Make it yours' };
  function show(name, path) { life.abort(); life = new AbortController(); refresh = null; asking = []; clearInterval(turning); const el = PAGES[name](path); el.dataset.page = name || 'home'; const title = TITLES[name] || el.querySelector('h1')?.textContent; el.title2 = title; return el; }
  AG.pages = { show, has: name => Object.hasOwn(PAGES, name), hello, face, options, sleepSheet, newPlaylist, playlistCover, sortable, bars, heart, row, to, pickFile, credits, momentSaved: () => {} };
})();
