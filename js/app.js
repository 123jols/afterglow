// Pages, controls and routing. The page never reloads, so music keeps playing everywhere.
(() => {
  'use strict';
  const { library, player, catalog, art: { iconPaths, nums, poems } } = AG;
  const swatches = ['#6a3531', '#602634', '#28534e', '#86542d', '#384775'];
  const $ = id => document.getElementById(id), body = document.body, root = document.documentElement;
  const phone = matchMedia('(max-width:760px)'), calm = matchMedia('(prefers-reduced-motion:reduce)');
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem('ag:' + key)) ?? fallback; } catch { return fallback; } };
  const save = (key, value) => { try { localStorage.setItem('ag:' + key, JSON.stringify(value)); } catch { toast('Browser storage is full. This change lasts until you close the page.'); } };
  const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24">${iconPaths[name]}</svg>`;
  const plain = text => text.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');
  const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  // h('button.mini', { onclick }, 'Text'): everything from files and names goes in as text, never as markup.
  function h(spec, props = {}, ...children) {
    const [tag, ...classes] = spec.split('.'), el = document.createElement(tag);
    if (classes.length) el.className = classes.join(' ');
    for (const [key, value] of Object.entries(props)) if (value === undefined || value === null) continue; else if (key in el && !key.startsWith('aria')) el[key] = value; else el.setAttribute(key, value);
    el.append(...children.flat().filter(child => child !== null && child !== undefined && child !== false));
    return el;
  }
  function iconButton(name, label, onclick, cls = '') { const el = h('button' + cls, { type: 'button', 'aria-label': label, title: label, onclick }); el.innerHTML = icon(name); return el; }
  function setIcon(id, name, label) { if ($(id).dataset.now === name + label) return; $(id).dataset.now = name + label; $(id).innerHTML = icon(name); $(id).title = label; $(id).setAttribute('aria-label', label); }
  function press(id, on) { $(id).setAttribute('aria-pressed', String(!!on)); }
  for (const el of document.querySelectorAll('[data-icon]')) el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon));
  for (const el of document.querySelectorAll('button[aria-label]')) { el.type = 'button'; el.title = el.getAttribute('aria-label'); }

  let toastTimer;
  function toast(text) { $('toast').textContent = text; $('toast').classList.add('active'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('active'), 3600); }
  async function picture(img, track, kind = 'art') {
    const key = track.id + track[kind]; if (img.dataset.key === key) return; img.dataset.key = key;
    const url = await library.url(track, kind); if (img.dataset.key === key) img.src = url || sleeve(track);
  }
  function sleeve(track) {
    const tint = swatches[[...plain(track.album || track.title)].reduce((sum, letter) => sum + letter.codePointAt(0), 0) % 5], words = (track.album || track.title).split(/\s+/), rows = [];
    for (const word of words) { const last = rows.length - 1; if (last >= 0 && (rows[last] + ' ' + word).length < 12) rows[last] += ' ' + word; else rows.push(word); }
    const safe = text => text.replace(/[&<>]/g, letter => `&#${letter.charCodeAt(0)};`), shown = rows.slice(0, 5), size = Math.min(62, 560 / Math.max(6, ...shown.map(row => row.length)));
    return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="800" height="800"><path fill="${tint}" d="M0 0h400v400H0z"/><path fill="#130f14" opacity=".32" d="M0 0h400v400H0z"/><g fill="#fff4ee" font-family="Georgia,serif" font-style="italic" font-size="${size}" letter-spacing="${-size / 26}">${shown.map((row, i) => `<text x="34" y="${366 - (shown.length - 1 - i) * size * 1.06}">${safe(row)}</text>`).join('')}</g></svg>`);
  }
  const artOf = track => { const img = h('img', { alt: '', loading: 'lazy' }); picture(img, track); return img; };
  const tracks = () => library.tracks.filter(track => !track.hidden);
  const same = (a, b) => plain(a) === plain(b);
  const byArtist = name => tracks().filter(track => same(track.artist, name));

  // ---------- Favorites, history ----------
  const likes = new Set(read('hearts', []));
  function like(track) {
    likes.has(track.id) ? likes.delete(track.id) : likes.add(track.id); save('hearts', [...likes]);
    toast(likes.has(track.id) ? 'Added to favorites' : 'Removed from favorites'); showTrack(); if (artistName) renderArtist();
  }
  let recent = read('recent', []), noted = null;
  const plays = read('plays', {});
  function note(track) {
    if (noted === track.id) return; noted = track.id;
    recent = [track.id, ...recent.filter(id => id !== track.id)].slice(0, 40); plays[track.id] = (plays[track.id] || 0) + 1;
    save('recent', recent); save('plays', plays);
  }

  // ---------- Clock ----------
  let day = read('24', false), stamp = '';
  function tick() {
    const now = new Date(), hour = now.getHours(), text = (day ? String(hour).padStart(2, '0') : hour % 12 || 12) + ':' + String(now.getMinutes()).padStart(2, '0');
    if (stamp === text) return; stamp = text;
    $('digits').innerHTML = [...text].map(x => x === ':' ? '<svg class="colon" viewBox="0 0 16 100"><path stroke-width="10" d="M8 34v.1M8 72v.1"/></svg>' : `<svg viewBox="0 0 65 100"><path d="${nums[x]}"/></svg>`).join('');
    $('date').textContent = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    $('clock').setAttribute('aria-label', `${text}. Switch to ${day ? 12 : 24} hour time`);
  }
  tick(); setInterval(tick, 1000);
  $('clock').onclick = () => { day = !day; save('24', day); stamp = ''; tick(); };

  // ---------- Background ----------
  const scenes = ['Hillside', 'Sundown', 'Moonrise', 'Neon stop', 'Rainfall'].map((title, i) => ({ title, src: `assets/${i}.webp` }));
  let auto = read('auto', true), chosen = read('scene', 0);
  // The demo songs come with a scene. Other songs glow in the colours of their own artwork unless a scene was picked.
  function sceneOf(track) {
    if (!auto) return scenes[chosen] ? chosen : 0;
    const own = read('bg' + track.id, null); if (own !== null) return own;
    return track.store === 'demo' ? track.scene : null;
  }
  function swap(images, src) {
    const now = images.find(img => img.classList.contains('on'));
    if (now?.dataset.src === (src || '')) return;
    const next = images.find(img => img !== now) || images[0];
    if (!src) { now?.classList.remove('on'); return; }
    next.dataset.src = src; next.src = src;
    next.decode().catch(() => {}).then(() => { if (next.dataset.src !== src) return; images.forEach(img => img.classList.toggle('on', img === next)); });
  }
  const walls = [...document.querySelectorAll('.wall')], ambient = [...$('ambient').children];
  async function paint() {
    const track = player.current; if (!track) return;
    const scene = sceneOf(track), url = await library.url(track, 'art') || sleeve(track);
    if (track !== player.current) return;
    body.classList.toggle('scenic', scene !== null);
    swap(walls, scene === null ? null : scenes[scene].src); swap(ambient, url);
    const colors = track.colors?.length ? track.colors : url ? await library.colors(url).catch(() => null) : null;
    if (track !== player.current) return;
    (colors || ['#ffb599', '#6a3531', '#384775']).forEach((color, i) => root.style.setProperty('--art' + i, color));
  }

  // ---------- Now playing ----------
  const films = [...document.querySelectorAll('.film')]; player.attach(films);
  let captionTimer;
  function showTrack() {
    const track = player.current; $('bar').hidden = !track; if (!track) return;
    $('title').textContent = track.title; $('artist').textContent = track.artist; $('title').title = track.title; $('artist').title = 'Go to ' + track.artist;
    picture($('art'), track); picture($('cover'), track);
    press('heart', likes.has(track.id)); $('heart').setAttribute('aria-label', likes.has(track.id) ? 'Remove from favorites' : 'Add to favorites');
    $('caption').firstChild.textContent = track.title; $('caption').lastChild.textContent = track.artist;
    if (view === 'player') document.title = `${track.title} · ${track.artist}`;
    showModes(); paint();
  }
  function showModes() {
    const track = player.current, shown = player.shown;
    for (const button of $('modes').children) { const can = player.can(track, button.dataset.mode); button.setAttribute('aria-pressed', String(button.dataset.mode === (can && player.can(track, player.mode) ? player.mode : 'audio'))); button.setAttribute('aria-disabled', String(!can)); }
    body.classList.toggle('movie', shown !== 'audio'); $('fit').hidden = shown === 'audio'; $('scenes').hidden = shown !== 'audio';
    $('pip').hidden = !document.pictureInPictureEnabled || shown === 'audio'; press('pip', !!document.pictureInPictureElement);
    frame();
  }
  // A tall clip on a wide screen (or the other way round) is shown whole, never stretched, over its own colours.
  function frame() {
    for (const film of films) {
      if (!film.videoWidth) continue;
      const ratio = film.videoWidth / film.videoHeight / (innerWidth / innerHeight);
      film.classList.toggle('whole', body.classList.contains('contain') || (!read('fill', false) && ratio < .5));
    }
  }
  addEventListener('resize', frame); films.forEach(film => film.addEventListener('loadedmetadata', frame));
  function fit(whole, remember) { body.classList.toggle('contain', whole); if (remember) save('fill', !whole); setIcon('fit', whole ? 'full' : 'shrink', whole ? 'Fill the screen' : 'Show the whole video'); frame(); }
  fit(false); $('fit').onclick = () => fit(!films.some(film => film.classList.contains('on') && film.classList.contains('whole')), true);

  for (const button of $('modes').children) button.onclick = () => {
    const mode = button.dataset.mode, track = player.current;
    if (!player.can(track, mode)) return toast(mode === 'canvas' ? 'No video or canvas loop for this song yet. Add one in Admin.' : 'No music video for this song yet. Add one in Admin.');
    player.setMode(mode); showModes();
  };

  function showState() {
    body.classList.toggle('playing', player.playing); body.classList.toggle('waiting', player.waiting);
    setIcon('play', player.playing ? 'pause' : 'play', player.playing ? 'Pause' : 'Play'); wake(); keepAwake();
    $('vol').value = player.volume * 100; $('vol').style.setProperty('--fill', player.volume * 100 + '%'); setIcon('sound', player.volume ? 'sound' : 'mute', player.volume ? 'Mute' : 'Unmute');
  }
  let dragging = false;
  function showTime() {
    const { time, duration } = player; if (time > 5 && player.playing) note(player.current);
    if (dragging) return;
    $('elapsed').textContent = clock(time); $('duration').textContent = clock(duration);
    $('seek').max = duration || 1; $('seek').value = time; $('seek').style.setProperty('--fill', (100 * time / duration || 0) + '%');
    $('seek').setAttribute('aria-valuetext', `${clock(time)} of ${clock(duration)}`);
  }
  $('seek').oninput = event => { dragging = true; $('elapsed').textContent = clock(+event.target.value); event.target.style.setProperty('--fill', 100 * event.target.value / event.target.max + '%'); };
  $('seek').onchange = event => { dragging = false; player.seek(+event.target.value); showLine(); };
  $('play').onclick = player.toggle; $('next').onclick = player.next; $('prev').onclick = player.prev;
  $('vol').oninput = event => player.setVolume(event.target.value / 100); $('sound').onclick = player.mute;
  $('heart').onclick = () => like(player.current);
  $('shuffle').onclick = () => { player.setShuffle(!player.shuffle); toast(player.shuffle ? 'Shuffle on' : 'Shuffle off'); };
  $('repeat').onclick = () => { player.setRepeat((player.repeat + 1) % 3); toast(['Repeat off', 'Repeat queue', 'Repeat song'][player.repeat]); };
  $('title').onclick = $('artButton').onclick = () => { view === 'player' ? options(player.current) : go('player'); };
  $('artist').onclick = () => go('artist/' + encodeURIComponent(player.current.artist));
  $('more').onclick = () => options(player.current);
  $('pip').onclick = () => player.pip().catch(() => toast('Picture in picture is not available here.'));

  let lock = null, locking = false;
  async function keepAwake() {
    const need = player.playing && view === 'player' && player.shown !== 'audio' && !document.hidden;
    if (!need) { lock?.release(); lock = null; return; }
    if (lock || locking || !navigator.wakeLock) return;
    locking = true; try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch { /* the system may refuse on low battery */ } locking = false;
  }
  document.addEventListener('visibilitychange', keepAwake);

  // ---------- Controls that step aside ----------
  let hideTimer, focused = false;
  function wake() {
    clearTimeout(hideTimer); body.classList.remove('watching');
    if (view !== 'player' || (!player.playing && !focused)) return;
    hideTimer = setTimeout(() => {
      if (dragging || $('panel').open || body.classList.contains('queued')) return;
      if (matchMedia('(hover:hover)').matches && document.querySelector('#bar:hover,#top button:hover')) return wake();
      if (document.activeElement?.matches(':focus-visible')) document.activeElement.blur();
      body.classList.add('watching');
    }, focused ? 1600 : 3300);
  }
  let last = '';
  document.addEventListener('pointermove', event => { const at = event.clientX + ',' + event.clientY; if (at !== last && event.pointerType !== 'touch') { last = at; wake(); } }, { passive: true });
  for (const name of ['keydown', 'focusin']) document.addEventListener(name, wake);
  function focusMode(on) { focused = on; press('focus', on); if (on) { queue(false); body.classList.add('watching'); clearTimeout(hideTimer); } else wake(); }
  $('focus').onclick = () => { focusMode(!focused); $('focus').blur(); };
  let tapped = 0;
  $('player').addEventListener('click', event => {
    if (event.target.closest('button,a,header,#verse')) return;
    const twice = Date.now() - tapped < 320; tapped = Date.now();
    if (twice) { fullscreen(); tapped = 0; return; }
    if (body.classList.contains('queued')) return queue(false);
    if (body.classList.contains('watching')) wake(); else if (player.playing && event.pointerType === 'touch') { clearTimeout(hideTimer); body.classList.add('watching'); }
  });
  async function fullscreen() { try { document.fullscreenElement ? await document.exitFullscreen() : await root.requestFullscreen({ navigationUI: 'hide' }); } catch { toast('Full screen is not available here.'); } }
  $('full').hidden = !document.fullscreenEnabled; $('full').onclick = fullscreen;
  document.addEventListener('fullscreenchange', () => { const on = !!document.fullscreenElement; setIcon('full', on ? 'shrink' : 'full', on ? 'Exit full screen' : 'Full screen'); wake(); });

  // ---------- Queue ----------
  function queue(on) { body.classList.toggle('queued', on); press('queueToggle', on); $('queue').inert = !on; if (on) { if (!$('verse').hidden && phone.matches) lyrics(false); renderQueue(); } wake(); }
  $('queueToggle').onclick = () => queue(!body.classList.contains('queued')); $('qclose').onclick = () => { queue(false); $('queueToggle').focus(); };
  $('qclear').onclick = () => { player.clear(); toast('Queue cleared'); };
  function renderQueue() {
    if (!body.classList.contains('queued')) return;
    const box = $('tracklist'), focus = box.contains(document.activeElement) ? document.activeElement.dataset.at : null;
    box.replaceChildren(...player.queue.map((track, i) => {
      const now = i === player.index, item = h('li' + (now ? '.current' : i < player.index ? '.past' : ''));
      const main = h('button.track', { type: 'button', 'aria-current': now ? 'true' : null, onclick: () => now ? player.toggle() : player.play(track) }, artOf(track), h('span.label', {}, h('b', {}, track.title), h('span', {}, track.artist)));
      const grip = iconButton('grip', `Move ${track.title}. Use the up and down arrow keys.`, null, '.grip'); grip.dataset.at = i;
      grip.onkeydown = event => { const to = i + ({ ArrowUp: -1, ArrowDown: 1 })[event.key]; if (!player.queue[to]) return; event.preventDefault(); event.stopPropagation(); player.move(i, to); box.children[to].querySelector('.grip').focus(); };
      grip.onpointerdown = event => drag(event, item, i);
      item.append(main, now ? bars() : iconButton('x', `Remove ${track.title} from the queue`, () => player.removeAt(i), '.drop'), grip); return item;
    }));
    if (focus !== null) box.children[focus]?.querySelector('.grip').focus();
    $('qclear').hidden = player.queue.length < 2; press('shuffle', player.shuffle); press('repeat', player.repeat);
    const now = box.querySelector('.current'); if (now && renderQueue.on !== player.current?.id) { renderQueue.on = player.current.id; box.scrollTop = now.offsetTop - box.clientHeight / 3; }
  }
  const bars = () => { const el = h('span.eq', { 'aria-hidden': 'true' }); el.innerHTML = '<i></i><i></i><i></i><i></i>'; return el; };
  function drag(event, item, from) {
    event.preventDefault(); const box = $('tracklist'), size = item.offsetHeight + 2, y = event.clientY, start = box.scrollTop, items = [...box.children]; let to = from;
    event.target.setPointerCapture(event.pointerId); item.classList.add('lifted');
    event.target.onpointermove = move => {
      const edge = box.getBoundingClientRect(); if (move.clientY > edge.bottom - 30) box.scrollTop += 8; else if (move.clientY < edge.top + 30) box.scrollTop -= 8;
      const by = move.clientY - y + box.scrollTop - start; to = Math.max(0, Math.min(items.length - 1, from + Math.round(by / size))); item.style.translate = `0 ${by}px`;
      items.forEach((other, i) => { if (other !== item) other.style.translate = `0 ${i > from && i <= to ? -size : i < from && i >= to ? size : 0}px`; });
    };
    event.target.onpointerup = event.target.onpointercancel = end => { event.target.onpointermove = event.target.onpointerup = event.target.onpointercancel = null; if (end.type === 'pointercancel') to = from; from === to ? renderQueue() : player.move(from, to); };
  }

  // ---------- Lyrics ----------
  let lines = [], line = -1, scrolled = 0; const looked = new Map(); // lyrics found online, for this visit only
  function linesOf(track) {
    if (track.lines?.length) return track.lines;
    const own = read('lines' + track.id, null) || looked.get(track.id)?.lines; if (own?.length) return own;
    return track.store === 'demo' ? poems[track.scene].map((text, i, all) => ({ text, time: i * track.duration / all.length })) : [];
  }
  // Asks once per song. Nothing is stored, and a file of your own always wins.
  async function lookUp(track) {
    toast('Looking for lyrics…'); let lines = [], why;
    try { const l = await AG.discover.getSynchronizedLyrics(track); lines = l.available ? AG.discover.toLines(l) : []; why = l.status === 'display_not_authorized' ? 'Lyrics were found, but showing them is switched off. You can add a timed .lrc file you are allowed to use.' : null; looked.set(track.id, { lines, why }); }
    catch { looked.set(track.id, { lines }); setTimeout(() => looked.delete(track.id), 60000); }
    if (track !== player.current) return; if (lines.length) toast('Lyrics from LRCLIB'); lyrics(true);
  }
  function lyrics(on) {
    if (on && !linesOf(player.current).length && !looked.has(player.current.id) && !player.current.instrumental) return lookUp(player.current);
    if (on && !linesOf(player.current).length) return options(player.current, looked.get(player.current.id)?.why || 'This song has no lyrics yet. Add a timed .lrc file you are allowed to use.');
    if (on && view !== 'player') go('player'); if (on && phone.matches) queue(false);
    $('verse').hidden = !on; body.classList.toggle('singing', on); press('lyrics', on); if (on) renderLines(); wake();
  }
  function renderLines() {
    lines = linesOf(player.current); line = -1; scrolled = 0; if (!lines.length) return lyrics(false);
    $('lines').replaceChildren(...lines.map(item => h('button', { type: 'button', onclick: () => { scrolled = 0; player.seek(item.time + player.time - player.songTime); } }, item.text || '♪')));
    showLine();
  }
  function showLine() {
    if ($('verse').hidden) return;
    const at = lines.findLastIndex(item => item.time <= player.songTime + .15); if (at === line && line !== -1) return;
    line = at; const all = $('lines').children, box = $('verse');
    for (let i = 0; i < all.length; i++) { all[i].className = i === at ? 'now' : i < at ? 'sung' : ''; i === at ? all[i].setAttribute('aria-current', 'true') : all[i].removeAttribute('aria-current'); }
    const now = all[Math.max(0, at)]; if (Date.now() - scrolled > 3500) box.scrollTo({ top: now.offsetTop + now.offsetHeight / 2 - box.clientHeight * .42, behavior: calm.matches ? 'auto' : 'smooth' });
  }
  for (const name of ['wheel', 'touchmove']) $('verse').addEventListener(name, () => { scrolled = Date.now(); }, { passive: true });
  $('lyrics').onclick = () => lyrics($('verse').hidden);
  function parseLines(text) {
    const list = [], shift = +(/\[offset:\s*([+-]?\d+)\]/i.exec(text)?.[1] || 0) / 1000;
    for (const row of text.split(/\r?\n/)) { const words = row.replace(/\[[^\]]*\]|<\d+:[\d.]+>/g, '').trim(); for (const m of row.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)) list.push({ time: Math.max(0, +m[1] * 60 + +m[2].replace(':', '.') - shift), text: words }); }
    return list.sort((a, b) => a.time - b.time);
  }

  // ---------- Panels ----------
  const panel = $('panel'), inside = $('inside');
  function openPanel(name, ...content) { $('heading').textContent = name; inside.replaceChildren(...content.flat().filter(Boolean)); if (!panel.open) panel.showModal(); inside.scrollTop = 0; }
  $('exit').onclick = () => panel.close(); panel.onclose = wake;
  panel.onclick = event => { if (event.target !== panel) return; const r = panel.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) panel.close(); };
  const choice = (text, onclick, cls = '') => h('button.wide' + cls, { type: 'button', onclick }, text);
  const then = fn => () => { panel.close(); fn(); };

  let pending = null;
  function ask(accept, done) { pending = done; $('part').accept = accept; $('part').click(); }
  $('part').onchange = async event => { const file = event.target.files[0]; event.target.value = ''; if (file && pending) try { await pending(file); } catch (error) { toast(error.message || 'That file could not be added.'); } };
  const accepts = { audio: 'audio/*,.mp3,.wav,.flac,.m4a,.ogg', video: 'video/*,.mp4,.webm,.mov', lines: '.lrc,.txt' };
  function addPart(track, kind) {
    ask(accepts[kind], async file => {
      if (kind === 'lines') {
        const found = parseLines(await file.text()); if (!found.length) return toast('No times found. Each line needs one, like [00:12.00].');
        if (track.store === 'demo') { save('lines' + track.id, found); if (!$('verse').hidden) renderLines(); } else await library.save({ ...track, lines: found });
        return toast('Lyrics added');
      }
      toast(`Adding ${file.name}…`); await library.save(track, { [kind]: file }); toast(kind === 'video' ? 'Music video added' : 'Song added');
    });
  }
  function options(track, message) {
    if (!track) return; const now = track === player.current, own = track.store !== 'demo', timed = track.lines || read('lines' + track.id, null);
    openPanel('Song options',
      h('div.row.about', {}, artOf(track), h('div', {}, h('b', {}, track.title), h('span', {}, [track.artist, track.album, track.year].filter(Boolean).join(' · ')))),
      message && h('p', {}, message),
      choice(likes.has(track.id) ? 'Remove from favorites' : 'Add to favorites', then(() => like(track))),
      !now && choice('Play next', then(() => { player.playNext(track); toast('Plays next'); })),
      !now && choice('Add to queue', then(() => { player.add(track); toast('Added to queue'); })),
      now && linesOf(track).length > 0 && choice(track.store === 'demo' && !timed ? 'Show timed poetry' : 'Show lyrics', then(() => lyrics(true))),
      choice(timed ? 'Replace lyrics (.lrc)' : 'Add lyrics (.lrc)', then(() => addPart(track, 'lines'))),
      own && choice(track.video ? 'Replace music video' : 'Add music video', then(() => addPart(track, 'video'))),
      now && choice('Choose a wallpaper', () => showScenes(true)),
      now && phone.matches && player.shown !== 'audio' && document.pictureInPictureEnabled && choice('Picture in picture', then(() => $('pip').click())),
      choice('Go to ' + track.artist, then(() => go('artist/' + encodeURIComponent(track.artist)))),
      own && choice('Edit in Admin', then(() => { AG.studio.edit(track.id); go('admin'); })));
  }
  function rowOf(track, list) { return h('button.track' + (track === player.current ? '.current' : ''), { type: 'button', onclick: then(() => { player.play(track, list); go('player'); }) }, artOf(track), h('span.label', {}, h('b', {}, track.title), h('span', {}, track.artist))); }
  function searchLibrary() {
    const field = h('input', { type: 'search', placeholder: 'Search songs, artists or albums', 'aria-label': 'Search your music' }), filters = h('div.row', {}), results = h('div.results'); let filter = 0;
    const update = () => {
      const words = plain(field.value), found = tracks().filter(track => [true, likes.has(track.id), track.store !== 'demo', track.video][filter] && plain(track.title + track.artist + (track.album || '')).includes(words));
      results.replaceChildren(...found.map(track => rowOf(track, found))); if (!found.length) results.append(h('p', {}, words ? 'Nothing matches.' : ['No music yet.', 'Tap the heart on a song to keep it here.', 'Add your own files to start your collection.', 'No music videos yet.'][filter]));
      [...filters.children].forEach((button, i) => button.setAttribute('aria-pressed', String(i === filter)));
    };
    ['All', 'Favorites', 'Added', 'Videos'].forEach((name, i) => filters.append(h('button.pill', { type: 'button', onclick: () => { filter = i; update(); } }, name)));
    field.oninput = update; openPanel('Your music', field, filters, results, choice('Add your own files', then(() => $('files').click()), '.primary')); update(); field.focus();
  }
  $('search').onclick = searchLibrary;
  function showScenes(single = false) {
    const track = player.current, now = sceneOf(track), pick = i => { if (single) { auto = true; save('bg' + track.id, i); } else { auto = false; chosen = i; save('scene', i < 5 ? i : 0); } save('auto', auto); paint(); showScenes(single); };
    const grid = h('div.grid', {}, scenes.map((scene, i) => (single && i > 4) ? null : h('button.scene', { type: 'button', 'aria-pressed': String(i === now), onclick: () => pick(i) }, h('img', { src: scene.src, alt: '' }), h('span', {}, scene.title))));
    if (track.store !== 'demo') { const own = h('button.scene', { type: 'button', 'aria-pressed': String(now === null), onclick: () => { auto = true; save('auto', true); save('bg' + track.id, null); paint(); showScenes(single); } }, artOf(track), h('span', {}, 'From the artwork')); grid.prepend(own); }
    const check = h('input', { type: 'checkbox', checked: auto, onchange: () => { auto = check.checked; save('auto', auto); if (!auto) chosen = now ?? 0; paint(); showScenes(); } });
    openPanel(single ? 'Wallpaper for this song' : 'Scenes', player.shown !== 'audio' && h('p', {}, 'Scenes show in Audio mode.'), grid, !single && h('label', {}, check, 'Change with each song'),
      !single && choice('Choose a photo', () => ask('image/*', async file => { const src = URL.createObjectURL(file), test = new Image(); test.src = src; try { await test.decode(); } catch { return toast('That picture could not be opened.'); } scenes.push({ title: 'My photo', src }); pick(scenes.length - 1); toast('Photo set until you close Afterglow'); })));
  }
  $('scenes').onclick = () => showScenes();

  // ---------- Adding files ----------
  async function importFiles(files, options = {}) {
    if (!files.length) return; toast(`Adding ${count(files.length, 'file')}…`);
    const result = await library.importFiles(files, options), n = key => result[key]?.length || 0;
    if (n('unmatched')) AG.studio.review(result.unmatched);
    const parts = [n('added') && `${n('added')} added`, n('updated') && `${n('updated')} matched`, n('duplicates') && `${n('duplicates')} already here`, n('unmatched') && `${n('unmatched')} not matched, see Admin`, n('skipped') && `${n('skipped')} skipped, see Admin`].filter(Boolean);
    toast(parts.join(' · ') || 'Nothing to add in those files.');
  }
  const safeImport = (files, options) => importFiles(files, options).catch(error => toast(error.message || 'Those files could not be added.'));
  $('files').onchange = event => { const files = [...event.target.files]; event.target.value = ''; safeImport(files, artistName ? { artist: artistName } : {}); };
  $('add').onclick = $('addLibrary').onclick = () => $('files').click();
  addEventListener('dragover', event => event.preventDefault());
  addEventListener('drop', event => { if (event.defaultPrevented || view === 'admin') return event.preventDefault(); event.preventDefault(); panel.close(); safeImport([...event.dataTransfer.files], artistName ? { artist: artistName } : {}); });

  // ---------- Artists ----------
  let artistName = '';
  function personButton(name, i) {
    const own = byArtist(name), known = catalog.artists.find(item => same(item.name, name)), index = catalog.index[known?.name], shown = own.find(track => track.profile) || own.find(track => track.art);
    let face; if (shown) { face = h('img', { alt: '' }); picture(face, shown, shown.profile ? 'profile' : 'art'); } else if (known?.banner) face = h('img', { src: known.banner, alt: '' });
    else { face = h('i', {}, name.split(/\s+/).map(word => word[0]).join('').slice(0, 2)); face.style.background = swatches[i % 5]; }
    return h('button.person', { type: 'button', onclick: () => go('artist/' + encodeURIComponent(name)) }, face, h('span', {}, h('strong', {}, name), h('small', {}, own.length ? count(own.length, 'song') : index ? index.length + ' entries' : 'Find music')));
  }
  function renderHome() {
    const typed = $('artistQuery').value.trim(), has = name => name.toLowerCase().includes(typed.toLowerCase());
    const known = catalog.artists.map(item => item.name).filter(has), local = [...new Map(tracks().map(track => [plain(track.artist), track.artist])).values()].filter(name => !catalog.artists.some(item => same(item.name, name)) && has(name));
    if (typed && ![...known, ...local].some(name => same(name, typed))) known.push(typed);
    $('artists').replaceChildren(...known.map(personButton)); $('libraryArtists').replaceChildren(...local.map(personButton)); $('localHead').hidden = !local.length; $('artistsHeading').textContent = typed ? 'Artists' : 'Choose an artist'; $('findAll').hidden = !typed; $('findAll').textContent = `Search all music for “${typed}”`;
  }
  $('artistQuery').oninput = renderHome;
  $('artistQuery').onkeydown = event => { if (event.key === 'Enter' && event.target.value.trim()) ($('artists').firstChild || $('libraryArtists').firstChild)?.click(); };
  $('home').onclick = $('toHome').onclick = $('findHome').onclick = () => go('');
  $('findAll').onclick = () => go('find/' + encodeURIComponent($('artistQuery').value.trim()));

  const filter = { words: '', album: '', all: false };
  const link = (text, href, cls = '') => h('a' + cls, { href, target: '_blank', rel: 'noopener noreferrer' }, text);
  const seek = (name, title) => encodeURIComponent(name + ' ' + title);
  function section(title, id, ...content) { return h('section.block', { id, 'aria-label': title }, h('div.shelfTitle', {}, h('h2', {}, title)), content); }

  // One row per song. Without a file it says so and offers to add one; it never looks playable.
  function songRow(name, song, track, list, n) {
    const facts = [song.album || track?.album, song.year || track?.year].filter(Boolean).join(' · ');
    const wantedHere = catalog.wanted.some(item => same(item.title, song.title) && same(item.artist, name));
    const row = h('div.songLine' + (track ? '' : '.missing') + (track && track === player.current ? '.current' : ''));
    if (n) row.append(h('span.rank', { 'aria-hidden': 'true' }, String(n)));
    if (track) row.append(...[h('button.lineMain', { type: 'button', 'aria-label': `Play ${track.title}`, onclick: () => track === player.current ? player.toggle() : player.play(track, list) }, artOf(track), h('span', {}, h('strong', {}, track.title), h('small', {}, facts || (track.store === 'demo' ? 'Original demo' : 'Added file')))), track === player.current ? bars() : null,
      track.video ? iconButton('film', `Watch ${track.title}`, () => { player.setMode('video'); player.play(track, list); go('player'); }) : wantedHere ? h('button.quiet', { type: 'button', onclick: () => addPart(track, 'video') }, 'Add video') : null,
      h('span.length', {}, track.duration ? clock(track.duration) : ''), heartButton(track), iconButton('more', `Options for ${track.title}`, () => options(track))].filter(Boolean));
    else row.append(h('div.lineMain', {}, n ? tile(song) : null, h('span', {}, h('strong', {}, song.title), h('small', {}, facts))), h('span.serviceLinks', {}, link('Spotify', 'https://open.spotify.com/search/' + seek(name, song.title)), link('YouTube', `https://www.youtube.com/results?search_query=${seek(name, song.title)}+official`)),
      h('button.quiet', { type: 'button', 'aria-label': `Add your file for ${song.title}`, onclick: () => addPart({ title: song.title, artist: name, album: song.album, year: song.year }, 'audio') }, 'Add file'));
    return row;
  }
  const heartButton = track => { const el = iconButton('heart', likes.has(track.id) ? 'Remove from favorites' : 'Add to favorites', () => like(track), '.like'); el.setAttribute('aria-pressed', String(likes.has(track.id))); return el; };
  const tile = song => h('span.tile', { 'aria-hidden': 'true' }, (song.album || song.title)[0]);
  function rowsWithTracks(name, own) {
    const used = new Set(), find = title => { const track = own.find(item => !used.has(item.id) && AG.match.sameTitle(item.title, title)); if (track) used.add(track.id); return track; };
    const index = catalog.index[catalog.artists.find(item => same(item.name, name))?.name] || [];
    const rows = index.map(([title, album, year]) => ({ title, album, year, track: find(title) }));
    return [...own.filter(track => !used.has(track.id)).map(track => ({ title: track.title, album: track.album, year: track.year, track })), ...rows];
  }

  function clip(track, list) {
    const box = h('button.clip', { type: 'button', 'aria-label': `Watch ${track.title}`, onclick: () => { player.setMode('video'); player.play(track, list); go('player'); } }), shot = h('span.shot', {}, artOf(track)), film = h('video', { muted: true, playsInline: true, preload: 'none' });
    shot.append(film); box.append(shot, h('strong', {}, track.title), h('small', {}, [track.year, track.duration ? clock(track.duration) : ''].filter(Boolean).join(' · ')));
    // The picture is a real frame of the video, fetched only when the tile is on screen.
    box.film = async () => { const url = await library.url(track, 'video'); if (!url || film.src) return; film.preload = 'metadata'; film.src = url; film.onloadedmetadata = () => { film.currentTime = Math.min(film.duration * .3, 60); }; film.onseeked = () => shot.classList.add('ready'); };
    return box;
  }
  const seen = new IntersectionObserver(entries => { for (const entry of entries) if (entry.isIntersecting) { seen.unobserve(entry.target); entry.target.film(); } }, { rootMargin: '120px' });

  function renderArtist() {
    if (!artistName) return;
    const name = artistName, own = byArtist(name), known = catalog.artists.find(item => same(item.name, name)), wanted = library.wanted().filter(item => same(item.artist, name));
    const q = encodeURIComponent(name), videos = own.filter(track => track.video), face = own.find(track => track.profile);
    const bar = $('artistBar'), have = wanted.filter(item => item.audio).length;
    bar.replaceChildren(h('p.tally', {}, own.length ? [count(own.length, 'song'), videos.length ? count(videos.length, 'music video') : '', 'in your library'].filter(Boolean).join(' · ').replace(' · in', ' in') : 'Nothing in your library yet'),
      h('div.row', {}, own.length ? h('button.mini.primary', { type: 'button', onclick: () => { player.setShuffle(false); player.play(own[0], ranked(own)); } }, 'Play all') : null,
        own.length > 1 ? h('button.mini', { type: 'button', onclick: () => { player.setShuffle(true); player.play(own[Math.floor(Math.random() * own.length)], own); } }, 'Shuffle') : null,
        h('button.mini' + (own.length ? '' : '.primary'), { type: 'button', onclick: () => $('files').click() }, 'Add your files')),
      h('div.services', {}, Object.entries(known?.links || { Spotify: 'https://open.spotify.com/search/' + q, 'Apple Music': 'https://music.apple.com/us/search?term=' + q, YouTube: `https://www.youtube.com/results?search_query=${q}+music` }).map(([text, url]) => link(text, url))));
    const hero = $('hero'); hero.classList.toggle('plain', !face && !known?.banner);
    if (face) library.url(face, 'profile').then(url => { if (artistName === name && url) hero.style.setProperty('--banner', `url("${new URL(url, document.baseURI)}")`); });
    else if (known?.banner || !own[0]?.art) hero.style.setProperty('--banner', known?.banner ? `url("${new URL(known.banner, document.baseURI)}")` : 'none');
    else library.url(own[0], 'art').then(url => { if (artistName === name && url) hero.style.setProperty('--banner', `url("${new URL(url, document.baseURI)}")`); });

    const page = [], top = wanted.length ? wanted.map(item => ({ ...item, track: item.track && item.audio | item.video ? item.track : null })) : ranked(own).slice(0, 5).map(track => ({ title: track.title, album: track.album, year: track.year, track }));
    const playable = top.map(item => item.track).filter(Boolean);
    if (top.length) page.push(section('Popular songs', 'popular', wanted.length && have < wanted.length ? h('p.note', {}, `${have} of ${wanted.length} are in your library. Afterglow does not come with recordings, so add files you own.`) : null, h('div', {}, top.map((item, i) => songRow(name, item, item.track, playable, i + 1)))));
    const missing = wanted.filter(item => !item.video);
    if (videos.length || missing.length) {
      const tiles = videos.map(track => clip(track, videos)); page.push(section('Music videos', 'videos', h('div.clips', {}, tiles, missing.map(item => h('div.clip.missing', {}, h('span.shot', {}, h('em', { 'aria-hidden': 'true' }, item.title), h('button.quiet', { type: 'button', 'aria-label': `Add the music video for ${item.title}`, onclick: () => addPart(item.track || { title: item.title, artist: name, album: item.album, year: item.year }, 'video') }, 'Add video')), h('strong', {}, item.title), h('small', {}, String(item.year))))))); tiles.forEach(el => seen.observe(el));
    }
    const rows = rowsWithTracks(name, own), albums = new Map();
    for (const row of rows) { if (!row.album) continue; const album = albums.get(row.album) || { title: row.album, year: row.year, total: 0, own: 0, cover: null }; album.total++; if (row.track) { album.own++; if (row.track.store !== 'demo') album.cover ||= row.track; } albums.set(row.album, album); }
    const releases = [...albums.values()].filter(album => album.title !== 'Non-album single').sort((a, b) => (b.own > 0) - (a.own > 0) || (b.total > 6) - (a.total > 6) || b.year - a.year).slice(0, 12);
    if (releases.length) page.push(section('Albums and singles', 'albums', h('div.albums', {}, releases.map((album, i) => { const cover = album.cover?.art ? artOf(album.cover) : h('span.sleeve', {}, album.title); if (!album.cover?.art) cover.style.setProperty('--tint', swatches[i % 5]); return h('button.album', { type: 'button', 'aria-label': `${album.title}, ${count(album.total, 'song')}`, 'aria-pressed': String(filter.album === album.title), onclick: () => { filter.album = filter.album === album.title ? '' : album.title; filter.words = ''; filter.all = true; renderArtist(); $('songs').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' }); } }, cover, album.cover?.art ? h('strong', {}, album.title) : null, h('small', {}, `${album.year || ''} · ${count(album.total, 'song')}`.replace(/^ · /, ''))); }))));
    const strip = (title, id, list) => list.length && page.push(section(title, id, h('div.strip', {}, list.map(track => h('button.mark', { type: 'button', 'aria-label': `Play ${track.title}`, onclick: () => player.play(track, list) }, artOf(track), h('strong', {}, track.title))))));
    strip('Recently played', 'recent', recent.map(id => own.find(track => track.id === id)).filter(Boolean).slice(0, 8)); strip('Favorites', 'favorites', own.filter(track => likes.has(track.id)));

    const words = h('input', { type: 'search', placeholder: 'Search songs', value: filter.words, 'aria-label': 'Search songs', oninput: () => { filter.words = words.value; list(); } });
    const pick = h('select', { 'aria-label': 'Filter by album', onchange: () => { filter.album = pick.value; list(); } }, new Option('All releases', ''), own.length ? new Option('In your library', '*') : null, [...albums.keys()].map(title => new Option(title, title))); pick.value = filter.album;
    const tally = h('p.note', { role: 'status' }), box = h('div');
    function list() {
      const found = rows.filter(row => (!filter.album || (filter.album === '*' ? row.track : row.album === filter.album)) && (!filter.words || plain(row.title + (row.album || '')).includes(plain(filter.words)))), shown = filter.all || filter.words || filter.album ? found : found.slice(0, 12), play = found.map(row => row.track).filter(Boolean);
      box.replaceChildren(...shown.map(row => songRow(name, row, row.track, play)));
      if (shown.length < found.length) box.append(h('button.mini.showAll', { type: 'button', onclick: () => { filter.all = true; list(); } }, `Show all ${found.length}`));
      tally.textContent = found.length ? `${count(found.length, 'song')} · ${play.length} in your library` : rows.length ? 'Nothing matches.' : 'Add your music, or use the links above.';
    }
    if (rows.length > top.length || !top.length) page.push(section('All songs', 'songs', rows.length ? h('div.filters', {}, words, pick) : null, tally, box)); list();
    const related = known?.related || [...new Set(tracks().map(track => track.artist))].filter(other => !same(other, name)).slice(0, 5);
    if (related.length) page.push(section('Related artists', 'related', h('div.people', {}, related.map(personButton))));
    if (known?.credits) page.push(h('p.note', {}, 'Independent fan catalog · ', known.credits.flatMap(([text, url], i) => [i ? ' · ' : '', link(text, url)])));
    const held = document.activeElement?.closest?.('#artistPage input') ? document.activeElement.selectionStart : null;
    $('artistPage').replaceChildren(h('button.mini.back', { type: 'button', onclick: () => go('') }, 'All artists'), ...page); if (held !== null) { words.focus(); words.setSelectionRange(held, held); }
  }
  const ranked = list => list.slice().sort((a, b) => (plays[b.id] || 0) - (plays[a.id] || 0));

  // ---------- Pages ----------
  let view = null, mounted = false; const places = new Map();
  function go(path) { const to = '#/' + path; if (location.hash === to || (!path && !location.hash)) route(); else location.hash = to; }
  function route() {
    const raw = location.hash.replace(/^#\/?/, ''), [name, ...rest] = raw.split('/'), track = library.tracks.find(item => item.id === raw);
    if (track && !track.hidden) { player.play(track, tracks()); history.replaceState(null, '', '#/player'); return route(); }
    const next = ['player', 'admin', 'artist', 'find', 'song'].includes(name) ? name : 'home', scroller = $('pages');
    if (route.path !== undefined) places.set(route.path, scroller.scrollTop); const returning = route.path !== raw; route.path = raw; view = next;
    let artist = ''; try { artist = next === 'artist' ? decodeURIComponent(rest.join('/')).slice(0, 120) : ''; } catch { /* a broken link opens the first page */ }
    if (next === 'artist' && !artist) { view = 'home'; }
    if (artistName !== artist) Object.assign(filter, { words: '', album: '', all: false }); artistName = artist;
    body.dataset.view = view; panel.close(); $('pages').hidden = view === 'player'; $('player').inert = view !== 'player';
    const online = view === 'find' || view === 'song'; $('discover').hidden = view === 'admin' || view === 'player' || online; $('find').hidden = !online; AG.find.leave(); $('studio').hidden = view !== 'admin';
    if (view === 'admin' && !mounted) { AG.studio.mount($('studio')); mounted = true; } else if (view !== 'admin' && mounted) { AG.studio.unmount(); mounted = false; $('studio').replaceChildren(); }
    if (view === 'home') { $('question').innerHTML = 'Who do you want<br>to <em>listen to?</em>'; $('hero').style.removeProperty('--banner'); $('hero').classList.remove('plain'); renderHome(); document.title = 'Afterglow · Artists'; }
    if (view === 'artist') { $('question').textContent = artist; renderArtist(); document.title = artist + ' · Afterglow'; }
    if (view === 'find') document.title = 'Find music · Afterglow'; if (online) AG.find.show($('found'), view, rest, { h, go, clock, songRow, same, tracks, calm: () => calm.matches, iconOf: name => { const el = h('span'); el.innerHTML = icon(name); return el; } });
    if (view === 'admin') document.title = 'Admin · Afterglow'; if (view === 'player' && player.current) document.title = `${player.current.title} · ${player.current.artist}`;
    $('discover').classList.toggle('onArtist', view === 'artist'); $('findArtist').hidden = $('choices').hidden = view !== 'home'; $('artistBar').hidden = $('artistPage').hidden = view !== 'artist';
    if (view !== 'player') { focused = false; if (!$('verse').hidden) lyrics(false); if (returning) scroller.scrollTop = places.get(raw) || 0; }
    queue(view === 'player' && !phone.matches && body.classList.contains('queued')); player.watch(view === 'player'); wake(); keepAwake();
  }
  addEventListener('hashchange', route);

  addEventListener('keydown', event => {
    if (panel.open || event.ctrlKey || event.altKey || event.metaKey || view === 'admin' || event.target.matches('input,select,textarea')) return;
    const press = { ' ': () => player.toggle(), k: () => player.toggle(), ArrowRight: () => player.seek(player.time + 5), ArrowLeft: () => player.seek(player.time - 5), n: player.next, p: player.prev, m: player.mute, l: () => lyrics($('verse').hidden), q: () => $('queueToggle').click(), '/': searchLibrary,
      ...(view === 'player' && { v: () => { const all = ['video', 'canvas', 'audio'].filter(mode => player.can(player.current, mode)); player.setMode(all[(all.indexOf(player.mode) + 1) % all.length]); }, f: fullscreen, h: () => focusMode(!focused), Escape: () => focused ? focusMode(false) : $('verse').hidden ? queue(false) : lyrics(false) }) }[event.key];
    if (!press || !player.current || (event.key === ' ' && event.target.matches('button:focus-visible,a:focus-visible'))) return;
    event.preventDefault(); press();
  });

  // ---------- Start ----------
  player.on('track', () => { noted = null; showTrack(); showTime(); if (!$('verse').hidden) renderLines(); if (artistName) renderArtist(); clearTimeout(captionTimer); body.classList.add('fresh'); captionTimer = setTimeout(() => body.classList.remove('fresh'), 9000); });
  player.on('state', () => { showState(); }); player.on('time', () => { showTime(); showLine(); }); player.on('mode', () => { showModes(); keepAwake(); }); player.on('queue', () => { renderQueue(); press('shuffle', player.shuffle); press('repeat', player.repeat); $('repeat').classList.toggle('one', player.repeat === 2); });
  player.on('error', ({ message }) => toast(message));
  library.ready.catch(() => toast('Browser storage is not available. Your files will not be kept.')).then(() => {
    player.setVolume(read('volume', 75) / 100); player.restore(library.tracks); route(); showState(); body.classList.add('ready');
    press('shuffle', player.shuffle); press('repeat', player.repeat); $('repeat').classList.toggle('one', player.repeat === 2);
    library.on('change', () => { player.refresh(library.tracks); if (view === 'home') renderHome(); if (view === 'artist') renderArtist(); });
  });
})();
