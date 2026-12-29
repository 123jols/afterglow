// The player on screen: the bar that is always there and the Now Playing screen above it. Both show AG.player.now and nothing else.
(() => {
  'use strict';
  const AG = window.AG, { ui, me, player, library } = AG, { $, h, icon, iconButton, setIcon, press, toast, clock, cover, item, sheet, close, read, save, phone } = ui, prefs = me.prefs, body = document.body, root = document.documentElement;
  const bar = $('bar'), now = $('now'), queue = $('queue');
  // What is playing. The older fields are read until the engine offers it in one piece.
  const at = () => player.now || { track: player.current, playing: player.playing, waiting: player.waiting, time: player.time, duration: player.duration };
  const song = () => at().track || player.current;

  // ---------- The parts of the screen ----------
  const ico = (name, label, more = '') => `<button type="button" class="ico" data-icon="${name}" aria-label="${label}" title="${label}" ${more}>${icon(name)}</button>`;
  const transport = play => `<div class="transport">${ico('shuffle', 'Shuffle', 'data-do="shuffle"')}${ico('prev', 'Previous song', 'data-do="prev"')}<button type="button" class="ico" id="${play}" data-do="play" aria-label="Play"></button>${ico('next', 'Next song', 'data-do="next"')}${ico('repeat', 'Repeat', 'data-do="repeat"')}</div>`;
  now.innerHTML = `
<div id="stage" aria-hidden="true"><div id="ambient"></div></div><div id="velvet"></div><div id="shade" aria-hidden="true"></div>
<header class="now-top">${ico('down', 'Close the player', 'id="now-close"')}<p id="now-from"></p>
 <div class="now-tabs" role="tablist" aria-label="Beside the song">${['Lyrics', 'Queue', 'Related'].map(t => `<button type="button" role="tab" id="tab-${t.toLowerCase()}" data-view="${t.toLowerCase()}" aria-controls="panel-${t.toLowerCase()}">${t}</button>`).join('')}</div>
 <div class="now-tools">${ico('list', 'Reading view', 'id="now-read" aria-pressed="false"')}${ico('scenes', 'Background and lettering', 'id="now-themes" aria-expanded="false"')}${ico('tune', 'Lyrics settings', 'id="now-set" aria-expanded="false"')}${ico('more', 'Song options', 'data-do="more" id="now-more-top"')}</div></header>
<div id="scene">
 <div class="now-left"><div id="cover" class="now-art"><span class="disc"><span class="disc-label"></span></span><span class="face"></span></div>
  <div class="now-song"><div class="now-names"><h2 id="now-title"></h2><a id="now-artist"></a><a id="now-album"></a></div>${ico('heart', 'Add to favorites', 'id="now-heart" data-do="heart"')}${ico('more', 'Song options', 'data-do="more" id="now-options"')}</div>
  <p id="now-note" role="status"></p></div>
 <div class="now-right"><div class="now-panel" id="panel-lyrics" role="tabpanel" aria-labelledby="tab-lyrics"></div><div class="now-panel scrolls" id="panel-queue" role="tabpanel" aria-labelledby="tab-queue" hidden></div><div class="now-panel scrolls" id="panel-related" role="tabpanel" aria-labelledby="tab-related" hidden></div></div>
</div>
<div class="now-deck"><div class="now-time"><i id="now-line"></i><span id="now-elapsed">0:00</span><span id="now-left">-0:00</span></div>${transport('now-play')}<div class="now-more">${ico('mic', 'Lyrics', 'data-do="lyrics"')}${ico('full', 'Full screen lyrics', 'data-do="live"')}${ico('queue', 'Queue', 'data-do="queue"')}</div></div>`;
  const expand = $('bar-expand'); expand.dataset.do = 'live'; setIcon(expand, 'full', 'Full screen lyrics'); $('bar-cover').setAttribute('aria-label', 'Open the player');
  const list = h('div.queue-body', {}, h('h3', {}, 'Playing now'), h('div', { id: 'queue-now' }), h('div.queue-next', {}, h('h3', {}, 'Next'), h('button', { id: 'queue-clear', onclick: () => { player.clear(); toast('Queue cleared'); } }, 'Clear')), h('div', { id: 'queue-list' }), h('p', { id: 'queue-empty', hidden: true }, 'Nothing lined up. Similar songs will follow.'));
  queue.replaceChildren(h('header', {}, h('h2', {}, 'Queue'), iconButton('x', 'Close queue', () => showQueue(false))), list);

  let open = false, view = 'art', reading = read('reading', false), shown = null; const following = new Set(), tell = () => { for (const fn of following) fn(); };

  // ---------- Artwork ----------
  const artwork = track => [h('span.disc', {}, h('span.disc-label', {}, track ? cover(track) : null)), h('span.face', {}, track ? cover(track) : null)]; // the small samples in Make it yours
  // Pictures are fetched and decoded before they are needed, also those of the neighbours in the queue, so a cover never comes late or belongs to another song.
  const known = new Map(), keyOf = t => [t.id, t.title, t.art || t.artwork || ''].join('|');
  function warm(t) {
    const key = keyOf(t); if (known.has(key)) return known.get(key); const entry = { url: null }; entry.ready = (async () => { let url = await ui.artUrl(t); const im = new Image(); im.referrerPolicy = 'no-referrer'; im.src = url; try { await im.decode(); } catch { url = ui.sleeve(t.title, t.artist); } entry.image = im; return entry.url = url; })();
    known.set(key, entry); if (known.size > 16) known.delete(known.keys().next().value); return entry;
  }
  function dress(host, t, slow = 520) {
    const key = keyOf(t); if (host.dataset.key === key) return; host.dataset.key = key; const entry = warm(t);
    const put = url => { if (host.dataset.key !== key) return; const had = [...host.querySelectorAll('.art')], img = h('img.art', { alt: '', draggable: false, referrerPolicy: 'no-referrer', src: url }); host.append(img); if (ui.calm() || document.hidden) had.forEach(x => x.remove()); else img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: slow, easing: 'ease' }).finished.finally(() => had.forEach(x => x.remove())).catch(() => {}); };
    if (entry.url) put(entry.url); else { host.querySelectorAll('.art').forEach(x => x.remove()); entry.ready.then(put); }
  }
  const barArt = h('span', { id: 'bar-art' }); $('bar-art').replaceWith(barArt); const face = now.querySelector('.face'), label = now.querySelector('.disc-label');
  async function paint() {
    const t = song(); if (!t) return; if (t.colors) tint(t.colors); dress(barArt, t, 320); dress(face, t); dress(label, t); dress($('ambient'), t, 900);
    const url = await warm(t).ready; if (t !== song()) return; shown = { id: t.id, url }; tell(); const colors = t.colors?.length ? t.colors : await library.colors(url).catch(() => null); if (t !== song()) return; if (colors && !t.colors) { t.colors = colors; tell(); } tint(colors);
    const q = player.queue, i = player.index; for (const n of [q[i + 1], q[i - 1], q[i + 2]]) if (n) warm(n);
    if (prefs.get('timeline') === 'waveform') { root.style.removeProperty('--wave'); root.classList.remove('waved'); const w = await ui.wave(t); if (w && t === song()) { root.style.setProperty('--wave', ui.waveMask(w)); root.classList.add('waved'); } }
  }
  const tint = colors => (colors?.length ? colors : ['#ffac87', '#5d2f3b', '#2c3a5a']).forEach((c, i) => root.style.setProperty('--art' + i, c));

  // ---------- Look ----------
  const LIGHT = ['rosewater', 'silver'];
  function look() {
    const theme = prefs.get('theme'), accent = prefs.get('accent'), light = LIGHT.includes(theme); root.dataset.theme = theme; root.dataset.motion = prefs.get('motion'); root.dataset.line = prefs.get('timeline'); root.classList.toggle('light', light);
    accent ? root.style.setProperty('--accent', light ? `color-mix(in oklab, ${accent} 52%, #1a0d10)` : accent) : root.style.removeProperty('--accent');
    root.style.setProperty('--dim', prefs.get('brightness') / 100); root.style.setProperty('--soft', prefs.get('blur') / 100); root.style.setProperty('--words', prefs.get('lyricSize') / 100);
    $('cover').dataset.style = ['floating', 'vinyl', 'cd'].includes(prefs.get('artwork')) ? prefs.get('artwork') : 'classic'; document.querySelector('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--bg').trim() || '#09090b'; paint();
  }

  // ---------- Song, state and time, the same everywhere ----------
  const small = ui.timeline('Position'), large = ui.timeline('Position'); $('bar-line').replaceWith(small); small.id = 'bar-line'; $('now-line').replaceWith(large); large.id = 'now-line';
  small.onpreview = large.onpreview = t => { $('elapsed').textContent = $('now-elapsed').textContent = clock(t); $('now-left').textContent = '-' + clock(at().duration - t); };
  let begun = false; // a song from the last visit is only offered until it is started
  const hearts = [$('bar-heart'), $('now-heart')], plays = [$('bar-play'), $('now-play')];
  function showTrack() {
    const t = song(), waits = !!t && !begun; bar.hidden = false; body.classList.toggle('has-song', !!t); bar.classList.toggle('idle', !t); for (const el of bar.querySelectorAll('button:not(#mute),input:not(#volume)')) el.disabled = !t; if (!t) { barArt.replaceChildren(); delete barArt.dataset.key; $('bar-title').textContent = 'Nothing playing yet'; $('bar-artist').textContent = 'Choose a song to begin'; $('bar-title').removeAttribute('href'); $('bar-artist').removeAttribute('href'); if (open) AG.go(''); return; }
    for (const p of ['bar', 'now']) { $(p + '-title').textContent = t.title; $(p + '-artist').textContent = t.artist; $(p + '-artist').href = '#/' + AG.pages.to.artist(t.artist); }
    if (waits) $('bar-title').replaceChildren(h('i', { className: 'again' }, 'Continue'), t.title);
    const album = $('now-album'); album.hidden = !t.album || ui.same(t.album, t.title); album.textContent = t.album || ''; if (t.album) album.href = '#/' + AG.pages.to.album({ artist: t.artist, title: t.album });
    now.classList.toggle('long', t.title.length > 24); $('bar-title').href = '#/playing'; $('now-from').textContent = AG.from ? `Playing from ${AG.from}` : '';
    showHeart(); paint(); ask(t); words(); if (view === 'related') related(); if (open) document.title = `${t.title} · ${t.artist}`;
  }
  function showHeart() { const t = song(), on = !!t && me.liked(t); for (const b of hearts) { press(b, on); b.title = on ? 'Remove from favorites' : 'Add to favorites'; b.setAttribute('aria-label', b.title); } }
  function showState() {
    const { playing, waiting } = at(); if (playing && !begun) { begun = true; $('bar-title').querySelector('.again')?.remove(); } body.classList.toggle('playing', playing); body.classList.toggle('waiting', !!waiting); for (const b of plays) setIcon(b, playing ? 'pause' : 'play', playing ? 'Pause' : 'Play');
    const v = player.volume; $('volume').value = v * 100; $('volume').style.setProperty('--at', v); setIcon($('mute'), v ? 'sound' : 'mute', v ? 'Mute' : 'Unmute');
    for (const [id, on] of [['shuffle', player.shuffle], ['repeat', player.repeat]]) for (const b of document.querySelectorAll(`[data-do=${id}]`)) { press(b, on); if (id === 'repeat') { b.classList.toggle('one', on === 2); b.setAttribute('aria-label', ['Repeat', 'Repeat: queue', 'Repeat: this song'][on]); } }
    sync(); awake();
  }
  function showTime() { const { time, duration } = at(); ui.paintLines(time, duration); if (ui.dragging()) return; $('elapsed').textContent = $('now-elapsed').textContent = clock(time); $('length').textContent = clock(duration); $('now-left').textContent = '-' + clock(duration - time); bar.style.setProperty('--at', duration ? time / duration : 0); }
  const sync = () => { for (const el of document.querySelectorAll('.syncs')) el.sync?.(); };

  async function full() { try { document.fullscreenElement ? await document.exitFullscreen() : await root.requestFullscreen({ navigationUI: 'hide' }); } catch { toast('Full screen is not available here.'); } }

  // ---------- Opening and closing ----------
  // The cover in the bar and the large cover are the same picture to the browser, so it grows from one into the other.
  const behind = ['side', 'top', 'view', 'tabs'].map($); let before = null;
  function show(on, quick = false) {
    if (on === open) return; const turn = () => {
      open = on; body.classList.toggle('now-open', on); now.inert = !on; for (const el of behind) el.inert = on;
      if (on) { before = document.activeElement; showQueue(false); setView(phone.matches ? 'art' : read('nowview', 'lyrics'), true); now.focus({ preventScroll: true }); const t = song(); if (t) document.title = `${t.title} · ${t.artist}`; beside(); }
      else { panel(null); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); if (list.parentNode !== queue) queue.append(list); (before?.isConnected && before !== body ? before : $('bar-cover')).focus?.({ preventScroll: true }); }
      setIcon(expand, 'full', 'Full screen lyrics'); marks(); awake(); };
    now.style.translate = ''; if (quick || ui.calm() || !document.startViewTransition || document.hidden) return turn();
    root.classList.add('flip'); const move = document.startViewTransition(turn); move.finished.finally(() => root.classList.remove('flip')).catch(() => {}); move.ready.catch(() => {});
  }
  const openNow = () => { if (song() && !open) AG.go('playing'); }, closeNow = () => AG.back(); $('now-close').onclick = closeNow; $('bar-cover').onclick = () => open ? closeNow() : openNow(); $('bar-title').onclick = e => { if (open) e.preventDefault(); };
  let lock = null, asking = false; async function awake() { const need = at().playing && open && view === 'lyrics' && !now.classList.contains('wordless') && !document.hidden; if (!need) { lock?.release(); lock = null; return; } if (lock || asking || !navigator.wakeLock) return; asking = true; try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch { /* the system may refuse */ } asking = false; }
  document.addEventListener('visibilitychange', awake);

  // ---------- What stands beside the song: lyrics, queue, related, or nothing ----------
  // The artwork moves to its new place instead of jumping there.
  function flow(change) {
    const box = $('cover'), names = now.querySelector('.now-song'), a = box.getBoundingClientRect(), c = names.getBoundingClientRect(); change(); if (!open || ui.calm() || document.hidden || !a.width) return; const b = box.getBoundingClientRect(), d = names.getBoundingClientRect(), o = { duration: 620, easing: 'cubic-bezier(.22,.8,.2,1)' }; if (!b.width) return;
    if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.width - b.width) > 2) { box.animate([{ transformOrigin: '0 0', transform: `translate(${a.x - b.x}px,${a.y - b.y}px) scale(${a.width / b.width})` }, { transformOrigin: '0 0', transform: 'none' }], o); names.animate([{ transform: `translate(${c.x - d.x}px,${c.y - d.y}px)`, opacity: .4 }, { transform: 'none', opacity: 1 }], o); }
  }
  const panels = { lyrics: $('panel-lyrics'), queue: $('panel-queue'), related: $('panel-related') }, tabs = [...now.querySelectorAll('[role=tab]')];
  function setView(v, first = false) {
    if (v === view && !first) return; const put = () => { view = v; now.dataset.view = v; for (const k in panels) panels[k].hidden = k !== v; if (v === 'queue') panels.queue.append(list); }; first ? put() : flow(put);
    if (!phone.matches) save('nowview', v === 'art' ? 'art' : 'lyrics'); if (v === 'queue') drawQueue(); if (v === 'related') related(); if (v !== 'art') { const p = panels[v]; if (!first && !ui.calm()) p.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' }); } if (v !== 'lyrics') panel(null); words(); marks(); awake();
  }
  function marks() {
    for (const t of tabs) { const on = t.dataset.view === view; t.setAttribute('aria-selected', on); t.tabIndex = on || view === 'art' && t === tabs[0] ? 0 : -1; } press($('now-read'), reading);
    for (const b of document.querySelectorAll('[data-do=lyrics]')) press(b, open && view === 'lyrics'); for (const b of document.querySelectorAll('[data-do=queue]')) press(b, open ? view === 'queue' : body.classList.contains('queued'));
  }
  for (const t of tabs) { t.onclick = () => setView(t.dataset.view); t.onkeydown = e => { const n = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!n) return; e.preventDefault(); e.stopPropagation(); const next = tabs[(tabs.indexOf(t) + n + tabs.length) % tabs.length]; setView(next.dataset.view); next.focus(); }; }
  const lyrics = (on = !(open && view === 'lyrics')) => { if (!open) { if (!on) return; openNow(); setTimeout(() => setView('lyrics'), 80); return; } setView(on ? 'lyrics' : 'art'); };
  function related() { const t = song(); if (!t) return; const near = me.similar(t, 14); panels.related.replaceChildren(h('div.rows', {}, near.map(x => AG.pages.row(x, [x, ...near.filter(y => y !== x)], { album: false, from: `Songs like ${t.title}` }))), near.length ? '' : h('p.quietly', {}, 'Nothing similar in your library yet.')); }

  // ---------- Words ----------
  const offsetOf = t => read('offset' + t?.id, 0), NONE = { state: 'none', lines: null };
  // AG.songWords decides for every song whether there are words, from where, and why not. This screen only shows the answer.
  function wordsOf(t) { if (!t) return NONE; const own = read('lines' + t.id, null); if (own?.length && !t.lines?.length) return { state: 'ready', lines: own }; const w = AG.songWords?.now(t); if (w?.lines?.length || w?.state === 'loading') return w; if (t.lines?.length) return { state: 'ready', lines: t.lines, credit: t.lyricsCredit }; if (t.store === 'demo') return demos[t.id] ||= { state: 'ready', lines: AG.demoWords(t.scene, t.duration), credit: { text: 'Words written for this song' } }; return w || NONE; }
  const demos = {}, ask = t => { if (t) AG.songWords?.get(t).catch(() => {}); };
  const WHY = { instrumental: 'An instrumental. Nothing to read, just listen.', not_licensed: 'The words of this song may not be shown here.', not_found: 'No timed words for this song yet.', wrong_match: 'The words found belong to another recording, so they stay away.', offline: 'You are offline, so the words could not be looked up.' };
  let readable = null, readFor = null; const drop = () => { readable?.destroy(); readable = readFor = null; };
  function words() {
    const t = song(); if (!t) return; const w = wordsOf(t), timed = !!w.lines?.length, busy = !timed && w.state === 'loading', url = timed && w.credit && ui.web(w.credit.url), note = $('now-note');
    now.classList.toggle('wordless', !timed && !busy); now.classList.toggle('timed', timed); now.classList.toggle('reading', reading && timed);
    note.replaceChildren(view !== 'lyrics' ? '' : timed ? url ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, w.credit.text) : w.credit?.text || '' : busy ? 'Looking for the words' : WHY[t.instrumental ? 'instrumental' : w.reason] || WHY.not_found);
    const need = open && view === 'lyrics' && reading && timed && !!AG.liveView?.lines; if (!need) drop(); else if (readFor !== w.lines) { drop(); readFor = w.lines; readable = AG.liveView.lines(panels.lyrics, link()); }
    quiet(); tell();
  }
  $('now-read').onclick = () => { reading = !reading; save('reading', reading); if (view !== 'lyrics') setView('lyrics'); words(); marks(); };
  const openLyrics = (t, done) => AG.pages.pickFile('.lrc,.srt,.vtt,.json,.txt', async file => { const l = AG.lyrics.parse(await file.text()); if (!l.length) return toast('That file has no timed lines.'); if (t.store === 'browser') await library.save({ ...t, lines: l }); else save('lines' + t.id, l); words(); done?.(); toast('Lyrics added'); });
  function lyricSheet() {
    const t = song(), out = h('output'), showIt = () => { const v = offsetOf(t); out.textContent = v ? `${v > 0 ? '+' : ''}${v.toFixed(1)} s` : 'In time'; }, move = by => () => { save('offset' + t.id, by === null ? 0 : Math.round((offsetOf(t) + by) * 10) / 10); showIt(); tell(); }; showIt();
    const size = h('input.slide', { type: 'range', min: 70, max: 150, value: prefs.get('lyricSize'), 'aria-label': 'Size of the reading view', oninput: () => { prefs.set('lyricSize', +size.value); size.style.setProperty('--at', (size.value - 70) / 80); } }); size.style.setProperty('--at', (size.value - 70) / 80);
    sheet('Lyrics', h('label.slider', {}, h('span', {}, 'Reading size'), size), h('div.setting', {}, h('div', {}, h('b', {}, 'Timing'), h('p', {}, 'If the words come too late, move them earlier.')), h('div.stepper', {}, h('button.btn', { onclick: move(-.1), 'aria-label': 'Later' }, 'Later'), out, h('button.btn', { onclick: move(.1), 'aria-label': 'Earlier' }, 'Earlier'))), offsetOf(t) ? h('button.see', { onclick: e => { move(null)(); e.target.remove(); } }, 'Back to the original timing') : null, item('type', 'Use a lyrics file', () => openLyrics(t, () => { close(); lyrics(true); })));
  }

  // ---------- The living background with the words, and the same on the whole screen ----------
  // The code, the lettering and the pictures are fetched the first time the player opens.
  let fetched = null; const script = name => new Promise((done, fail) => { const el = document.createElement('script'); el.src = `js/${name}.js`; el.async = false; el.onload = done; el.onerror = () => fail(Error(name)); document.head.append(el); });
  const live = () => fetched ||= Promise.all([new Promise((done, fail) => { const el = document.createElement('link'); el.rel = 'stylesheet'; el.href = 'css/live.css'; el.onload = done; el.onerror = fail; document.head.prepend(el); }), ...['live-plan', 'live-back', 'live', 'live-view'].map(script)]).catch(e => { fetched = null; throw e; });
  // The real loudness, unless reading it would stop the music in the background (phones) or the file does not allow it.
  const ears = () => { if (matchMedia('(pointer:coarse)').matches) return null; const l = player.levels(); return l.energy > .002 ? l : null; };
  const songFor = (t, url) => { const w = wordsOf(t); return { id: t.id, title: t.title, artist: t.artist, lines: w.lines || [], wordless: !w.lines?.length && w.state !== 'loading', reason: WHY[t.instrumental ? 'instrumental' : w.reason] || WHY.not_found, colors: t.colors || null, image: t.store === 'demo' ? `assets/${t.scene}.webp` : url || null, duration: t.duration || (t.durationMs || 0) / 1000 }; };
  const picture = t => shown?.id === t.id ? shown.url : null;
  const link = (more = {}) => ({
    source: () => { const n = at(); return { time: player.songTime + offsetOf(n.track), duration: n.duration, playing: n.playing, waiting: n.waiting, levels: ears() }; }, song: () => song() ? songFor(song(), picture(song())) : null,
    on(fn) { const run = () => fn(), states = ['track', 'state']; states.forEach(n => player.on(n, run)); following.add(fn); return () => { states.forEach(n => player.off(n, run)); following.delete(fn); }; },
    toggle: () => player.toggle(), next: () => player.next(), prev: () => player.prev(), seek: s => player.seek(Math.max(0, s)), get volume() { return player.volume; }, set volume(v) { player.setVolume(v); }, offset: () => offsetOf(song()), setOffset: v => { save('offset' + song()?.id, v); tell(); }, openFile: () => openLyrics(song()), ...more
  });
  let velvet = null, making = null;
  function beside() {
    if (velvet) { quiet(); return; } if (making) return; making = live().then(() => {
      velvet = AG.liveView.beside($('velvet'), link({ bare: true, titles: false, cover: false, reason: false,
        // Without a title the stage does not repeat what already stands beside the artwork.
        song: () => { const t = song(); if (!t) return null; const s = songFor(t, picture(t)); return s.wordless ? s : { ...s, title: '', artist: '' }; },
        safe: () => { const a = now.getBoundingClientRect(), r = panels.lyrics.hidden ? now.querySelector('.now-right').getBoundingClientRect() : panels.lyrics.getBoundingClientRect(); return r.width > 40 && r.height > 40 ? { x: r.x - a.x, y: r.y - a.y, w: r.width, h: r.height, fill: phone.matches ? .94 : .92 } : { x: 0, y: 0, w: a.width, h: a.height, fill: .8 }; }, onpanel: name => { $('now-themes').setAttribute('aria-expanded', name === 'themes'); $('now-set').setAttribute('aria-expanded', name === 'settings'); } }));
      AG.live.prefs.on(ink); ink(); quiet(); words(); velvet.stage.ready().then(() => now.classList.add('alive'));
    }).catch(() => { making = null; });
  }
  // The words of the stage step aside while something else is read; the background lives on.
  const quiet = () => { if (!velvet) return; velvet.refit(); velvet.hush(!(open && view === 'lyrics') || !!readable); };
  const ink = () => { const on = !!AG.live.themes[AG.live.prefs.get('theme')]?.light; now.classList.toggle('ink', on); body.classList.toggle('now-ink', on); now.dataset.theme = AG.live.prefs.get('theme'); };
  function panel(name) { velvet?.panel(name); }
  for (const [id, name] of [['now-themes', 'themes'], ['now-set', 'settings']]) $(id).onclick = () => panel($(id).getAttribute('aria-expanded') === 'true' ? null : name);
  now.addEventListener('pointerdown', e => { if (!e.target.closest('.lx-themes,.lx-set,#now-themes,#now-set')) panel(null); });
  async function goLive() {
    const t = song(); if (!t || AG.liveView?.now) return; const all = document.querySelectorAll('[data-do=live]'); for (const b of all) b.setAttribute('aria-busy', 'true');
    try { await live(); } catch { toast('Full screen lyrics could not be loaded. Check your connection.'); return; } finally { for (const b of all) b.removeAttribute('aria-busy'); }
    body.classList.add('live-on'); AG.liveView.open(link({ closed: () => { body.classList.remove('live-on'); velvet?.stage.wake(400); } }));
  }

  // ---------- Queue ----------
  function showQueue(on = !body.classList.contains('queued')) { if (open) { if (on) setView('queue'); return; } body.classList.toggle('queued', on); queue.inert = !on; if (on && list.parentNode !== queue) queue.append(list); marks(); if (on) drawQueue(); }
  function drawQueue() {
    if (!body.classList.contains('queued') && !(open && view === 'queue')) return; const all = player.queue, i = player.index, box = $('queue-list'), held = document.activeElement?.closest?.('#queue-list') ? document.activeElement.dataset.at : null; $('queue-now').replaceChildren(all[i] ? AG.pages.row(all[i], all, { album: false }) : ''); $('queue-clear').hidden = all.length - i < 3;
    const next = all.slice(i + 1, i + 61); box.replaceChildren(...next.map((t, k) => { const to = i + 1 + k, grip = iconButton('grip', `Move ${t.title}. Use the up and down arrow keys.`, null, '.grip'); grip.dataset.at = k; return h('div.row', {}, h('button.row-main', { 'aria-label': `Play ${t.title}`, onclick: () => player.playAt ? player.playAt(to) : player.play(t) }, h('span.thumb', {}, cover(t)), h('span.names', {}, h('b', {}, t.title), h('small', {}, t.artist))), iconButton('x', `Remove ${t.title}`, () => player.removeAt(to), '.drop'), grip); })); $('queue-empty').hidden = next.length > 0; AG.pages.sortable(box, (a, b) => player.move(i + 1 + a, i + 1 + b)); if (held !== null) box.querySelectorAll('.grip')[held]?.focus();
  }

  // ---------- Touch ----------
  // Bar: tap or swipe up opens, sideways changes the song, a long press shows options. Player: down closes, sideways on the artwork changes the song.
  { let from = null, held, moved; const inner = bar.querySelector('.bar-song');
    bar.addEventListener('pointerdown', e => { if (!phone.matches || e.target.closest('.ico') || e.button) return; from = { x: e.clientX, y: e.clientY }; moved = false; held = setTimeout(() => { if (from && !moved) { moved = true; from = null; navigator.vibrate?.(8); AG.pages.options(song()); } }, 520); });
    bar.addEventListener('pointermove', e => { if (!from) return; const x = e.clientX - from.x, y = e.clientY - from.y; if (Math.hypot(x, y) < 9) return; if (!moved) { try { bar.setPointerCapture(e.pointerId); } catch { /* already gone */ } } moved = true; clearTimeout(held); if (Math.abs(x) > Math.abs(y)) inner.style.translate = `${x * .6}px 0`; else bar.style.translate = `0 ${Math.min(0, y * .35)}px`; });
    const end = e => { clearTimeout(held); if (!from) return; const x = e.clientX - from.x, y = e.clientY - from.y; from = null; inner.style.translate = bar.style.translate = ''; if (!moved || e.type === 'pointercancel') return; if (y < -36 && Math.abs(y) > Math.abs(x)) openNow(); else if (x < -56) player.next(); else if (x > 56) player.prev(); };
    bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end); bar.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } else if (phone.matches && !e.target.closest('.ico')) { e.preventDefault(); e.stopPropagation(); openNow(); } }, true); bar.addEventListener('contextmenu', e => { if (phone.matches) e.preventDefault(); }); }
  let quickly = false;
  { let from = null, way = '', far = 0; const box = $('cover'); now.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || e.target.closest('input,button,.scrolls,.lx-themes,.lx-set') || reading && e.target.closest('#panel-lyrics')) return; from = { x: e.clientX, y: e.clientY, art: !!e.target.closest('#cover') }; way = ''; far = 0; });
    now.addEventListener('pointermove', e => { if (!from) return; const x = e.clientX - from.x, y = e.clientY - from.y; if (!way) { if (Math.hypot(x, y) < 9) return; way = Math.abs(x) > Math.abs(y) ? from.art ? 'x' : 'no' : y > 0 ? 'y' : 'no'; } if (way === 'y') { far = Math.max(0, y); now.classList.add('dragged'); now.style.translate = `0 ${far}px`; } else if (way === 'x') { far = x; box.style.translate = `${x * .5}px 0`; } });
    const end = e => { if (!from) return; from = null; now.classList.remove('dragged'); box.style.translate = ''; const up = e.type === 'pointerup'; if (way === 'x') { if (up && Math.abs(far) > 60) far < 0 ? player.next() : player.prev(); } else if (way === 'y' && far > 120 && up) { now.style.translate = '0 100%'; setTimeout(() => { quickly = true; closeNow(); }, 260); } else now.style.translate = ''; }; now.addEventListener('pointerup', end); now.addEventListener('pointercancel', end); }

  // ---------- Buttons that exist in both places ----------
  const DO = { shuffle: () => { player.setShuffle(!player.shuffle); toast(player.shuffle ? 'Shuffle on' : 'Shuffle off'); }, repeat: () => { player.setRepeat((player.repeat + 1) % 3); toast(['Repeat off', 'Repeating the queue', 'Repeating this song'][player.repeat]); }, prev: () => player.prev(), next: () => player.next(), play: () => player.toggle(), heart: () => { toast(me.like(song()) ? 'Added to your favorites' : 'Removed from your favorites'); }, lyrics: () => lyrics(), queue: () => open && view === 'queue' ? setView(phone.matches ? 'art' : 'lyrics') : showQueue(), more: () => AG.pages.options(song()), mute: () => player.mute(), live: goLive };
  for (const b of document.querySelectorAll('[data-do]')) b.onclick = () => DO[b.dataset.do]?.(); $('volume').oninput = e => player.setVolume(e.target.value / 100);

  // ---------- Sleep ----------
  let sleepAt = null, sleepTimer; const sleep = AG.sleep = { get on() { return sleepAt !== null; }, text: () => sleepAt === 'end' ? 'Stops after this song.' : `Stops in ${Math.max(1, Math.round((sleepAt - Date.now()) / 60000))} minutes.`, set(v) { clearInterval(sleepTimer); sleepAt = v === null ? null : v === 'end' ? 'end' : Date.now() + v * 60000; document.body.classList.toggle('sleepy', sleepAt !== null); if (sleepAt !== null) sleepTimer = setInterval(tick, 500); } };
  function tick() { const left = sleepAt === 'end' ? (player.duration - player.time || 99) : (sleepAt - Date.now()) / 1000; if (left < 8 && sleepAt !== 'end') player.dim = Math.max(0, left / 8); if (left <= (sleepAt === 'end' ? .6 : 0)) { sleep.set(null); player.pause(); player.dim = 1; } }

  // ---------- Events ----------
  player.on('track', () => { showTrack(); showTime(); sync(); });
  player.on('state', showState); let late; for (const e of ['track', 'state']) player.on(e, () => { clearTimeout(late); const t = song(); if (t && player.waiting) late = setTimeout(() => { if (t === song() && player.waiting) toast(`“${t.title}” is taking a while to start.`); }, 9000); }); player.on('time', showTime); player.on('queue', () => { drawQueue(); showState(); }); player.on('error', ({ message }) => toast(message));
  player.on('end', () => { const t = song(); if (!prefs.get('autoplay') || !t) return; const all = player.queue, more = me.similar(t, 30).filter(t => !all.some(x => x.id === t.id)).slice(0, 10); more.forEach(t => player.add(t)); });
  me.on(what => { if (what === 'likes') { showHeart(); sync(); } if (what === 'prefs') look(); }); library.on('change', () => { ask(song()); words(); }); AG.songWords?.on(() => words()); let sized; addEventListener('resize', () => { clearTimeout(sized); sized = setTimeout(() => { if (open) velvet?.refit(); }, 120); }); phone.addEventListener('change', () => { if (open && !phone.matches && view === 'art') setView(read('nowview', 'lyrics')); });
  AG.now = { artwork, open: openNow, show: on => { show(on, quickly); quickly = false; }, get isOpen() { return open; }, get singing() { return open && phone.matches && view !== 'art'; }, get view() { return view; }, setView, lyrics, goLive, loadLive: live, offsetOf, songFor, wordsFor: async t => { try { await AG.songWords?.get(t); } catch { /* there are none then */ } return wordsOf(t).lines || null; }, lyricSheet, queue: on => open ? on === false ? setView('art') : DO.queue() : showQueue(on), wake() {}, look, full, sync, start: () => { look(); showTrack(); showState(); showTime(); } };
})();
