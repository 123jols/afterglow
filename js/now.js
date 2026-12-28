// The player on screen: the small bar, the full player, lyrics, video, the queue and how everything looks.
(() => {
  'use strict';
  const AG = window.AG, { ui, me, player, library } = AG, { $, h, icon, iconButton, setIcon, press, toast, clock, cover, picture, item, sheet, close, read, save, phone } = ui, prefs = me.prefs, body = document.body, root = document.documentElement;
  const bar = $('bar'), now = $('now'), verse = $('verse'), lineBox = $('lines'), queue = $('queue'), viz = $('viz');
  let open = false, singing = false, shown = null; const following = new Set(), tell = () => { for (const fn of following) fn(); };

  // ---------- Artwork ----------
  // The same parts for every look; the style sheet decides what a listener sees.
  const artwork = track => [h('span.disc', {}, h('span.disc-label', {}, track ? cover(track) : null)), h('span.face', {}, track ? cover(track) : null)];
  const walls = [...document.querySelectorAll('.wall')], ambient = [...$('ambient').children], films = [...document.querySelectorAll('.film')]; player.attach(films);
  function swap(images, src) {
    const on = images.find(i => i.classList.contains('on')); if (on?.dataset.src === src) return; const next = images.find(i => i !== on) || images[0];
    next.dataset.src = src; next.src = src; next.decode().catch(() => {}).then(() => { if (next.dataset.src === src) for (const i of images) i.classList.toggle('on', i === next); });
  }
  async function paint() {
    const track = player.current; if (!track) return; const url = await ui.artUrl(track); if (track !== player.current) return; shown = { id: track.id, url }; tell();
    swap(ambient, url); swap(walls, track.store === 'demo' ? `assets/${track.scene}.webp` : url);
    const colors = track.colors?.length ? track.colors : await library.colors(url).catch(() => null); if (track !== player.current) return; if (colors) { track.colors ||= colors; tell(); }
    (colors || ['#ffac87', '#5d2f3b', '#2c3a5a']).forEach((c, i) => root.style.setProperty('--art' + i, c));
    if (prefs.get('timeline') === 'waveform') { root.style.removeProperty('--wave'); root.classList.remove('waved'); const w = await ui.wave(track); if (w && track === player.current) { root.style.setProperty('--wave', ui.waveMask(w)); root.classList.add('waved'); } }
  }

  // ---------- Look ----------
  const LIGHT = ['rosewater', 'silver'];
  function look() {
    const theme = prefs.get('theme'), accent = prefs.get('accent'), light = LIGHT.includes(theme); root.dataset.theme = theme; root.dataset.motion = prefs.get('motion'); root.dataset.line = prefs.get('timeline'); root.classList.toggle('light', light);
    accent ? root.style.setProperty('--accent', light ? `color-mix(in oklab, ${accent} 52%, #1a0d10)` : accent) : root.style.removeProperty('--accent');
    root.style.setProperty('--dim', prefs.get('brightness') / 100); root.style.setProperty('--soft', prefs.get('blur') / 100); root.style.setProperty('--words', prefs.get('lyricSize') / 100);
    $('cover').dataset.style = prefs.get('artwork'); now.dataset.art = prefs.get('artwork'); verse.dataset.style = prefs.get('lyricStyle'); document.querySelector('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--bg').trim() || '#09090b'; paint();
  }

  // ---------- Small bar and full player ----------
  const small = ui.timeline('Position'), large = ui.timeline('Position'); $('bar-line').replaceWith(small); small.id = 'bar-line'; $('now-line').replaceWith(large); large.id = 'now-line';
  small.onpreview = large.onpreview = t => { $('elapsed').textContent = $('now-elapsed').textContent = clock(t); $('now-left').textContent = '-' + clock(player.duration - t); };
  const hearts = [$('bar-heart'), $('now-heart')], plays = [$('bar-play'), $('now-play')];
  function showTrack() {
    const t = player.current; bar.hidden = !t; body.classList.toggle('has-song', !!t); if (!t) return;
    for (const p of ['bar', 'now']) { $(p + '-title').textContent = t.title; $(p + '-artist').textContent = t.artist; $(p + '-artist').href = '#/' + AG.pages.to.artist(t.artist); }
    $('bar-title').href = '#/playing'; picture($('bar-art'), t); $('cover').replaceChildren(...artwork(t)); $('now-from').textContent = AG.from || t.album || 'Now playing';
    showHeart(); showModes(); paint(); if (open) document.title = `${t.title} · ${t.artist}`;
  }
  function showHeart() { const on = me.liked(player.current); for (const b of hearts) { press(b, on); b.setAttribute('aria-label', on ? 'Remove from favorites' : 'Add to favorites'); } }
  function showState() {
    body.classList.toggle('playing', player.playing); body.classList.toggle('waiting', player.waiting); for (const b of plays) setIcon(b, player.playing ? 'pause' : 'play', player.playing ? 'Pause' : 'Play');
    const v = player.volume; $('volume').value = v * 100; $('volume').style.setProperty('--at', v); setIcon($('mute'), v ? 'sound' : 'mute', v ? 'Mute' : 'Unmute');
    for (const [id, on] of [['shuffle', player.shuffle], ['repeat', player.repeat]]) for (const b of document.querySelectorAll(`[data-do=${id}]`)) { press(b, on); if (id === 'repeat') { b.classList.toggle('one', on === 2); b.setAttribute('aria-label', ['Repeat', 'Repeat: queue', 'Repeat: this song'][on]); } }
    sync(); wake(); awake(); beat();
  }
  function showTime() { const { time, duration } = player; ui.paintLines(time, duration); if (ui.dragging()) return; $('elapsed').textContent = $('now-elapsed').textContent = clock(time); $('length').textContent = clock(duration); $('now-left').textContent = '-' + clock(duration - time); bar.style.setProperty('--at', duration ? time / duration : 0); }
  const sync = () => { for (const el of document.querySelectorAll('.syncs')) el.sync?.(); };

  // ---------- Song, video, canvas ----------
  function showModes() {
    const t = player.current, shown = player.shown, modes = $('modes'), real = t && t.video; modes.hidden = !real && !t?.canvas; now.classList.toggle('movie', shown !== 'audio');
    for (const b of modes.children) { b.hidden = !player.can(t, b.dataset.mode); press(b, b.dataset.mode === (player.can(t, player.mode) ? player.mode : 'audio')); }
    $('fit').hidden = shown === 'audio'; $('pip').hidden = shown === 'audio' || !document.pictureInPictureEnabled; press($('pip'), !!document.pictureInPictureElement); frame();
  }
  for (const b of $('modes').children) b.onclick = () => { player.setMode(b.dataset.mode); showModes(); };
  // A tall clip on a wide screen (or the other way round) is shown whole, never stretched.
  let whole = read('whole', false);
  function frame() { for (const f of films) { if (!f.videoWidth) continue; const r = f.videoWidth / f.videoHeight / (innerWidth / innerHeight); f.classList.toggle('whole', whole || (r < .5 && read('whole', null) === null)); } setIcon($('fit'), whole ? 'full' : 'shrink', whole ? 'Fill the screen' : 'Show the whole video'); }
  addEventListener('resize', frame); for (const f of films) f.addEventListener('loadedmetadata', frame); $('fit').onclick = () => { whole = !whole; save('whole', whole); frame(); }; $('pip').onclick = () => player.pip().catch(() => toast('Picture in picture is not available here.'));
  async function full() { try { document.fullscreenElement ? await document.exitFullscreen() : await root.requestFullscreen({ navigationUI: 'hide' }); } catch { toast('Full screen is not available here.'); } }
  $('full').hidden = !document.fullscreenEnabled; $('full').onclick = full; document.addEventListener('fullscreenchange', () => { const on = !!document.fullscreenElement; setIcon($('full'), on ? 'shrink' : 'full', on ? 'Leave full screen' : 'Full screen'); });

  // ---------- Opening and closing ----------
  // The cover in the bar and the large cover are the same picture to the browser, so it grows from one into the other.
  function show(on, quick = false) {
    if (on === open) return; const turn = () => { open = on; body.classList.toggle('now-open', on); now.inert = !on; $('app').inert = on; if (on) { player.watch(true); now.focus({ preventScroll: true }); if (player.current) document.title = `${player.current.title} · ${player.current.artist}`; } else { if (singing) lyrics(false); player.watch(false); showQueue(false); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } wake(); awake(); beat(); };
    now.style.translate = ''; if (quick || ui.calm() || !document.startViewTransition || document.hidden) return turn();
    root.classList.add('flip'); const move = document.startViewTransition(turn); move.finished.finally(() => root.classList.remove('flip')).catch(() => {}); move.ready.catch(() => {});
  }
  const openNow = () => { if (player.current && !open) AG.go('playing'); }, closeNow = () => AG.back();
  $('now-close').onclick = closeNow; $('bar-expand').onclick = $('bar-cover').onclick = openNow;

  // Controls step aside while a video or lyrics play.
  let hide;
  function wake() { clearTimeout(hide); now.classList.remove('away'); if (!open || !player.playing || (player.shown === 'audio' && !singing)) return; hide = setTimeout(() => { if (ui.dragging() || $('sheet').open || body.classList.contains('queued')) return; if (matchMedia('(hover:hover)').matches && now.querySelector('.now-deck:hover,.now-top button:hover')) return wake(); if (now.contains(document.activeElement) && document.activeElement.matches(':focus-visible')) return wake(); now.classList.add('away'); }, 3400); }
  let spot = ''; document.addEventListener('pointermove', e => { const at = e.clientX + ',' + e.clientY; if (at !== spot && e.pointerType !== 'touch') { spot = at; wake(); } }, { passive: true }); for (const n of ['keydown', 'focusin', 'pointerdown']) document.addEventListener(n, wake, { passive: true });
  let lock = null, asking = false; async function awake() { const need = player.playing && open && (player.shown !== 'audio' || singing) && !document.hidden; if (!need) { lock?.release(); lock = null; return; } if (lock || asking || !navigator.wakeLock) return; asking = true; try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch { /* the system may refuse */ } asking = false; }
  document.addEventListener('visibilitychange', awake);

  // ---------- Touch ----------
  // Bar: tap or swipe up opens, sideways changes the song, a long press shows options. Player: swipe down closes.
  { let from = null, held, moved; const inner = bar.querySelector('.bar-song');
    bar.addEventListener('pointerdown', e => { if (!phone.matches || e.target.closest('.ico') || e.button) return; from = { x: e.clientX, y: e.clientY }; moved = false; held = setTimeout(() => { if (from && !moved) { moved = true; from = null; navigator.vibrate?.(8); AG.pages.options(player.current); } }, 520); });
    bar.addEventListener('pointermove', e => { if (!from) return; const x = e.clientX - from.x, y = e.clientY - from.y; if (Math.hypot(x, y) < 9) return; if (!moved) { try { bar.setPointerCapture(e.pointerId); } catch { /* already gone */ } } moved = true; clearTimeout(held); if (Math.abs(x) > Math.abs(y)) inner.style.translate = `${x * .6}px 0`; else bar.style.translate = `0 ${Math.min(0, y * .35)}px`; });
    const end = e => { clearTimeout(held); if (!from) return; const x = e.clientX - from.x, y = e.clientY - from.y; from = null; inner.style.translate = bar.style.translate = ''; if (!moved || e.type === 'pointercancel') return; if (y < -36 && Math.abs(y) > Math.abs(x)) openNow(); else if (x < -56) player.next(); else if (x > 56) player.prev(); };
    bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end); bar.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } else if (phone.matches && !e.target.closest('.ico')) { e.preventDefault(); openNow(); } }, true); bar.addEventListener('contextmenu', e => { if (phone.matches) e.preventDefault(); }); }
  { let from = null, at = 0; now.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || e.target.closest('input,.now-deck button,#verse,#queue,.now-top button')) return; from = { x: e.clientX, y: e.clientY }; at = 0; });
    now.addEventListener('pointermove', e => { if (!from) return; const y = e.clientY - from.y; if (!at && Math.abs(e.clientX - from.x) > Math.abs(y)) return; if (y > 8 || at) { at = Math.max(0, y); now.classList.add('dragged'); now.style.translate = `0 ${at}px`; } });
    const end = e => { if (!from) return; from = null; now.classList.remove('dragged'); if (at > 130 && e.type === 'pointerup') { now.style.translate = '0 100%'; setTimeout(() => { quickly = true; closeNow(); }, 260); } else now.style.translate = ''; at = 0; }; now.addEventListener('pointerup', end); now.addEventListener('pointercancel', end); }
  let quickly = false, tapped = 0;
  $('scene').addEventListener('click', e => { if (e.target.closest('button,a')) return; const twice = Date.now() - tapped < 320; tapped = Date.now(); if (twice) { full(); tapped = 0; } });

  // ---------- Lyrics ----------
  let lines = [], at = -1, spans = [], follow = true, freeUntil = 0; const finding = new Map(), looked = new Map(); // found online, for this visit only
  const offsetOf = t => read('offset' + t?.id, 0);
  // Real lyrics come from the song file, an .lrc of your own or a lyrics library. The five Afterglow originals have words written for them instead.
  function wordsOf(t) {
    if (!t) return null; if (t.lines?.length) return { lines: t.lines }; const own = read('lines' + t.id, null) || null; if (own?.length) return { lines: own };
    if (looked.get(t.id)?.lines?.length) return looked.get(t.id); if (t.store === 'demo') return { lines: AG.demoWords(t.scene, t.duration), credit: 'Words written for this song' }; return null;
  }
  const lookUp = t => finding.get(t.id) || (finding.set(t.id, find(t).finally(() => finding.delete(t.id))), finding.get(t.id));
  async function find(t) {
    if (looked.has(t.id) || t.instrumental === true || !prefs.get('online')) return; looked.set(t.id, { state: 'looking' }); renderWords();
    try { const l = await AG.discover.getSynchronizedLyrics(t); looked.set(t.id, l.available ? { lines: AG.discover.toLines(l), plain: l.plainLyrics, credit: 'Lyrics from LRCLIB', url: 'https://lrclib.net' } : { state: l.instrumental || l.status === 'instrumental' ? 'instrumental' : 'none' }); } catch { looked.set(t.id, { state: 'none' }); setTimeout(() => looked.delete(t.id), 60000); }
    if (t === player.current && singing) renderWords(); tell();
  }
  function lyrics(on = !singing) {
    if (on && !open) { openNow(); if (!open) setTimeout(() => lyrics(true), 60); return; } singing = on; now.classList.toggle('singing', on); verse.hidden = !on; for (const b of document.querySelectorAll('[data-do=lyrics]')) press(b, on);
    if (on) { if (phone.matches) showQueue(false); if (!wordsOf(player.current)) lookUp(player.current); renderWords(); } wake(); awake(); beat();
  }
  function renderWords() {
    const t = player.current, w = wordsOf(t); at = -1; spans = []; lines = w?.lines || []; follow = true; $('verse-back').hidden = true; verse.classList.toggle('wordless', !lines.length); verse.classList.toggle('bylines', !lines.some(l => l.words)); $('verse-credit').replaceChildren(!w?.credit ? '' : w.url ? h('a', { href: w.url, target: '_blank', rel: 'noopener noreferrer' }, w.credit) : w.credit); $('verse-tools').hidden = !lines.length;
    if (!lines.length) { const s = looked.get(t?.id), quiet = t?.instrumental || s?.state === 'instrumental'; lineBox.replaceChildren(s?.plain ? h('p.unsynced', {}, s.plain) : h('p.none', { role: 'status' }, s?.state === 'looking' ? 'Listening for the words' : quiet ? 'Instrumental' : 'No lyrics for this one. Just listen.')); return; }
    lineBox.replaceChildren(...lines.map((l, i) => { const el = h('button.line', { onclick: () => { follow = true; $('verse-back').hidden = true; player.seek(Math.max(0, l.time - offsetOf(player.current)) + player.time - player.songTime); step(); } }); if (l.words) { const list = l.words.map(x => h('span', {}, x.text)); spans[i] = list; el.append(...list); } else el.append(l.text || '♪'); return el; })); step(true);
  }
  function step(jump = false) {
    if (!singing || !lines.length) return; const time = player.songTime + offsetOf(player.current) + .08, f = AG.lyrics.find(lines, time);
    if (f.line !== at) {
      if (spans[at]) for (const s of spans[at]) s.style.removeProperty('--p'); at = f.line; const all = lineBox.children;
      for (let i = 0; i < all.length; i++) { const d = i - at; all[i].className = 'line' + (d === 0 ? ' now' : d < 0 ? ' sung' : '') + (Math.abs(d) > 0 && Math.abs(d) < 4 ? ' near' + Math.abs(d) : '') + (d === 1 ? ' next' : ''); d === 0 ? all[i].setAttribute('aria-current', 'true') : all[i].removeAttribute('aria-current'); } if (follow) center(jump);
    }
    if (spans[at]) spans[at].forEach((s, i) => s.style.setProperty('--p', i < f.word ? 1 : i === f.word ? f.part.toFixed(3) : 0));
  }
  function center(jump) { const el = lineBox.children[Math.max(0, at)]; if (!el) return; lineBox.scrollTo({ top: el.offsetTop + el.offsetHeight / 2 - lineBox.clientHeight * (phone.matches ? .36 : .44), behavior: jump || ui.calm() ? 'auto' : 'smooth' }); }
  const loose = () => { if (!lines.length || getComputedStyle(lineBox).overflowY === 'hidden') return; follow = false; $('verse-back').hidden = false; }; for (const n of ['wheel', 'touchmove']) lineBox.addEventListener(n, loose, { passive: true });
  $('verse-back').onclick = () => { follow = true; $('verse-back').hidden = true; center(false); }; addEventListener('resize', () => { if (singing && follow) center(true); });
  const openLyrics = (t, done) => AG.pages.pickFile('.lrc,.srt,.vtt,.json,.txt', async file => { const l = AG.lyrics.parse(await file.text()); if (!l.length) return toast('That file has no timed lines.'); if (t.store === 'browser') await library.save({ ...t, lines: l }); else save('lines' + t.id, l); done?.(); tell(); toast('Lyrics added'); });
  function lyricSheet() {
    const t = player.current, out = h('output'), show = () => { const v = offsetOf(t); out.textContent = v ? `${v > 0 ? '+' : ''}${v.toFixed(1)} s` : 'In time'; }, move = by => () => { const v = by === null ? 0 : Math.round((offsetOf(t) + by) * 10) / 10; save('offset' + t.id, v); show(); at = -1; step(); }; show();
    const styles = h('div.words', { role: 'group' }, AG.pages.WORDS.map(([id, name]) => { const b = h('button', { onclick: () => { prefs.set('lyricStyle', id); for (const x of styles.children) press(x, x === b); at = -1; step(true); } }, h('i.word', { data: { style: id } }, 'Aa'), h('span', {}, name)); press(b, prefs.get('lyricStyle') === id); return b; })), size = h('input.slide', { type: 'range', min: 70, max: 150, value: prefs.get('lyricSize'), 'aria-label': 'Lyric size', oninput: () => { prefs.set('lyricSize', +size.value); size.style.setProperty('--at', (size.value - 70) / 80); if (follow) center(true); } }); size.style.setProperty('--at', (size.value - 70) / 80);
    sheet('Lyrics', styles, h('label.slider', {}, h('span', {}, 'Size'), size), h('div.setting', {}, h('div', {}, h('b', {}, 'Timing'), h('p', {}, 'If the words come too late, move them earlier.')), h('div.stepper', {}, h('button.btn', { onclick: move(-.1), 'aria-label': 'Later' }, 'Later'), out, h('button.btn', { onclick: move(.1), 'aria-label': 'Earlier' }, 'Earlier'))), offsetOf(t) ? h('button.see', { onclick: e => { move(null)(); e.target.remove(); } }, 'Back to the original timing') : null, item('type', 'Use a lyrics file', () => openLyrics(t, () => { close(); if (singing) renderWords(); else lyrics(true); })));
  }
  function videoSheet() { const t = player.current, out = h('output'), show = () => { out.textContent = `${t.videoOffset > 0 ? '+' : ''}${(t.videoOffset || 0).toFixed(1)} s`; }, move = by => () => { t.videoOffset = Math.round(((t.videoOffset || 0) + by) * 10) / 10; save('voffset' + t.id, t.videoOffset); show(); player.seek(player.time); }; show(); sheet('Video timing', h('p.quietly', {}, 'Move the picture until it matches the sound.'), h('div.setting', {}, h('div', {}, h('b', {}, 'Picture')), h('div.stepper', {}, h('button.btn', { onclick: move(.1) }, 'Later'), out, h('button.btn', { onclick: move(-.1) }, 'Earlier')))); }

  // ---------- Movement that follows the sound ----------
  let running = false; const pen = viz.getContext('2d'), wave = [0, 0, 0, 0];
  const drawing = () => open && singing && !lines.length && looked.get(player.current?.id)?.state !== 'looking';
  function beat() { if (running || !open || !singing || body.classList.contains('live-on')) return; running = true; requestAnimationFrame(function loop(ms) { if (!open || !singing || body.classList.contains('live-on')) { running = false; pen.clearRect(0, 0, viz.width, viz.height); return; } step(); if (drawing()) paintSound(ms / 1000); else if (viz.width) viz.width = 0; if (player.playing || drawing()) requestAnimationFrame(loop); else running = false; }); }
  function paintSound(t) {
    const scale = Math.min(2, devicePixelRatio), w = viz.clientWidth, hgt = viz.clientHeight; if (viz.width !== Math.round(w * scale)) { viz.width = w * scale; viz.height = hgt * scale; } const l = player.levels(), css = getComputedStyle(root), still = ui.calm();
    pen.setTransform(scale, 0, 0, scale, 0, 0); pen.clearRect(0, 0, w, hgt); pen.globalCompositeOperation = 'lighter'; const mid = hgt * .5, force = [l.bass, l.mid, l.mid * .6 + l.treble * .4, l.treble];
    for (let k = 0; k < 4; k++) { wave[k] += (force[k] - wave[k]) * .12; pen.beginPath(); for (let x = 0; x <= w; x += 6) { const u = x / w, edge = Math.sin(Math.PI * u) ** 1.6, y = mid + edge * hgt * (.03 + wave[k] * .3) * Math.sin(u * (5 + k * 2.3) + (still ? 0 : t * (.5 + k * .17)) + k * 1.4) * (k % 2 ? -1 : 1); x ? pen.lineTo(x, y) : pen.moveTo(x, y); } pen.strokeStyle = css.getPropertyValue('--art' + (k % 3)) || '#ffac87'; pen.globalAlpha = .85 - k * .16; pen.lineWidth = 2.4 - k * .4; pen.stroke(); }
    pen.globalAlpha = 1;
  }

  // ---------- Live Lyrics ----------
  // The code, the lettering and the pictures are fetched the first time somebody asks for them.
  let fetched = null; const script = name => new Promise((done, fail) => { const el = document.createElement('script'); el.src = `js/${name}.js`; el.async = false; el.onload = done; el.onerror = () => fail(Error(name)); document.head.append(el); });
  const live = () => fetched ||= Promise.all([new Promise((done, fail) => { const el = document.createElement('link'); el.rel = 'stylesheet'; el.href = 'css/live.css'; el.onload = done; el.onerror = fail; document.head.append(el); }), ...['live-plan', 'live-back', 'live', 'live-view'].map(script)]).catch(e => { fetched = null; throw e; });
  // The real loudness, unless reading it would stop the music in the background (phones) or the file does not allow it.
  const ears = () => { if (matchMedia('(pointer:coarse)').matches) return null; const l = player.levels(); return l.energy > .002 ? l : null; };
  const songFor = (t, url) => { const w = wordsOf(t); return { id: t.id, title: t.title, artist: t.artist, lines: w?.lines || [], wordless: !w?.lines?.length && !finding.has(t.id), colors: t.colors || null, image: t.store === 'demo' ? `assets/${t.scene}.webp` : url || null, duration: t.duration || (t.durationMs || 0) / 1000 }; };
  async function goLive() {
    const t = player.current; if (!t || AG.liveView?.now) return; const b = $('now-live'); b.setAttribute('aria-busy', 'true'); if (!wordsOf(t)) lookUp(t);
    try { await live(); } catch { toast('Live Lyrics could not be loaded. Check your connection.'); return; } finally { b.removeAttribute('aria-busy'); }
    const states = ['track', 'state', 'mode']; body.classList.add('live-on');
    AG.liveView.open({ source: () => ({ time: player.songTime + offsetOf(player.current), duration: player.duration, playing: player.playing, waiting: player.waiting, levels: ears() }), song: () => player.current ? songFor(player.current, shown?.id === player.current.id ? shown.url : null) : null,
      on(fn) { const run = () => { const c = player.current; if (c && !wordsOf(c) && !looked.has(c.id)) lookUp(c); fn(); }; states.forEach(n => player.on(n, run)); following.add(run); return () => { states.forEach(n => player.off(n, run)); following.delete(run); }; },
      toggle: player.toggle, next: player.next, prev: player.prev, seek: s => player.seek(s), get volume() { return player.volume; }, set volume(v) { player.setVolume(v); }, offset: () => offsetOf(player.current), setOffset: v => { save('offset' + player.current?.id, v); at = -1; }, openFile: () => openLyrics(player.current, () => singing && renderWords()), closed: () => { body.classList.remove('live-on'); beat(); } });
  }
  $('now-live').onclick = goLive;

  // ---------- Queue ----------
  function showQueue(on = !body.classList.contains('queued')) { body.classList.toggle('queued', on); queue.inert = !on; for (const b of document.querySelectorAll('[data-do=queue]')) press(b, on); if (on) drawQueue(); wake(); }
  function drawQueue() {
    if (!body.classList.contains('queued')) return; const list = player.queue, i = player.index, box = $('queue-list'), held = document.activeElement?.closest?.('#queue-list') ? document.activeElement.dataset.at : null; $('queue-now').replaceChildren(list[i] ? AG.pages.row(list[i], list, { album: false }) : ''); $('queue-clear').hidden = list.length - i < 3;
    const next = list.slice(i + 1, i + 61); box.replaceChildren(...next.map((t, k) => { const to = i + 1 + k, grip = iconButton('grip', `Move ${t.title}. Use the up and down arrow keys.`, null, '.grip'); grip.dataset.at = k; return h('div.row', {}, h('button.row-main', { 'aria-label': `Play ${t.title}`, onclick: () => player.play(t) }, h('span.thumb', {}, cover(t)), h('span.names', {}, h('b', {}, t.title), h('small', {}, t.artist))), iconButton('x', `Remove ${t.title}`, () => player.removeAt(to), '.drop'), grip); })); $('queue-empty').hidden = next.length > 0; AG.pages.sortable(box, (a, b) => player.move(i + 1 + a, i + 1 + b)); if (held !== null) box.querySelectorAll('.grip')[held]?.focus();
  }
  $('queue-close').onclick = () => showQueue(false); $('queue-clear').onclick = () => { player.clear(); toast('Queue cleared'); };

  // ---------- Buttons that exist in both places ----------
  const DO = { shuffle: () => { player.setShuffle(!player.shuffle); toast(player.shuffle ? 'Shuffle on' : 'Shuffle off'); }, repeat: () => { player.setRepeat((player.repeat + 1) % 3); toast(['Repeat off', 'Repeating the queue', 'Repeating this song'][player.repeat]); }, prev: player.prev, next: player.next, play: player.toggle, heart: () => { toast(me.like(player.current) ? 'Added to your favorites' : 'Removed from your favorites'); }, lyrics: () => lyrics(), queue: () => showQueue(), more: () => AG.pages.options(player.current), mute: player.mute };
  for (const b of document.querySelectorAll('[data-do]')) b.onclick = () => DO[b.dataset.do]?.(); $('verse-tools').onclick = lyricSheet; $('volume').oninput = e => player.setVolume(e.target.value / 100);

  // ---------- Sleep ----------
  let sleepAt = null, sleepTimer; const sleep = AG.sleep = { get on() { return sleepAt !== null; }, text: () => sleepAt === 'end' ? 'Stops after this song.' : `Stops in ${Math.max(1, Math.round((sleepAt - Date.now()) / 60000))} minutes.`, set(v) { clearInterval(sleepTimer); sleepAt = v === null ? null : v === 'end' ? 'end' : Date.now() + v * 60000; document.body.classList.toggle('sleepy', sleepAt !== null); if (sleepAt !== null) sleepTimer = setInterval(tick, 500); } };
  function tick() { const left = sleepAt === 'end' ? (player.duration - player.time || 99) : (sleepAt - Date.now()) / 1000; const v = player.volume; if (left < 8 && sleepAt !== 'end') for (const d of player.decks) d.volume = Math.max(0, v * left / 8); if (left <= (sleepAt === 'end' ? .6 : 0)) { sleep.set(null); player.pause(); player.setVolume(v); } }

  // ---------- Events ----------
  player.on('track', () => { const t = player.current, v = t && read('voffset' + t.id, null); if (t && v !== null) t.videoOffset = v; showTrack(); showTime(); sync(); if (singing) { if (!wordsOf(t)) lookUp(t); renderWords(); } });
  player.on('state', showState); let late; for (const e of ['track', 'state']) player.on(e, () => { clearTimeout(late); const t = player.current; if (t && player.waiting) late = setTimeout(() => { if (t === player.current && player.waiting) toast(`“${t.title}” is taking a while to start.`); }, 9000); }); player.on('time', () => { showTime(); if (singing && !player.playing) step(); }); player.on('mode', () => { showModes(); awake(); wake(); }); player.on('queue', () => { drawQueue(); showState(); }); player.on('error', ({ message }) => toast(message));
  player.on('end', () => { if (!prefs.get('autoplay') || !player.current) return; const list = player.queue, more = me.similar(player.current, 30).filter(t => !list.some(x => x.id === t.id)).slice(0, 10); more.forEach(t => player.add(t)); });
  me.on(what => { if (what === 'likes') { showHeart(); sync(); } if (what === 'prefs') look(); });
  AG.now = { artwork, open: openNow, show: on => { show(on, quickly); quickly = false; }, get isOpen() { return open; }, get singing() { return singing; }, lyrics, goLive, loadLive: live, offsetOf, songFor, wordsFor: async t => { if (!wordsOf(t)) await lookUp(t); return wordsOf(t)?.lines || null; }, lyricSheet, videoSheet, queue: showQueue, wake, look, full, sync, start: () => { look(); showTrack(); showState(); showTime(); } };
})();
