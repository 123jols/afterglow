// The pages: home, search, library, artist, album, song, playlist, mix, profile and "Make it yours".
(() => {
  'use strict';
  const AG = window.AG, { ui, me, player, library } = AG, { h, icon, glyph, iconButton, cover, picture, press, toast, sheet, close, item, clock, count, plain, same, web } = ui, prefs = me.prefs;
  const enc = encodeURIComponent, go = path => AG.go(path), photo = i => i === 5 ? 'assets/flowers.webp' : `assets/${i}.webp`;
  const to = { artist: name => 'artist/' + enc(name), album: a => `album/${enc(a.artist)}/${enc(a.title)}`, song: t => `song/${enc(t.artist)}/${enc(t.title)}`, playlist: p => 'playlist/' + p.id, mix: m => 'mix/' + m.id };
  const isNow = t => !!player.current && player.current.id === t.id, year = d => /\d{4}/.exec(d || '')?.[0] || '';
  const known = new Map(), remember = t => { known.set(plain(t.artist) + '|' + plain(t.title), t); if (known.size > 300) known.delete(known.keys().next().value); return t; };
  let life = new AbortController(); // stops requests of a page that was left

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
  function row(track, list, { n, from = '', album = true, extra } = {}) {
    if (!track.store) return factRow(track);
    const main = h('button.row-main', { 'aria-label': `Play ${track.title} by ${track.artist}`, onclick: () => toggleOr(track, list, from) }, n ? h('span.num', { 'aria-hidden': 'true' }, String(n)) : h('span.thumb', {}, cover(track)), h('span.names', {}, h('b', {}, track.title), h('small', {}, track.artist)));
    const el = h('div.row.syncs', {}, main, album ? h('span.of', {}, track.album ? link(track.album, to.album({ artist: track.artist, title: track.album })) : '') : null, track.video ? h('span.has', { title: 'Has a video' }, glyph('film')) : null, extra || heart(track), h('span.time', {}, track.duration ? clock(track.duration) : ''), iconButton('more', `Options for ${track.title}`, () => options(track), '.more'));
    el.sync = () => { const on = isNow(track); el.classList.toggle('current', on); const has = main.querySelector('.eq'); if (on && !has) (main.querySelector('.thumb') || main.firstChild).append(bars()); else if (!on) has?.remove(); }; el.sync();
    el.oncontextmenu = e => { e.preventDefault(); options(track); }; return el;
  }
  // A song without a recording here. It opens its own page, where the official video plays.
  function factRow(t, { rank, n, album = true } = {}) {
    remember(t); const el = h('div.row.fact', {}, h('a.row-main', { href: '#/' + to.song(t), 'aria-label': `Open ${t.title} by ${t.artist}` }, n ? h('span.num', { 'aria-hidden': 'true' }, String(n)) : null, h('span.thumb', {}, cover({ ...t, kind: 'song' })), h('span.names', {}, h('b', {}, t.title), h('small', {}, t.artist + (rank ? ` · No. ${rank} today` : '')))), album ? h('span.of', {}, t.album ? link(t.album.replace(/ - (Single|EP)$/, ''), to.album({ artist: t.artist, title: t.album.replace(/ - (Single|EP)$/, '') })) : '') : null, t.id ? heart(t) : null, h('span.time', {}, t.durationMs ? clock(t.durationMs / 1000) : ''), t.id ? iconButton('more', `Options for ${t.title}`, () => options(t), '.more') : null);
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
  function film(t, list, big) {
    const video = h('video', { muted: true, playsInline: true, preload: 'none', tabIndex: -1 }), el = h('button.film-tile' + (big ? '.big' : ''), { 'aria-label': `Watch ${t.title} by ${t.artist}`, onclick: () => { AG.from = 'Music videos'; player.setMode('video'); player.play(t, list); AG.now.open(); } }, h('span.frame', {}, t.poster ? h('img.art.poster', { src: t.poster, alt: '', loading: 'lazy' }) : cover(t), video, h('span.length', {}, t.duration ? clock(t.duration) : '')), h('b', {}, t.title), h('small', {}, t.artist));
    // The picture is a real frame of the video, fetched only when the tile is on screen.
    el.show = async () => { if (t.poster) return; const url = await library.url(t, 'video'); if (!url || video.src) return; video.preload = 'metadata'; video.src = url; video.onloadedmetadata = () => { video.currentTime = Math.min(video.duration * .3, 60); }; video.onseeked = () => el.classList.add('ready'); };
    seen.observe(el); return el;
  }
  const seen = new IntersectionObserver(list => { for (const e of list) if (e.isIntersecting) { seen.unobserve(e.target); e.target.show?.(); } }, { rootMargin: '150px' });
  const waiting = (n, cls = 'rows') => h('div.skeleton.' + cls, { 'aria-hidden': 'true' }, Array.from({ length: n }, () => h('i')));
  const empty = (title, text, ...actions) => h('div.empty', {}, h('h2', {}, title), h('p', {}, text), actions.length ? h('div.actions', {}, actions) : null);

  // ---------- Song options ----------
  function options(track) {
    if (!track) return; const mine = track.store === 'browser', here = !!track.store, now = isNow(track), then = fn => () => { close(); fn(); };
    const who = document.createDocumentFragment(); who.append(cover(track), h('div', {}, h('b', {}, track.title), h('small', {}, [track.artist, track.album].filter(Boolean).join(' · '))));
    sheet(who,
      item('heart', me.liked(track) ? 'Remove from favorites' : 'Add to favorites', then(() => { toast(me.like(track) ? 'Added to your favorites' : 'Removed from your favorites'); })),
      item('plus', 'Add to a playlist', () => pickPlaylist(track)),
      here && !now && item('next', 'Play next', then(() => { player.playNext(me.keep(track)); toast('Plays next'); })), here && !now && item('queue', 'Add to queue', then(() => { player.add(me.keep(track)); toast('Added to the queue'); })),
      now && item('mark', 'Save this moment', then(() => { me.memories.add(track, player.songTime); toast(`Saved ${clock(player.songTime)} to your moments`, 'View', () => go('library/moments')); })),
      now && item('type', 'Lyrics and timing', () => AG.now.lyricSheet()), now && track.video && item('film', 'Video timing', () => AG.now.videoSheet()), now && item('moon', 'Sleep timer', () => sleepSheet()),
      item('person', 'Go to artist', then(() => go(to.artist(track.artist)))), track.album && item('album', 'Go to album', then(() => go(to.album({ artist: track.artist, title: track.album })))),
      mine && item('pen', 'Edit details', () => edit(track)), item('info', 'Song credits', () => credits(track)));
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
    form.append(h('div.actions.wrap', {}, put(t.art ? 'Change artwork' : 'Add artwork', 'art', 'image/*'), put(t.video ? 'Change video' : 'Add video', 'video', 'video/*,.mp4,.webm,.mov'), put(t.lines ? 'Change lyrics' : 'Add lyrics', 'lines', '.lrc,.txt')), h('div.actions', {}, h('button.btn.warn', { onclick: async () => { if (await ui.confirm('Remove this song?', `“${t.title}” will be removed from this browser. Your original file is not touched.`, 'Remove')) { await library.remove(t.id); toast('Removed'); if (location.hash.includes('song')) go('library'); } } }, 'Remove song'), h('button.btn.solid', { type: 'submit' }, 'Save')));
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
    const films = all.filter(t => t.video); add(films, 1, l => shelf('Music videos', l.length === 1 ? h('div.cinema', {}, film(l[0], l, true)) : strip('films', l.map(t => film(t, l)))));
    add(me.forgotten().slice(0, 8), 3, l => shelf('Forgotten favorites', strip('small', l.map(t => songTile(t, l, 'Forgotten favorites')))));
    const night = me.mix('late-night-in-cebu'); if (night.tracks.length > 4) { const l = night.tracks.slice(0, 6), band = h('section.band', { 'aria-label': 'Late-night listening' }, h('img', { src: photo(late ? 4 : 2), alt: '', loading: 'lazy' }), h('div', {}, h('h2', {}, 'Late-night listening'), h('p', {}, late ? 'The city is asleep. Keep it low.' : 'Save these for after dark.'), playButton(night.tracks, 'Late-night listening', '.wide.light')), rows(l, 'Late-night listening', { album: false })); page.append(band); }
    return page;
  }
  const day = new Date().toDateString(), order = text => { let x = 7; for (const c of day + text) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x; };

  // ---------- Search ----------
  const MOODS = [['Night drive', 'drive', 0], ['Golden hour', 'golden', 1], ['Focus', 'focus', 4], ['Heart', 'heart', 5], ['Nostalgia', 'nostalgia', 3], ['After midnight', 'night', 2]], FILTERS = [['all', 'All'], ['songs', 'Songs'], ['artists', 'Artists'], ['albums', 'Albums'], ['videos', 'Videos']];
  let filter = 'all';
  // One page for a song, an artist or an album. AG.find decides what was meant and in which order it is shown.
  const SORTS = [['relevant', 'Most relevant'], ['popular', 'Most popular now'], ['newest', 'Recently released'], ['artist', 'Artist'], ['az', 'Alphabetical']]; let sortBy = 'relevant', last = { q: '', found: null };
  function search(path) {
    let q = ''; try { q = decodeURIComponent(path[0] || '').slice(0, 120); } catch { /* a broken link */ }
    const field = h('input', { type: 'search', value: q, placeholder: 'What do you want to hear?', 'aria-label': 'Search songs, artists and albums', autocomplete: 'off', maxLength: 120, spellcheck: false }), clear = iconButton('x', 'Clear search', () => { field.value = ''; field.oninput(); field.focus(); }, '.clear'), body = h('div.results'), status = h('p.sr', { role: 'status' });
    const chips = h('div.chips', { role: 'group', 'aria-label': 'Show' }), sorter = h('select.sort', { 'aria-label': 'Sort songs', onchange: () => { sortBy = sorter.value; draw(); } }), bar = h('div.search-bar', {}, chips, sorter), hints = h('div.hints', { role: 'group', 'aria-label': 'Suggestions' });
    let run = 0, timer, stop, state = 'idle', found = last.q === q ? last.found : null, all = false;
    async function ask(query) {
      const mine = ++run; stop?.abort(); stop = new AbortController(); const { signal } = stop, here = me.find(query).songs, taste = me.taste(), gone = () => mine !== run; life.signal.addEventListener('abort', () => stop.abort(), { once: true });
      const show = (r, how = 'done') => { if (gone()) return; found = r; last = { q: query, found: r }; state = how; draw(); }; if (!last.found || last.q !== query) { state = 'loading'; draw(); }
      if (!prefs.get('online')) return show(AG.find.arrange(query, { library: here, taste }));
      const open = Promise.resolve(AG.open?.search(query, { signal, limit: 20 })).then(l => l || [], () => []);
      try {
        const first = await AG.find.explore(query, { signal, library: here, taste }); show(first);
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
      chips.replaceChildren(...FILTERS.map(([id, name]) => { const b = h('button', { onclick: () => { filter = id; draw(); } }, name); press(b, filter === id); return b; }));
      const busy = state === 'loading'; body.setAttribute('aria-busy', String(busy)); if (!found) { sorter.hidden = true; body.replaceChildren(waiting(6)); status.textContent = 'Searching'; return; }
      const f = found, ranked = f.ranks.size > 0, how = sortBy === 'popular' && !ranked ? 'relevant' : sortBy; sorter.replaceChildren(...SORTS.filter(s => s[0] !== 'popular' || ranked).map(([v, t]) => new Option(t, v, false, v === how))); sorter.hidden = !['all', 'songs'].includes(filter) || f.songs.length + (f.star?.songs.length || 0) < 2;
      const songs = AG.find.sort(f.songs, how, f), top = f.top, lead = top?.kind === 'song' ? top.song : null, page = [], from = `Results for ${query}`, wants = x => filter === 'all' || filter === x, here = me.find(query);
      const star = f.star, popular = star ? AG.find.sort(star.songs, how, f) : [], put = (list, more) => songRows(list, from, { found: f, ...more }); for (const a of f.albums) known.set(plain(a.artist) + '|album:' + plain(a.title), { ...a, album: a.title, albumId: '' });
      if (f.corrected && f.top) page.push(h('p.meant', {}, 'Showing results for ', h('b', {}, f.corrected)));
      const favorites = () => star && popular.length ? shelf(`Popular songs by ${star.name}`, h('div', {}, put(all ? popular : popular.slice(0, 5), { album: !!lead }), popular.length > 5 ? h('button.see.all', { onclick: () => { all = !all; draw(); } }, all ? 'Show fewer' : `Show all ${popular.length}`) : null)) : null;
      if (filter === 'all') {
        if (top) { const rest = songs.filter(t => t !== lead), byStar = !lead && popular.length; page.push(h('div.top', {}, topResult(top, f), byStar ? favorites() : rest.length ? shelf('Songs', put(rest.slice(0, 5), { album: false })) : null)); if (byStar) { if (songs.length) page.push(shelf('Songs', put(songs.slice(0, 5)))); } else if (rest.length > 5) page.push(shelf('More songs', h('div.two', {}, put(rest.slice(5, 11), { album: false })))); }
        if (f.artists.length > (lead ? 0 : 1)) page.push(shelf('Artists', strip('people', f.artists.slice(0, 10).map(artistTile)))); if (lead) page.push(favorites());
        if (f.albums.length) page.push(shelf('Albums', strip('covers', f.albums.slice(0, 12).map(recordTile)), { more: f.albums.length > 6 ? h('button.see', { onclick: () => { filter = 'albums'; draw(); } }, 'See all') : null }));
        if (here.videos.length) page.push(shelf('Music videos', h('div.grid.films', {}, here.videos.slice(0, 4).map(t => film(t, here.videos))))); else if (top && prefs.get('online')) page.push(shelf('Music videos', h('button.btn', { onclick: () => { filter = 'videos'; draw(); } }, glyph('film'), lead ? `Videos of ${lead.title}` : `Videos by ${top.name}`)));
        if (here.playlists.length) page.push(shelf('Playlists', h('div.grid', {}, here.playlists.slice(0, 4).map(p => p.kind === 'mix' ? mixTile(p) : playlistTile(p)))));
        const mood = lead || star?.songs[0], like = mood ? me.similar({ id: mood.id, artist: mood.artist, genre: GENRE[mood.genre] || mood.genre, moods: mood.moods || [] }, 12).filter(t => !songs.includes(t)).slice(0, 6) : []; if (like.length > 3) page.push(shelf('You might also like', h('div.two', {}, rows(like, 'You might also like', { album: false })), { note: 'Full songs you can play right here.' }));
      }
      if (filter === 'songs') { const list = AG.find.sort([...f.songs, ...(star?.songs || []).filter(t => !f.songs.includes(t))], how, f); if (list.length) page.push(shelf('Songs', put(list))); }
      if (filter === 'artists' && f.artists.length) page.push(shelf('Artists', h('div.grid.people', {}, f.artists.map(artistTile))));
      if (filter === 'albums' && f.albums.length) page.push(shelf('Albums', h('div.grid', {}, f.albums.map(recordTile))));
      if (filter === 'videos') { if (here.videos.length) page.push(shelf('Your videos', h('div.grid.films', {}, here.videos.map(t => film(t, here.videos))))); const t = lead || star?.songs[0] || f.songs[0]; if (t && prefs.get('online')) page.push(videosOf(t)); }
      if (state === 'failed') page.unshift(h('p.meant', { role: 'status' }, 'The wider search is resting, so this is only what is already here. ', h('button', { onclick: () => ask(query) }, 'Try again')));
      if (!page.some(x => x && !x.matches?.('.meant'))) page.push(state === 'failed' ? '' : empty(`Nothing for “${query}”`, filter === 'all' ? 'Check the spelling, or try the name of the artist.' : 'Try another filter.'));
      body.replaceChildren(...page.filter(Boolean)); status.textContent = busy ? 'Searching' : `${count(f.songs.length, 'song')}, ${count(f.artists.length, 'artist')}, ${count(f.albums.length, 'album')}`;
    }
    // Waits for a pause in typing, unless the answer is already on this device.
    field.oninput = (e, now) => { const query = field.value.trim(); AG.replace('search' + (query ? '/' + enc(query) : '')); clearTimeout(timer); stop?.abort(); run++; all = false; suggest(); const enough = query.length > 1 || /[^\x00-\u024f]/.test(query); if (!query) { filter = 'all'; sortBy = 'relevant'; found = null; } state = enough ? 'loading' : 'idle'; draw(); if (enough) timer = setTimeout(ask, now || AG.quick.hasSearch(query) ? 0 : 260, query); };
    field.onkeydown = e => { if (e.key === 'ArrowDown') { e.preventDefault(); body.querySelector('button,a')?.focus(); } if (e.key === 'Enter') { me.searched.add(field.value); clearTimeout(timer); if (state === 'loading' && field.value.trim()) ask(field.value.trim()); field.blur(); } if (e.key === 'Escape' && field.value) { e.stopPropagation(); clear.click(); } };
    body.addEventListener('click', e => { if (field.value.trim() && e.target.closest('a,button')) me.searched.add(found?.corrected || field.value); });
    body.addEventListener('keydown', e => { if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return; const list = [...body.querySelectorAll('.row-main,.top-result h2 a,.tile a')], i = list.indexOf(document.activeElement); if (i < 0) return; e.preventDefault(); e.stopPropagation(); const next = list[i + (e.key === 'ArrowDown' ? 1 : -1)]; next ? next.focus() : e.key === 'ArrowUp' && field.focus(); });
    const page = h('div.page.search', {}, h('h1.sr', {}, 'Search'), h('div.search-field', {}, glyph('search'), field, clear), hints, bar, status, body); hints.hidden = true; draw(); if (q) ask(q); if (prefs.get('online')) AG.find.charts();
    page.ready = () => { if (!ui.phone.matches || AG.typed) field.focus({ preventScroll: true }); AG.typed = false; }; page.sync = () => { if (!field.value.trim()) draw(); }; return page;
  }
  const GENRE = { 'R&B/Soul': 'R&B', 'Hip-Hop/Rap': 'Trip-hop', Pop: 'Synth-pop', 'Singer/Songwriter': 'Indie folk' };
  // Songs that play here and songs that open their official video, in one list. The player only ever gets the first kind.
  function songRows(list, from, { found, ...more } = {}) { const here = list.filter(t => t.store); return h('div.rows', {}, list.map((t, i) => { const rank = found?.ranks.get(t); return t.store ? row(t, here, { from, ...more, ...(more.numbered && { n: i + 1 }) }) : factRow(t, { rank, ...more, ...(more.numbered && { n: i + 1 }) }); })); }
  const recordTile = a => tile({ title: a.title, sub: [a.artist, year(a.releaseDate) || a.year].filter(Boolean).join(' · '), href: to.album(a), track: { ...a, kind: 'album', album: a.title, artwork: a.artwork || a.cover?.artwork }, list: a.tracks });
  // The only listening figure shown: the place in Apple Music's daily list of a country.
  const placeOf = (rank, found) => { let where = found?.chart?.country || ''; try { where = new Intl.DisplayNames(['en'], { type: 'region' }).of(where); } catch { /* keep the letters */ } return h('span.badge', { title: 'From Apple Music’s daily list of the most played songs' }, `No. ${rank} today${where ? ' in ' + (/^(Philippines|United|Netherlands)/.test(where) ? 'the ' : '') + where : ''}`); };
  function topResult(top, found) {
    const person = top.kind === 'artist', t = person ? top.cover : top.song, here = person ? me.byArtist(top.name) : t.store ? [t, ...found.songs.filter(x => x.store && x !== t)] : [], href = '#/' + (person ? to.artist(top.name) : to.song(t)); if (!person && !t.store) remember(t);
    const facts = person ? ['Artist', t.genre] : [t.album && link(t.album.replace(/ - (Single|EP)$/, ''), to.album({ artist: t.artist, title: t.album.replace(/ - (Single|EP)$/, '') })), year(t.releaseDate) || t.year, t.duration ? clock(t.duration) : t.durationMs ? clock(t.durationMs / 1000) : null];
    const follow = person && h('button.btn', { onclick: () => { const on = me.follows.toggle(top.name); label(on); toast(on ? `Following ${top.name}` : `Not following ${top.name} anymore`); } }), label = on => { follow.textContent = on ? 'Following' : 'Follow'; press(follow, on); }; if (person) label(me.follows.has(top.name));
    const play = here.length ? playButton(here, person ? top.name : t.title, '.wide.light') : person ? null : iconButton('play', `Play the official video of ${t.title}`, () => { AG.wanted = plain(t.artist) + '|' + plain(t.title); go(to.song(t)); }, '.play.wide.light');
    const el = h('article.top-result', { 'aria-label': 'Top result' }, h('a.pic' + (person ? '.round' : ''), { href, tabIndex: -1, 'aria-hidden': 'true' }, cover({ ...t, kind: 'song' })), h('div.top-text', {}, h('small', {}, 'Top result'), h('h2', {}, h('a', { href }, person ? top.name : t.title)), person ? null : h('p.by', {}, link(t.artist, to.artist(t.artist))), h('p', {}, facts.filter(Boolean).flatMap((x, i) => i ? [' · ', x] : [x])), top.rank ? placeOf(top.rank, found) : null,
      h('div.actions', {}, play, person ? [follow, link('Open artist', to.artist(top.name), '.btn')] : [heart(t), iconButton('plus', `Add ${t.title} to a playlist`, () => pickPlaylist(t)), iconButton('more', `Options for ${t.title}`, () => options(t))])));
    glow(el, t); return el;
  }
  // Official videos of one song, looked up only when somebody asks for them. YouTube's results keep their own order and names.
  function videosOf(t) {
    const box = h('div', {}, waiting(3)), none = text => box.replaceChildren(h('p.unavailable', {}, text)), { signal } = life; if (!AG.discover.getMusicVideos) none('No videos found.');
    else AG.discover.getMusicVideos(t, { signal }).then(r => { const list = (r.videos || []).filter(v => v.videoId), best = AG.video.best(list); if (!list.length) return none('No official video was found for this song.'); remember(t);
      box.replaceChildren(h('div.grid.films', {}, list.map(v => { const here = v === best, pic = h('span.frame', {}, h('img.art.poster', { src: web(v.thumbnail) || '', alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }), h('span.length', {}, v.durationSeconds ? clock(v.durationSeconds) : '')); return h('a.film-tile', here ? { href: '#/' + to.song(t) } : { href: 'https://www.youtube.com/watch?v=' + enc(v.videoId), target: '_blank', rel: 'noopener noreferrer' }, pic, h('b', {}, v.title), h('small', {}, `${v.channel} · ${here ? 'Plays here' : 'Opens YouTube'}`)); }))); }).catch(() => { if (!signal.aborted) none('Videos cannot be looked up right now. Try again later.'); });
    return shelf(`Videos of ${t.title}`, box, { note: 'From YouTube, in YouTube’s order.' });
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
    Promise.resolve(AG.quick?.album ? AG.quick.album(ask, how).catch(e => e.code === 'not_found' ? listed() : Promise.reject(e)) : AG.discover.getAlbumDetails(ask, { signal: life.signal })).then(r => { const x = r.album || r; if (!x.tracks?.length) throw new Error(); const list = x.tracks.map(t => ({ ...t, artist: t.artist || x.artist || artist, album: x.title || title, artwork: x.artwork || seenSong?.artwork })).map(t => AG.open?.resolve(t, me.tracks)?.track || t); top.replaceChildren(head({ kind: 'Album', title: x.title || title, text: link(artist, to.artist(artist)), facts: [year(x.releaseDate), count(list.length, 'song')].filter(Boolean).join(' · '), art: cover({ title, album: title, artwork: x.artwork || seenSong?.artwork }), tracks: list.filter(t => t.store) })); body.replaceChildren(list.some(t => t.store) ? '' : h('p.unavailable', {}, 'Open a song to watch its official video.'), h('div.rows', {}, list.map(t => t.store ? row(t, list.filter(x => x.store), { album: false }) : factRow(t)))); alike(page, { artist, title, id: '' }); }).catch(() => { if (life.signal.aborted) return; body.replaceChildren(h('p.unavailable', {}, 'This album could not be found right now.')); alike(page, { artist, title, id: '' }); });
    return page;
  }
  function alike(page, t, title = 'You might like') { const l = me.similar({ moods: [], ...t }, 8); if (l.length > 3) page.append(shelf(title, h('div.two', {}, rows(l, title, { album: false })))); }

  function artist(path) {
    let name = ''; try { name = decodeURIComponent(path[0] || '').slice(0, 120); } catch { /* a broken link */ } if (!name) return missing();
    const list = me.byArtist(name).sort((a, b) => (me.stats[b.id]?.plays || 0) - (me.stats[a.id]?.plays || 0)), entry = AG.catalog.artists.find(x => same(x.name, name)), page = h('div.page'), { signal } = life; name = list[0]?.artist || name;
    const follow = h('button.btn', { onclick: () => { const on = me.follows.toggle(name); draw(); toast(on ? `Following ${name}` : `Not following ${name} anymore`); } }), draw = () => { const on = me.follows.has(name); follow.textContent = on ? 'Following' : 'Follow'; press(follow, on); }; draw();
    const demo = list.find(t => t.store === 'demo'), seen = [...known.values()].find(t => same(t.artist, name)), online = prefs.get('online') && !demo && AG.quick?.artist, top = h('div'), more = h('div'), about = h('div'), related = h('div');
    const title = (cover, genre) => { const el = head({ title: name, facts: [list.length ? count(list.length, 'song') + ' to play here' : null, genre].filter(Boolean).join(' · ') || null, art: demo || entry?.banner ? null : portrait(name, list.find(t => t.art) || cover), image: entry?.banner || (demo && photo(demo.scene)), round: true, tracks: list, actions: follow }); if (cover && !list.length && !entry?.banner) glow(el, cover); top.replaceChildren(el); }; title(seen, seen?.genre); page.append(top);
    if (list.length) page.append(shelf(online ? 'Play here' : 'Songs', rows(list.slice(0, 8), name))); const albums = me.albums(list); if (albums.length) page.append(shelf(online ? 'Albums to play here' : 'Albums', strip('covers', albums.map(albumTile)))); const films = list.filter(t => t.video); if (films.length) page.append(shelf('Videos', h('div.grid.films', {}, films.map(t => film(t, films))))); page.append(more, about, related);
    const offline = () => { const rest = (AG.catalog.index[entry?.name] || []).filter(([t]) => !list.some(x => AG.match.sameTitle(x.title, t))); more.replaceChildren(rest.length ? shelf(list.length ? 'More songs' : 'Songs', h('div.rows', {}, rest.map(([t, al, y]) => factRow({ title: t, artist: name, album: al, releaseDate: y })))) : list.length ? '' : h('p.unavailable', {}, `Songs by ${name} cannot be looked up right now.`)); };
    if (online) { more.append(waiting(5)); Promise.all([AG.quick.artist(name, { signal, enrich: false }), Promise.race([AG.find.charts(), new Promise(ok => setTimeout(ok, 1200, null))])]).then(([a, chart]) => {
      const place = new Map(a.topSongs.map(t => [t, chart?.rank(t)]).filter(x => x[1])), popular = [...a.topSongs].filter(t => !t.versions?.some(v => v !== 'remaster')).sort((x, y) => (place.get(x) || 999) - (place.get(y) || 999)), found = { ranks: place, chart }, out = []; if (popular[0]) title(popular[0], a.genre);
      const box = h('div'), show = all => box.replaceChildren(songRows(popular.slice(0, all ? 50 : 5), name, { found, numbered: true }), popular.length > 5 ? h('button.see.all', { onclick: () => show(!all) }, all ? 'Show fewer' : `Show all ${popular.length}`) : ''); show(false); if (popular.length) out.push(shelf('Popular songs', box, { note: place.size ? 'Today’s most played first, then Apple Music’s order.' : 'In Apple Music’s order.' }));
      for (const x of [...a.albums, ...a.singles]) known.set(plain(x.artist) + '|album:' + plain(x.title), { ...x, album: x.title, albumId: '' }); const newest = [...a.albums, ...a.singles].sort((x, y) => y.releaseDate.localeCompare(x.releaseDate))[0];
      if (newest) { const day = new Date(newest.releaseDate); out.push(shelf('Latest release', h('a.latest', { href: '#/' + to.album(newest) }, h('span.pic', {}, cover({ ...newest, album: newest.title })), h('span', {}, h('small', {}, newest.releaseType), h('b', {}, newest.title), h('small', {}, [isNaN(day) ? '' : day.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }), newest.trackCount && count(newest.trackCount, 'song')].filter(Boolean).join(' · ')))))); }
      if (a.albums.length) out.push(shelf('Albums', strip('covers', a.albums.map(recordTile)))); if (a.singles.length) out.push(shelf('Singles and EPs', strip('covers', a.singles.map(recordTile))));
      const together = popular.filter(t => t.featuredArtists?.length || !same(t.artist, name)).slice(0, 6); if (together.length > 1) out.push(shelf('With other artists', h('div.two', {}, songRows(together, name, { found, album: false }))));
      if (popular[0] && !films.length) { const videos = h('div', {}, h('button.btn', { onclick: () => videos.replaceWith(videosOf(popular[0])) }, glyph('film'), `Videos of ${popular[0].title}`)); out.push(h('div.videos-of', {}, videos)); }
      more.replaceChildren(...out);
      // Other names with the same kind of music in today's list. Nothing is guessed.
      const names = new Set([plain(name)]), near = (chart?.list || []).filter(t => t.genre && t.genre === a.genre && !/,|&/.test(t.artist) && !names.has(plain(t.artist)) && names.add(plain(t.artist))).slice(0, 10); if (near.length > 2 && !related.childNodes.length) related.append(shelf('You might also like', strip('people', near.map(t => artistTile({ name: t.artist, cover: t }))), { note: `More ${a.genre} that is played a lot today.` }));
    }).catch(() => { if (!signal.aborted) offline(); }); } else if (!demo) offline();
    if (!online || demo) { const near = me.artists().filter(a => !same(a.name, name)).map(a => [a, a.tracks.some(t => list.some(x => x.genre && x.genre === t.genre)) ? 1 : 0]).sort((a, b) => b[1] - a[1] || order(a[0].name) - order(b[0].name)).slice(0, 8).map(x => x[0]); if (near.length > 2) related.append(shelf('Similar artists', strip('people', near.map(artistTile)))); }
    if (prefs.get('online') && !demo) AG.discover.getArtistDetails(name, { signal: life.signal }).then(r => { const a = r.artist || r; if (!a.biography?.text) return; const out = (text, url) => web(url) ? h('a', { href: web(url), target: '_blank', rel: 'noopener noreferrer' }, text) : text; about.append(shelf('About', h('div.bio', {}, web(a.photo?.url) ? h('img', { src: web(a.photo.url), alt: name, loading: 'lazy', referrerPolicy: 'no-referrer' }) : null, h('div', {}, h('p', {}, a.biography.text), h('p.fine', {}, 'From ', out(a.biography.source, a.biography.url), a.biography.license ? `, ${a.biography.license}` : '', a.photo?.credit ? [' · Photo: ', out(a.photo.credit, a.photo.source), a.photo.license ? `, ${a.photo.license}` : ''] : ''))))); }).catch(() => {});
    return page;
  }

  // The artist's own video in YouTube's visible player, for a song that has no recording here. Nothing starts before a press.
  function clip(t, box) {
    const signal = life.signal, note = (text, id) => box.replaceChildren(h('p.unavailable', {}, text + ' If you own it, you can ', h('button', { onclick: AG.addMusic }, 'add your own copy'), '.', id ? [' ', h('a', { href: 'https://www.youtube.com/watch?v=' + id, target: '_blank', rel: 'noopener noreferrer' }, 'Open on YouTube')] : null)), nothing = () => note('This song is not here to play yet.');
    if (!prefs.get('online') || !AG.discover.getMusicVideos) return nothing();
    // Record labels refuse their videos on a bare number address. The same page by its name works.
    if (location.hostname === '127.0.0.1') return box.replaceChildren(h('p.unavailable', {}, 'Official videos do not play at this address. ', h('a', { href: `http://localhost:${location.port}/${location.hash}` }, 'Open this song at the right address'), '.'));
    const wanted = AG.wanted === plain(t.artist) + '|' + plain(t.title); AG.wanted = null; box.replaceChildren(h('p.quietly', { role: 'status' }, 'Looking for the official video'));
    const length = t.durationMs || t.duration ? Promise.resolve(t) : AG.quick.search(`${t.title} ${t.artist}`, { signal }).then(r => r.results.find(x => AG.quick.sameSong(x, t)) || t, () => t);
    length.then(x => AG.discover.getMusicVideos({ ...x, title: t.title, artist: t.artist }, { signal })).then(r => {
      if (signal.aborted) return; const v = AG.video.best(r.videos), own = (r.videos || []).find(x => x.fromArtistChannel); if (!v) return own ? note({ region_restricted: 'The official video is not available in your country.', age_restricted: 'The official video needs a YouTube account.', not_embeddable: 'The artist only shows this video on YouTube.' }[AG.video.availability(own)] || 'This song is not here to play yet.', AG.video.availability(own) === 'region_restricted' ? null : own.videoId) : nothing();
      const host = h('div.tube'), says = h('p.quietly', { role: 'status' }), now = h('span', {}, '0:00'), all = h('span', {}, clock(v.durationSeconds || 0)); let held = false;
      const button = h('button.play', { onclick: () => { if (!film.playing) host.scrollIntoView({ block: 'nearest' }); film.toggle(); } }), seek = h('input.slide', { type: 'range', min: 0, max: 1000, step: 1, value: 0, 'aria-label': 'Position in the video', oninput: () => { held = true; seek.style.setProperty('--at', seek.value / 1000); now.textContent = clock(seek.value / 1000 * film.duration); }, onchange: () => { held = false; film.seek(seek.value / 1000 * film.duration); } }), loud = h('input.slide.loud', { type: 'range', min: 0, max: 100, value: Math.round((player.volume ?? 1) * 100), 'aria-label': 'Volume of the video', oninput: () => { film.volume = loud.value / 100; loud.style.setProperty('--at', loud.value / 100); } });
      const paint = f => { const d = f.duration, at = f.time; ui.setIcon(button, f.playing ? 'pause' : 'play', (f.playing ? 'Pause ' : 'Play ') + t.title); if (!held) { seek.value = d ? at / d * 1000 : 0; seek.style.setProperty('--at', d ? at / d : 0); now.textContent = clock(at); } if (d) all.textContent = clock(d); };
      const followers = new Set(); const film = AG.video.create(host, { onTime: paint, onState: f => { paint(f); for (const fn of followers) fn(); says.replaceChildren(f.error ? f.error.message + ' ' : f.state === 'blocked' ? 'Press play in the video to start it.' : ''); if (['not_embeddable', 'unavailable'].includes(f.error?.name)) says.append(h('a', { href: 'https://www.youtube.com/watch?v=' + v.videoId, target: '_blank', rel: 'noopener noreferrer' }, 'Open on YouTube')); } });
      // Live Lyrics fill the page around the player. The player stays where it is, whole and visible, and its own time moves the words.
      let around = null; const key = 'offsetyt:' + v.videoId, live = h('button.btn.live-b', { onclick: async () => {
        live.disabled = true; let lines = null, looked = false; try { await AG.now.loadLive(); } catch { toast('Live Lyrics could not be loaded. Check your connection.'); return; } finally { live.disabled = false; } if (signal.aborted || around) return;
        const facts = { id: 'yt:' + v.videoId, title: t.title, artist: t.artist, colors: t.colors || null, image: t.artwork || null, duration: v.durationSeconds || 0 }, dress = () => box.classList.toggle('lit', !!AG.live.themes[AG.live.prefs.get('theme')].light), off = AG.live.prefs.on(dress);
        const shut = () => { if (!around) return; const a = around; around = null; off(); removeEventListener('keydown', leave, true); box.classList.remove('theatre', 'lit'); a.destroy(); live.focus({ preventScroll: true }); }, leave = e => { if (e.key !== 'Escape' || box.querySelector('.lx-set:not([hidden]),.lx-themes:not([hidden])')) return; e.preventDefault(); e.stopPropagation(); shut(); };
        box.classList.add('theatre'); dress(); addEventListener('keydown', leave, true); signal.addEventListener('abort', shut, { once: true });
        around = AG.liveView.beside(box, { source: () => ({ time: film.time + ui.read(key, 0), playing: film.state === 'playing', duration: film.duration, rate: film.rate, levels: null }), song: () => ({ ...facts, lines: lines || [], wordless: looked && !lines?.length }), on: fn => { followers.add(fn); return () => followers.delete(fn); }, offset: () => ui.read(key, 0), setOffset: x => ui.save(key, x), close: shut,
          safe() { const a = box.getBoundingClientRect(), b = host.getBoundingClientRect(), beside = b.right < a.width * .7, low = [...box.children].filter(x => !x.classList.contains('lx-panel') && x.offsetHeight).reduce((m, x) => Math.max(m, x.getBoundingClientRect().bottom - a.top), 0); return beside ? { x: b.right + 24, y: 10, w: a.width - b.right - 40, h: a.height - 60, fill: .92 } : { x: 0, y: low + 6, w: a.width, h: a.height - low - 62, fill: .92 }; } });
        AG.now.wordsFor({ ...t, id: t.id || facts.id }).catch(() => null).then(l => { lines = l; looked = true; around?.paint(); });
      } }, 'Live Lyrics');
      signal.addEventListener('abort', () => film.destroy(), { once: true }); loud.style.setProperty('--at', loud.value / 100); film.volume = loud.value / 100; paint(film);
      box.replaceChildren(host, h('div.tube-deck', {}, button, now, seek, all, loud, live), says, h('p.fine', {}, `${v.channel} on YouTube. `, h('a', { href: 'https://www.youtube.com/t/terms', target: '_blank', rel: 'noopener noreferrer' }, 'YouTube Terms'), ', ', h('a', { href: 'https://policies.google.com/privacy', target: '_blank', rel: 'noopener noreferrer' }, 'Google Privacy Policy'))); film.load(v, { play: wanted });
    }).catch(() => { if (!signal.aborted) nothing(); });
  }

  function song(path) {
    const [a, b] = path.map(x => { try { return decodeURIComponent(x).slice(0, 200); } catch { return ''; } }); if (!a || !b) return missing(); const base = known.get(plain(a) + '|' + plain(b)) || { artist: a, title: b }, track = me.tracks.find(t => same(t.artist, a) && same(t.title, b)) || (base.store ? base : AG.open?.resolve(base, me.tracks)?.track), page = h('div.page'), t = track || base;
    const facts = [t.album && link(t.album, to.album({ artist: t.artist, title: t.album })), t.year || year(t.releaseDate), t.duration ? clock(t.duration) : t.durationMs ? clock(t.durationMs / 1000) : null].filter(Boolean).flatMap((x, i) => i ? [' · ', x] : [x]);
    page.append(head({ kind: 'Song', title: t.title, text: link(t.artist, to.artist(t.artist)), facts, art: cover({ ...t, kind: 'song' }), tracks: track ? [track, ...me.similar(track, 15)] : [], from: t.title, actions: t.id ? [heart(t), iconButton('plus', 'Add to a playlist', () => pickPlaylist(t), '.ring'), iconButton('more', 'Options', () => options(t), '.ring')] : null }));
    if (!track && t.artwork) glow(page.querySelector('.head'), t);
    if (!track) { const box = h('section.clip', { 'aria-label': 'Official video' }); page.append(box);
      // Opened from a link: fetch the cover and album first, then draw the page again.
      if (base.artwork || !prefs.get('online') || !AG.quick) clip(t, box); else { const { signal } = life; AG.quick.search(`${b} ${a}`, { signal }).then(r => r.results.find(x => x.artwork && AG.quick.sameSong(x, base)), () => null).then(x => { if (signal.aborted) return; if (!x) return clip(t, box); known.set(plain(a) + '|' + plain(b), x); page.replaceChildren(...song(path).childNodes); }); }
    } alike(page, t, track ? 'Goes well with this' : 'Play something like it'); return page;
  }

  function mix(path) { const m = me.mix(path[0]); if (!m?.tracks.length) return missing(); return h('div.page', {}, head({ title: m.title, text: m.line, facts: `${count(m.tracks.length, 'song')} · ${long(m.tracks)}`, art: mixCover(m, true), tracks: m.tracks, actions: iconButton('plus', 'Save as a playlist', () => { const p = me.lists.create(m.title, m.tracks); toast('Saved to your playlists', 'View', () => go(to.playlist(p))); }, '.ring') }), rows(m.tracks, m.title)); }
  function likedPage() { const all = me.likedAll(), l = all.filter(t => t.store), page = h('div.page'); page.append(head({ title: 'Liked songs', facts: all.length ? `${count(all.length, 'song')} · ${long(all)}` : null, art: h('span.liked-cover', {}, glyph('heart')), tracks: l }), all.length ? songRows(all, 'Liked songs') : empty('Nothing here yet', 'Tap the heart on a song and it will wait for you here.', link('Find something', 'search', '.btn'))); return page; }

  // ---------- Playlists ----------
  function playlist(path) {
    const p = me.lists.get(path[0]); if (!p) return missing(); const l = me.lists.tracks(p), away = me.lists.facts(p), page = h('div.page');
    page.append(head({ kind: 'Playlist', title: p.name, facts: l.length + away.length ? `${count(l.length + away.length, 'song')} · ${long([...l, ...away])}` : 'No songs yet', art: h('button.change-art', { 'aria-label': 'Change artwork', title: 'Change artwork', onclick: () => choosePicture(art => me.lists.edit(p, { art })) }, playlistCover(p)), tracks: l, from: p.name, actions: iconButton('more', 'Playlist options', () => playlistSheet(p), '.ring') }));
    if (!l.length && !away.length) { page.append(empty('Ready when you are', 'Search for a song and add it from its options.', link('Find songs', 'search', '.btn'))); return page; }
    const box = h('div.rows.sortable', {}, l.map((t, i) => { const el = row(t, l, { from: p.name, extra: iconButton('x', `Remove ${t.title}`, () => { me.lists.take(p, t.id); toast('Removed', 'Undo', () => { me.lists.add(p, t); me.lists.move(p, me.lists.tracks(p).length - 1, i); }); }) }), grip = iconButton('grip', `Move ${t.title}. Use the up and down arrow keys.`, null, '.grip'); el.append(grip); return el; })); if (l.length) page.append(box); sortable(box, (a, b) => me.lists.move(p, a, b));
    if (away.length) page.append(shelf('With their official videos', h('div.rows', {}, away.map(t => { const el = factRow(t); el.querySelector('.heart').replaceWith(iconButton('x', `Remove ${t.title}`, () => { me.lists.take(p, t.id); toast('Removed', 'Undo', () => me.lists.add(p, t)); })); return el; })))); return page;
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
  const ACCENTS = ['#ffac87', '#ee829c', '#b6a1de', '#8fb8e8', '#9fcf9a', '#e8c46a', '#f8f7f5'], ART = [['classic', 'Classic'], ['floating', 'Floating'], ['vinyl', 'Vinyl'], ['cd', 'Rotating CD'], ['fullscreen', 'Fullscreen'], ['cinematic', 'Cinematic']], LINES = [['classic', 'Classic'], ['waveform', 'Waveform'], ['minimal', 'Minimal'], ['rounded', 'Rounded'], ['dotted', 'Dotted']], WORDS = [['immersive', 'Immersive'], ['midnight', 'Midnight'], ['cinema', 'Cinema'], ['letter', 'Love Letter'], ['karaoke', 'Karaoke'], ['floating', 'Floating']];
  const SOUNDS = [['Flat', [0, 0, 0, 0, 0]], ['Warm', [3, 2, 0, -1, -2]], ['Deep bass', [6, 3, 0, 0, 0]], ['Voice', [-2, 0, 3, 3, 0]], ['Bright', [0, 0, 0, 3, 5]], ['Late night', [-3, 0, 1, 1, -3]]];
  function settings() {
    const page = h('div.page.studio-page'), t = player.current || me.tracks[0], line = ui.timeline('Preview position'), pic = h('div.now-art', { data: { style: prefs.get('artwork') } }, AG.now.artwork(t)), back = h('div.pv-back', {}, cover(t)), sample = h('p.pv-line', { data: { style: prefs.get('lyricStyle') } }, h('span', {}, 'Windows down, '), h('b', {}, 'the city turned to embers'));
    const preview = h('aside.preview', { 'aria-label': 'Preview' }, back, pic, sample, h('div.pv-names', {}, h('b', {}, t.title), h('small', {}, t.artist)), line), sections = h('div.sections'); page.append(h('h1', {}, 'Make it yours'), h('div.yours', {}, sections, preview));
    const group = (title, ...c) => sections.append(h('section.group', { 'aria-label': title }, h('h2', {}, title), c)), pick = (list, key, cls, make) => { const box = h('div.' + cls, { role: 'group' }, list.map(([id, name, ...x]) => { const b = h('button', { onclick: () => { prefs.set(key, id); draw(); } }, make ? make(id, ...x) : null, h('span', {}, name)); b.id2 = id; return b; })), draw = () => { for (const b of box.children) press(b, prefs.get(key) === b.id2); }; draw(); return box; };
    const slider = (name, key, min, max, unit = '%') => { const out = h('output', {}, prefs.get(key) + unit), f = h('input.slide', { type: 'range', min, max, value: prefs.get(key), oninput: () => { prefs.set(key, +f.value); out.textContent = f.value + unit; fill(); } }), fill = () => f.style.setProperty('--at', (f.value - min) / (max - min)); fill(); return h('label.slider', {}, h('span', {}, name), f, out); };
    group('Theme', pick(THEMES, 'theme', 'themes', (id, bg, ink) => h('i', { style: bg ? `background:${bg};--dot:${ink}` : '' , className: bg ? '' : 'adaptive' })));
    const dots = h('div.accents', { role: 'group', 'aria-label': 'Accent color' }), dotsDraw = () => dots.replaceChildren(h('button.auto', { onclick: () => { prefs.set('accent', null); dotsDraw(); }, 'aria-pressed': String(!prefs.get('accent')) }, 'From theme'), ...ACCENTS.map((c, i) => h('button', { style: `background:${c}`, 'aria-label': ['Sunset peach', 'Cherry rose', 'Soft lavender', 'Sky', 'Sage', 'Amber', 'White'][i], 'aria-pressed': String(prefs.get('accent') === c), onclick: () => { prefs.set('accent', c); dotsDraw(); } }))); dotsDraw(); group('Accent color', dots);
    group('Artwork', pick(ART, 'artwork', 'arts', id => h('i.now-art', { data: { style: id } }, AG.now.artwork(t))));
    group('Timeline', pick(LINES, 'timeline', 'lines', id => { const x = h('i.timeline.demo', { data: { line: id } }, h('i.rail'), h('i.knob')); x.style.setProperty('--at', .42); return x; }));
    group('Background', slider('Brightness', 'brightness', 20, 100), slider('Blur', 'blur', 0, 100));
    group('Lyrics', pick(WORDS, 'lyricStyle', 'words', id => h('i.word', { data: { style: id } }, 'Aa')), slider('Size', 'lyricSize', 70, 150));
    group('Motion', pick([['full', 'Full'], ['gentle', 'Gentle'], ['off', 'Still']], 'motion', 'chips.free'));
    const EQ = ['Bass', 'Low', 'Mid', 'High', 'Air'], eq = h('div.equalizer'), presets = h('div.chips.free'), drawEq = () => { const g = player.equalizer; eq.replaceChildren(...g.map((v, i) => { const f = h('input', { type: 'range', min: -12, max: 12, step: 1, value: v, 'aria-label': EQ[i], oninput: () => { const next = [...player.equalizer]; next[i] = +f.value; player.equalize(next); f.style.setProperty('--at', (+f.value + 12) / 24); out.textContent = (f.value > 0 ? '+' : '') + f.value; marks(); } }), out = h('output', {}, (v > 0 ? '+' : '') + v); f.style.setProperty('--at', (v + 12) / 24); return h('label', {}, out, f, h('span', {}, EQ[i])); })); marks(); }, marks = () => { const g = String(player.equalizer); for (const b of presets.children) press(b, g === String(b.gains)); }; presets.append(...SOUNDS.map(([name, gains]) => { const b = h('button', { onclick: () => { player.equalize(gains); drawEq(); } }, name); b.gains = gains; return b; })); drawEq(); if (location.protocol !== 'file:') group('Equalizer', presets, eq);
    group('Playback', h('div.settings', {}, toggle('Keep the music going', 'When your queue ends, similar songs follow.', 'autoplay'), h('div.setting', {}, h('div', {}, h('b', {}, 'Sleep timer'), h('p', {}, AG.sleep.on ? AG.sleep.text() : 'Let the music fade out while you fall asleep.')), h('button.btn', { onclick: sleepSheet }, AG.sleep.on ? 'Change' : 'Set'))));
    sections.append(h('div.actions', {}, h('button.btn', { onclick: () => { prefs.reset(); player.equalize(null); AG.render(); toast('Back to the original look'); } }, 'Reset everything')));
    const look = () => { pic.dataset.style = prefs.get('artwork'); sample.dataset.style = prefs.get('lyricStyle'); preview.style.setProperty('--dim', prefs.get('brightness') / 100); preview.style.setProperty('--soft', prefs.get('blur') / 100); }; look(); page.look = look; ui.wave(t).then(w => w && page.style.setProperty('--wave', ui.waveMask(w))); return page;
  }

  // ---------- Showing a page ----------
  const PAGES = { '': home, search, library: libraryPage, liked: likedPage, artist, album, song, playlist, mix, mood, genre, profile, settings }, TITLES = { '': 'Afterglow', search: 'Search', library: 'Library', liked: 'Liked songs', profile: 'Profile', settings: 'Make it yours' };
  function show(name, path) { life.abort(); life = new AbortController(); clearInterval(turning); const el = PAGES[name](path); el.dataset.page = name || 'home'; const title = TITLES[name] || el.querySelector('h1')?.textContent; el.title2 = title; return el; }
  AG.pages = { show, has: name => Object.hasOwn(PAGES, name), hello, face, options, sleepSheet, newPlaylist, playlistCover, sortable, bars, heart, row, to, pickFile, WORDS, credits, momentSaved: () => {} };
})();
