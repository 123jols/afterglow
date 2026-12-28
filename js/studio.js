// The Manage page (manage.html): what is in the library, what is still missing, and one editor for every track.
// Text that comes from files is only ever set as text, never as markup.
(() => {
  'use strict';
  const AG = window.AG = window.AG || {};
  const lib = () => AG.library;

  // ---------- Small helpers ----------

  const PARTS = {
    audio: { label: 'Song', add: 'Add song', hint: 'MP3, M4A, WAV, FLAC or OGG', icon: 'note', accept: 'audio/*,.flac,.m4a,.opus,.ogg' },
    video: { label: 'Music video', add: 'Add video', hint: 'MP4, WebM or MOV', icon: 'film', accept: 'video/*,.mkv,.mov,.m4v' },
    canvas: { label: 'Canvas loop', hint: 'A short silent video that repeats', icon: 'loop', accept: 'video/*,.mov,.m4v' },
    art: { label: 'Cover art', hint: 'Add image', icon: 'plus', accept: 'image/*' },
    profile: { label: 'Artist photo', hint: 'Add image', icon: 'plus', accept: 'image/*' }
  };
  const ANY = 'audio/*,video/*,image/*,.lrc,.flac,.m4a,.opus,.mkv,.mov';
  const ICONS = {
    note: 'M9 17.5V5l11-2v12.5M9 9l11-2M9 17.5a3 2.5 0 1 1-6 0 3 2.5 0 0 1 6 0ZM20 15.5a3 2.5 0 1 1-6 0 3 2.5 0 0 1 6 0Z',
    film: 'M5 5h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM16 10l6-4v12l-6-4',
    loop: 'M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4',
    plus: 'M12 5v14M5 12h14', check: 'M5 12.5l4.5 4.5L19 7.5', close: 'M6 6l12 12M18 6L6 18',
    edit: 'M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.500 4 20ZM14 6.500l3 3',
    bin: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
    eye: 'M2 12s3.500-6.500 10-6.500S22 12 22 12s-3.500 6.500-10 6.500S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    eyeOff: 'M4 4l16 16M9.500 5.800A10 10 0 0 1 12 5.500c6.500 0 10 6.500 10 6.500a17 17 0 0 1-3 3.700M6.300 7.600A16 16 0 0 0 2 12s3.500 6.500 10 6.500a10 10 0 0 0 4-.800M10 10a3 3 0 0 0 4 4',
    play: 'M7 4.500l12 7.500-12 7.500Z', pause: 'M8 5v14M16 5v14',
    sound: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500ZM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11',
    mute: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500ZM16 9.500l5 5M21 9.500l-5 5',
    search: 'M17 10.500a6.500 6.500 0 1 1-13 0 6.500 6.500 0 0 1 13 0ZM15.500 15.500L20 20',
    up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', more: 'M6 9.500l6 6 6-6',
    folder: 'M3 7a2 2 0 0 1 2-2h4l2 2.500h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z'
  };
  const icon = name => {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.classList.add('i-' + name);
    path.setAttribute('d', ICONS[name]); svg.append(path); return svg;
  };
  // h('button', { class, onclick, … }, children). Strings become text nodes.
  const h = (tag, props, ...kids) => {
    const el = document.createElement(tag);
    if (tag === 'button') el.type = 'button';
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'hidden' || k === 'selected') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat(9).filter(x => x != null && x !== false));
    return el;
  };
  const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const clock = s => Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '';
  const size = n => n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? Math.round(n / 1e6) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
  const ext = name => (/\.([a-z0-9]+)$/i.exec(name || '') || [])[1]?.toLowerCase() || '';
  const kindOf = file => {
    const e = ext(file.name), t = file.type || '';
    if (e === 'lrc') return 'lyrics';
    if (t.startsWith('image/') || /^(jpe?g|png|webp|gif|avif)$/.test(e)) return 'art';
    if (t.startsWith('video/') || /^(mp4|webm|mov|m4v|mkv)$/.test(e)) return 'video';
    if (t.startsWith('audio/') || /^(mp3|m4a|wav|flac|ogg|opus|aac)$/.test(e)) return 'audio';
    return null;
  };
  const EFFECTS = { '': 'None', silk: 'Red Silk', midnight: 'Midnight', golden: 'Golden Hour', cherry: 'Cherry Wine', dream: 'Dreamscape', aura: 'Album Aura', cinema: 'Cinema' };
  const COVERS = { night: 'Night', city: 'City lights', glow: 'Glow', grid: 'Grid', noon: 'Noon', wine: 'Wine', heart: 'Heart', loop: 'Loop' };
  const failed = e => e?.name === 'QuotaExceededError' ? 'There is not enough space in this browser for that file.' : e?.message || 'That did not work. Try again.';
  const demos = () => lib().tracks.filter(t => t.store === 'demo');
  const mine = () => lib().tracks.filter(t => t.store !== 'demo');

  // ---------- Lyrics ----------

  const stamp = s => { const c = Math.max(0, Math.round(s * 100)); return `[${String(Math.floor(c / 6000)).padStart(2, '0')}:${(c % 6000 / 100).toFixed(2).padStart(5, '0')}]`; };
  // js/lyrics.js keeps the time of every word, when a file has them.
  const toLrc = lines => AG.lyrics && lines?.length ? AG.lyrics.format(lines).trim() : (lines || []).map(l => stamp(l.time) + ' ' + l.text).join('\n');
  // Reads .lrc text and says what is wrong with it. `untimed` holds the row numbers that still need a time.
  function readLrc(text, duration) {
    const lines = [], untimed = [], problems = []; let shift = 0, last = -1, lastRow = 0;
    text.replace(/^\uFEFF/, '').split(/\r?\n/).forEach((raw, i) => {
      const row = raw.trim(); if (!row) return;
      const head = /^((?:\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]\s*)+)(.*)$/.exec(row);
      if (!head) {
        const tag = /^\[([a-z#]+):(.*)\]$/i.exec(row);
        if (!tag) return untimed.push(i);
        if (tag[1].toLowerCase() === 'offset') shift = (parseFloat(tag[2]) || 0) / 1000;
        return;
      }
      const words = head[2].replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, '').replace(/\s+/g, ' ').trim();
      const stamps = [...head[1].matchAll(/\[(\d+):(\d+)(?:[.:](\d+))?\]/g)];
      for (const m of stamps) {
        if (+m[2] > 59) problems.push(`Line ${i + 1} has a time with ${m[2]} seconds.`);
        lines.push({ time: +m[1] * 60 + +m[2] + (m[3] ? +('0.' + m[3]) : 0), text: words });
      }
      if (stamps.length === 1) {
        const t = lines.at(-1).time;
        if (t < last) problems.push(`Line ${i + 1} is earlier than line ${lastRow}.`);
        last = t; lastRow = i + 1;
      }
    });
    for (const l of lines) l.time = Math.max(0, l.time - shift);
    lines.sort((a, b) => a.time - b.time);
    const late = duration ? lines.filter(l => l.time > duration + 1).length : 0;
    if (late) problems.push(`${count(late, 'line comes', 'lines come')} after the end of the song (${clock(duration)}).`);
    return { lines: AG.lyrics && lines.length ? AG.lyrics.parse(text) : lines, untimed, problems };
  }

  // ---------- Page state. Imports and an unsaved draft outlive the page, so going to the player and back loses nothing. ----------

  let root = null, life = null, page = null, preview = null, frame = 0;
  let draft = null, home = { query: '', filter: 'all', picked: new Set() };
  const batch = { items: [], running: 0, chain: Promise.resolve() };
  const uploads = new Map(); // slot key → 0..1
  const rows = new Map(); // track id → { sig, el }
  let watcher = null, scanNote = [], toastTimer = 0, asked = null, place = 'home';

  function say(text, opts = {}) {
    if (!root) return;
    const box = root.querySelector('.st-toast'); clearTimeout(toastTimer);
    box.replaceChildren(h('span', {}, text));
    if (opts.track) box.append(h('a', { href: '#' + opts.track.id }, 'Open in player'));
    box.classList.toggle('is-error', !!opts.error); box.classList.toggle('is-quiet', !!opts.quiet); box.classList.add('is-on');
    toastTimer = setTimeout(() => { box.classList.remove('is-on'); toastTimer = setTimeout(() => box.replaceChildren(), 300); }, opts.error || opts.track ? 9000 : 5000);
  }

  const hush = () => { const box = root.querySelector('.st-toast'); clearTimeout(toastTimer); box.classList.remove('is-on'); box.replaceChildren(); };

  // Re-rendering keeps the focus on the same control (matched by data-k).
  function keepFocus(fn) {
    const on = document.activeElement, key = root?.contains(on) && on.dataset.k, a = on?.selectionStart;
    fn();
    if (!key || on.isConnected) return;
    const next = [...root.querySelectorAll('[data-k]')].find(el => el.dataset.k === key);
    next?.focus({ preventScroll: true });
    if (typeof a === 'number' && next?.setSelectionRange) next.setSelectionRange(a, a);
  }

  function choose({ accept = ANY, multiple = false, folder = false } = {}) {
    return new Promise(done => {
      const input = h('input', { type: 'file', accept: folder ? null : accept, hidden: true, multiple, webkitdirectory: folder });
      const end = files => { input.remove(); done(files); };
      input.onchange = () => end([...input.files]); input.oncancel = () => end([]);
      root.append(input); input.click();
    });
  }

  function dialog(build, cls = '') {
    return new Promise(done => {
      const back = document.activeElement, box = h('dialog', { class: 'st-dialog ' + cls, 'aria-labelledby': 'st-dialog-title' });
      const close = value => { if (box.open) { box.returnValue = value || ''; box.close(); } };
      box.append(...build(close));
      box.addEventListener('close', () => { const v = box.returnValue; box.remove(); if (back?.isConnected) back.focus(); done(v); });
      box.addEventListener('click', e => { if (e.target === box) close(''); });
      root.append(box); box.showModal();
    });
  }
  const confirm = (title, text, yes, no = 'Cancel') => dialog(close => [
    h('h2', { id: 'st-dialog-title' }, title), [].concat(text).map(t => h('p', {}, t)),
    h('div', { class: 'st-actions' }, h('button', { class: 'st-btn', autofocus: true, onclick: () => close('') }, no), h('button', { class: 'st-btn is-main', onclick: () => close('yes') }, yes))
  ].flat()).then(v => v === 'yes');

  // ---------- Preview: the song and the picture as they will play. Silent until sound is switched on. ----------

  function createPreview() {
    const audio = new Audio(), video = h('video', { playsinline: true, preload: 'auto', 'aria-hidden': 'true', tabindex: '-1' });
    audio.preload = 'auto'; video.muted = true;
    let s = {}, mode = 'cover', playing = false, loud = false, both = false, raf = 0, dead = false;
    const cover = h('img', { alt: '', class: 'st-cover' }), blank = h('div', { class: 'st-blank' }, icon('note'));
    const photo = h('img', { alt: '', class: 'st-photo', hidden: true });
    const name = h('strong'), by = h('span'), line = h('p', { class: 'st-lyric' }), tabs = h('div', { class: 'st-tabs', role: 'group', 'aria-label': 'Picture' });
    const play = h('button', { class: 'st-play', 'data-k': 'pv-play', onclick: () => playing ? stop() : start() });
    const sound = h('button', { class: 'st-round', 'data-k': 'pv-sound', onclick: () => { loud = !loud; if (loud && playing) quiet(); mix(); draw(); } });
    const seek = h('input', { type: 'range', min: 0, max: 1, step: 0.01, value: 0, 'aria-label': 'Preview position', oninput: () => go(+seek.value) });
    const now = h('span', {}, '0:00'), end = h('span'), note = h('p', { class: 'st-hint', role: 'status' });
    const card = h('div', { class: 'st-preview' }, blank, cover, video, tabs, h('div', { class: 'st-sample' }, line, h('div', { class: 'st-who' }, photo, h('div', {}, name, by), play)));
    const el = h('div', { class: 'st-player' }, card, h('div', { class: 'st-scrub' }, now, seek, end, sound), note);

    const master = () => both ? audio : !s.audio || (mode === 'video' && s.sound === 'video') ? video : audio;
    // The song's own time, also when the video is what makes the sound.
    const songTime = () => master() === audio ? audio.currentTime : video.currentTime - (s.audio && s.video && mode === 'video' ? s.offset || 0 : 0);
    const length = () => { const d = master().duration; return Number.isFinite(d) ? d : 0; };
    const quiet = () => AG.player?.playing && AG.player.pause();
    const mix = () => { audio.muted = !loud; video.muted = !(loud && (both || master() === video)); };
    const target = () => mode === 'canvas' ? null : Math.max(0, Math.min(audio.currentTime + (s.offset || 0), (video.duration || 1e9) - 0.05));
    function follow(force) {
      if (master() === video || !video.src || mode === 'canvas') return;
      const want = target(), off = video.currentTime - want, waiting = audio.currentTime + (s.offset || 0) < 0;
      if (waiting) { video.pause(); if (video.currentTime > 0.05) video.currentTime = 0; return; }
      if (playing && video.paused && want < (video.duration || 1e9) - 0.1) video.play().catch(() => {});
      if (force || Math.abs(off) > 0.25) video.currentTime = want;
      else video.playbackRate = Math.abs(off) > 0.03 ? 1 - Math.sign(off) * 0.06 : 1;
    }
    function draw() {
      const m = master(), t = m.currentTime || 0, max = length();
      seek.max = max || 1; seek.value = t; seek.disabled = !max; seek.setAttribute('aria-valuetext', `${clock(t)} of ${clock(max)}`);
      now.textContent = clock(t); end.textContent = max ? clock(max) : '';
      const at = songTime(); let text = '';
      for (const l of s.lines || []) { if (l.time > at) break; text = l.text; }
      if (!playing && !text && s.lines?.length) text = s.lines.find(l => l.text)?.text || '';
      if (line.textContent !== text) line.textContent = text;
      const label = playing ? 'Pause preview' : 'Play preview';
      if (play.ariaLabel !== label) { play.ariaLabel = label; play.replaceChildren(icon(playing ? 'pause' : 'play')); }
      const snd = loud ? 'Turn preview sound off' : 'Turn preview sound on';
      if (sound.ariaLabel !== snd) { sound.ariaLabel = snd; sound.title = snd; sound.replaceChildren(icon(loud ? 'sound' : 'mute')); }
      play.disabled = sound.disabled = !(s.audio || s.video || s.canvas);
    }
    function tick() { if (!playing) return; follow(); draw(); raf = requestAnimationFrame(tick); }
    function go(t) { master().currentTime = t; follow(true); draw(); }
    async function start(opts = {}) {
      if (dead) return;
      both = !!opts.both;
      if (both) { loud = true; if (mode !== 'video') show('video'); }
      else if (!opts.quiet && !s.video && !s.canvas) loud = true; // Nothing to look at, so the button means "let me hear it".
      if (loud) quiet();
      const m = master(); note.textContent = '';
      if (m.duration && m.currentTime >= m.duration - 0.1) m.currentTime = 0;
      playing = true; mix(); video.loop = mode === 'canvas'; video.playbackRate = 1;
      try {
        const jobs = [m.play()];
        if (m === audio && mode === 'canvas') jobs.push(video.play()); else follow(true);
        await Promise.all(jobs); tick();
      } catch (e) {
        if (e.name === 'AbortError') return;
        stop(); note.textContent = 'This browser cannot play that file. MP4 with H.264 and AAC, or MP3, works everywhere.';
      }
      draw(); el.dispatchEvent(new Event('playchange'));
    }
    function stop() { playing = false; both = false; cancelAnimationFrame(raf); audio.pause(); video.pause(); mix(); draw(); el.dispatchEvent(new Event('playchange')); }
    function show(next) {
      const t = master().currentTime || 0, was = playing; if (was) stop();
      mode = next;
      const src = mode === 'video' ? s.video : mode === 'canvas' ? s.canvas : !s.audio ? s.video : null;
      if (src) { if (video.dataset.src !== src) { video.dataset.src = src; video.src = src; } } else { video.removeAttribute('src'); delete video.dataset.src; video.load(); }
      video.hidden = mode === 'cover' || !src; cover.hidden = !s.art;
      for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
      if (master() === audio && Math.abs(audio.currentTime - t) > 0.5) audio.currentTime = t;
      follow(true); draw(); if (was) start({ quiet: true });
    }
    audio.onended = video.onended = e => { if (e.target === master()) { stop(); master().currentTime = 0; draw(); } };
    audio.onloadedmetadata = video.onloadedmetadata = () => { follow(true); draw(); el.dispatchEvent(new Event('meta')); };
    audio.onerror = video.onerror = e => { if (!dead && e.target.getAttribute('src')) note.textContent = `This browser cannot open the ${e.target === audio ? 'song' : 'video'}. It may still be a good file in a format Chrome does not play.`; };
    draw();
    return {
      el, start, stop, get playing() { return playing; }, get both() { return both; }, get time() { return songTime(); },
      get audioLength() { return audio.duration; }, get videoLength() { return mode === 'video' ? video.duration : NaN; },
      set(next) {
        const old = s; s = { ...s, ...next };
        name.textContent = s.title || 'Your track'; by.textContent = s.artist || 'Artist name';
        if (s.photo !== old.photo) { photo.hidden = !s.photo; if (s.photo) photo.src = s.photo; }
        if (s.art !== old.art) { cover.hidden = !s.art; if (s.art) cover.src = s.art; }
        if (s.audio !== old.audio) { stop(); if (s.audio) audio.src = s.audio; else audio.removeAttribute('src'); }
        const c = s.colors || [];
        ['--c1', '--c2', '--c3'].forEach((v, i) => c[i] ? card.style.setProperty(v, c[i]) : card.style.removeProperty(v));
        if (s.audio !== old.audio || s.video !== old.video || s.canvas !== old.canvas || s.sound !== old.sound) {
          const modes = [s.video && ['video', 'Video'], s.canvas && ['canvas', 'Canvas'], ['cover', 'Cover']].filter(Boolean);
          tabs.replaceChildren(...(modes.length > 1 ? modes.map(([m, label]) => h('button', { 'data-mode': m, 'data-k': 'pv-' + m, onclick: () => show(m) }, label)) : [h('span', {}, 'Preview')]));
          note.textContent = '';
          show(modes.some(([m]) => m === mode) && (mode !== 'cover' || !(s.video && !old.video)) ? mode : modes[0][0]);
        } else { if (s.offset !== old.offset) follow(true); draw(); }
      },
      destroy() { dead = true; stop(); for (const m of [audio, video]) { m.removeAttribute('src'); m.load(); } el.remove(); }
    };
  }
  const dropPreview = () => { preview?.destroy(); preview = null; };

  async function previewTrack(track) {
    const p = createPreview();
    const get = k => track[k] ? lib().url(track, k).catch(() => null) : null;
    Promise.all(['art', 'profile', 'audio', 'video', 'canvas'].map(get)).then(([art, photo, audio, video, canvas]) =>
      p.set({ title: track.title, artist: track.artist, art, photo, audio, video, canvas, lines: track.lines, colors: track.colors, sound: track.sound, offset: track.videoOffset }));
    preview = p;
    await dialog(close => [
      h('div', { class: 'st-dialog-head' }, h('h2', { id: 'st-dialog-title' }, 'Preview'), h('button', { class: 'st-round', 'aria-label': 'Close', onclick: () => close('') }, icon('close'))),
      p.el, h('div', { class: 'st-actions' }, h('a', { class: 'st-btn', href: '#' + track.id }, 'Open in player'), h('button', { class: 'st-btn', onclick: () => close('edit') }, 'Edit'))
    ], 'is-preview').then(v => { p.destroy(); if (preview === p) preview = null; if (v === 'edit') openEditor(track); });
  }

  // ---------- Adding files ----------

  // Reads dropped files and folders. Entries must be taken before the first await.
  async function dropped(data) {
    const entries = [...data.items].filter(i => i.kind === 'file').map(i => { const e = i.webkitGetAsEntry?.(); return e?.isDirectory ? e : i.getAsFile(); }).filter(Boolean), out = []; let lost = 0;
    const walk = async e => {
      if (e instanceof File) return out.push(e);
      if (e.isFile) {
        const file = await new Promise((ok, no) => e.file(ok, no)).catch(() => null); if (!file) { lost++; return; }
        Object.defineProperty(file, 'webkitRelativePath', { value: e.fullPath.replace(/^\//, '') });
        return out.push(file);
      }
      const reader = e.createReader();
      for (;;) { const part = await new Promise((ok, no) => reader.readEntries(ok, no)).catch(() => { lost++; return []; }); if (!part.length) break; for (const x of part) await walk(x); }
    };
    for (const e of entries) await walk(e);
    // Chrome does not open the files of a dropped folder when the page itself is a file.
    if (!out.length && location.protocol === 'file:') lost = 1;
    if (lost) say(location.protocol === 'file:' ? 'A dropped folder cannot be read when Afterglow is opened as a file. Use “Choose a folder”.' : `${count(lost, 'file')} in that folder could not be read.`, { error: true });
    return out;
  }

  function addFiles(files, opts = {}) {
    files = files.filter(f => !/^(\.|thumbs\.db$|desktop\.ini$)/i.test(f.name));
    if (!files.length) return;
    const items = files.map(file => ({ file, name: file.name, state: 'waiting', progress: 0 }));
    batch.items.push(...items); batch.running++; paint();
    const find = x => { const f = x?.file || x; return items.find(i => i.file === f) || items.find(i => i.name === (x?.name || f) && !DONE[i.state]); };
    batch.chain = batch.chain.then(async () => {
      try {
        const result = await lib().importFiles(files, {
          ...opts,
          onItem: x => { const i = find(x); if (i) { settle(i, x.state || x.status, x); paint(); } },
          onProgress: (x, part) => { const i = find(x); if (i) { i.progress = part; if (!DONE[i.state]) i.state = 'working'; paint(); } }
        });
        for (const [key, state] of [['added', 'added'], ['updated', 'updated'], ['duplicates', 'duplicate'], ['skipped', 'skipped'], ['unmatched', 'unmatched']])
          for (const x of result?.[key] || []) { const i = find(x); if (i && !DONE[i.state]) settle(i, state, x); }
      } catch (e) { for (const i of items) if (!DONE[i.state]) settle(i, 'skipped', { reason: failed(e) }); }
      for (const i of items) if (!DONE[i.state]) settle(i, 'skipped', { reason: 'No answer for this file.' });
      batch.running--; paint(); if (!batch.running) say(summary(), { quiet: page === 'home' }); // The list on the page already shows it.
    });
  }
  const DONE = { added: 'Added', updated: 'Joined', duplicate: 'Already here', skipped: 'Skipped', unmatched: 'Needs a track' };
  function settle(item, state, info = {}) {
    if (state === 'duplicates') state = 'duplicate'; if (state === 'joined') state = 'updated';
    item.state = DONE[state] ? state : 'working';
    item.track = info.track || item.track; item.reason = info.reason || item.reason; if (DONE[state]) item.progress = 1;
  }
  function summary() {
    const n = s => batch.items.filter(i => i.state === s).length;
    return [n('added') && `${n('added')} added`, n('updated') && `${n('updated')} joined to a song`, n('duplicate') && `${n('duplicate')} already here`, n('skipped') && `${n('skipped')} skipped`, n('unmatched') && `${n('unmatched')} without a track`].filter(Boolean).join(', ') + '.';
  }

  // Gives one file to one track, whatever the file is called.
  async function give(target, kind, file, onProgress) {
    const known = target.id && lib().tracks.find(t => t.id === target.id);
    const { slug, track, audio, video, ...facts } = target, base = known || facts;
    if (kind === 'lyrics') {
      const { lines } = readLrc(await file.text()); if (!lines.length) throw new Error('No times were found in that lyrics file.');
      return lib().save({ ...base, lines }, {}, onProgress);
    }
    return lib().save({ ...base }, { [kind]: file }, onProgress);
  }

  async function fillSlot(song, kind) {
    const [file] = await choose({ accept: PARTS[kind].accept }); if (!file || !root) return;
    const got = kindOf(file);
    if (got !== kind) return say(kind === 'audio' ? 'That is not a song file.' : 'That is not a video file.', { error: true });
    const key = song.slug + kind; uploads.set(key, 0); paint();
    try {
      // Looked up now, not when the button was drawn: the song may have been created a moment ago by the other slot.
      const fresh = lib().wanted().find(w => w.slug === song.slug) || song;
      const track = await give(fresh.track || fresh, kind, file, p => { uploads.set(key, p); paint(); });
      say(`${song.title}: ${kind === 'audio' ? 'song' : 'video'} added.`, { track });
    } catch (e) { say(failed(e), { error: true }); }
    uploads.delete(key); paint();
  }

  // ---------- Home: collection, drop area, uploads, folders ----------

  const FILTERS = { all: ['All', () => true], video: ['Missing video', t => !t.video], lyrics: ['Missing lyrics', t => !t.lines?.length], hidden: ['Hidden', t => t.hidden] };

  const sections = now => h('nav', { class: 'st-sections', 'aria-label': 'Manage' }, [['home', 'Library', () => openHome(null)], ['os', 'Joelito OS', () => openOs(null)]].map(([k, label, go]) =>
    h('button', { 'aria-current': k === now ? 'page' : null, 'data-k': 'go-' + k, onclick: go }, label)));

  function openHome(focusId) {
    dropPreview(); hush(); rows.clear(); page = place = 'home'; root.classList.remove('is-editing');
    const say1 = h('p', { class: 'st-hint' });
    const main = h('div', { class: 'st-home' }, sections('home'),
      h('div', { class: 'st-heading' }, h('h1', { tabindex: '-1' }, 'Library'),
        h('div', { class: 'st-actions' }, h('button', { class: 'st-btn', 'data-k': 'jump', onclick: () => { const t = root.querySelector('#st-uploads'); t.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }); t.focus({ preventScroll: true }); } }, 'My uploads'),
          h('button', { class: 'st-btn is-main', 'data-k': 'new', onclick: () => openEditor() }, 'Add a track'))),
      h('section', { class: 'st-drop', 'aria-label': 'Add files' },
        h('div', {}, h('strong', {}, h('span', { class: 'st-fine' }, 'Drop files or a folder anywhere on this page'), h('span', { class: 'st-coarse' }, 'Add files from this device')), h('p', { class: 'st-hint' }, 'Songs, videos, canvas loops, covers, artist photos and .lrc lyrics are sorted by name.')),
        h('div', { class: 'st-actions' },
          h('button', { class: 'st-btn', 'data-k': 'files', onclick: async () => addFiles(await choose({ multiple: true })) }, 'Choose files'),
          h('button', { class: 'st-btn', 'data-k': 'folder', onclick: async () => addFiles(await choose({ folder: true })) }, 'Choose a folder'))),
      h('section', { class: 'st-batch', hidden: true, 'aria-labelledby': 'st-batch-h' }),
      h('section', { class: 'st-wanted', 'aria-labelledby': 'st-wanted-h' }),
      h('section', { class: 'st-uploads' },
        h('div', { class: 'st-section-head' }, h('h2', { id: 'st-uploads', tabindex: '-1' }, 'My uploads'), h('p', { class: 'st-hint st-total' })),
        h('div', { class: 'st-tools' },
          h('label', { class: 'st-search' }, icon('search'), h('span', { class: 'st-sr' }, 'Search my uploads'), h('input', { type: 'search', placeholder: 'Search', value: home.query, 'data-k': 'search', oninput: e => { home.query = e.target.value; paint(); } })),
          h('div', { class: 'st-filters', role: 'group', 'aria-label': 'Filter' }, Object.entries(FILTERS).map(([k, [label]]) => h('button', { 'data-filter': k, 'data-k': 'f-' + k, onclick: () => { home.filter = k; paint(); } }, label, h('span'))))),
        h('div', { class: 'st-head-row', 'aria-hidden': 'true' }, h('span'), h('span'), h('span', {}, 'Track'), h('span', {}, 'Song'), h('span', {}, 'Video'), h('span', {}, 'Canvas'), h('span', {}, 'Lyrics'), h('span')),
        h('ul', { class: 'st-list' }), h('p', { class: 'st-empty', hidden: true }), h('label', { class: 'st-check st-demos' }, h('input', { type: 'checkbox', 'data-k': 'demos', onchange: e => showDemos(e.target.checked) }), 'Show the demo songs in the player'), h('div', { class: 'st-bar', role: 'group', 'aria-label': 'Selected tracks', hidden: true })),
      h('section', { class: 'st-folders', 'aria-labelledby': 'st-folders-h' }), say1);
    root.querySelector('.st-view').replaceChildren(main);
    watcher?.disconnect();
    watcher = new IntersectionObserver(list => { for (const e of list) if (e.isIntersecting) { watcher.unobserve(e.target); e.target.loadCover?.(); } }, { rootMargin: '400px' });
    drawHome(); drawFolders(); drawStorage(say1);
    const back = focusId && [...root.querySelectorAll('[data-k]')].find(e => e.dataset.k === 'edit-' + focusId);
    if (back) { back.focus({ preventScroll: true }); back.scrollIntoView({ block: 'center' }); } else if (focusId !== undefined) { root.querySelector('h1').focus({ preventScroll: true }); toTop(); }
  }
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const toTop = () => root.scrollIntoView({ block: 'start' });

  const refresh = () => { if (page === 'edit') draft?.sync?.(); else if (page === 'os') paintOs(); else paint(); };
  function paint() { if (root && page === 'home' && !frame) frame = requestAnimationFrame(() => { frame = 0; if (root && page === 'home') keepFocus(drawHome); }); }
  function drawHome() { drawBatch(); drawWanted(); drawList(); }

  function drawBatch() {
    const box = root.querySelector('.st-batch'), items = batch.items; box.hidden = !items.length; if (!items.length) return box.replaceChildren();
    const done = items.filter(i => DONE[i.state]).length, order = { unmatched: 0, skipped: 1, working: 2, waiting: 3 };
    const sorted = batch.running ? items : [...items].sort((a, b) => (order[a.state] ?? 4) - (order[b.state] ?? 4));
    if (!box.firstChild) box.append(h('div', { class: 'st-section-head' }, h('h2', { id: 'st-batch-h' }), h('button', { class: 'st-btn is-small', 'data-k': 'clear', onclick: () => { batch.items = []; paint(); root.querySelector('[data-k=files]').focus(); } }, 'Clear')), h('p', { class: 'st-hint' }), h('ul', { class: 'st-items', tabindex: '0', 'aria-label': 'Files' }));
    const [head, sub, list] = box.children;
    head.firstChild.textContent = batch.running ? `Adding ${Math.min(done + 1, items.length)} of ${items.length}` : 'Import results'; head.lastChild.hidden = !!batch.running;
    sub.textContent = done ? summary() : 'You can leave this page open and keep listening.';
    sorted.forEach((i, n) => { if (!i.el) i.el = h('li'); if (list.children[n] !== i.el) list.insertBefore(i.el, list.children[n] || null); drawItem(i); });
    while (list.children.length > sorted.length) list.lastChild.remove();
  }
  function drawItem(i) {
    const sig = [i.state, i.reason, i.track?.id, i.busy].join('|');
    if (i.sig === sig) { const p = i.el.querySelector('progress'); if (p) { if (i.progress > 0) p.value = i.progress; } return; }
    i.sig = sig;
    const text = { waiting: 'Waiting', working: 'Working', added: 'Added', updated: 'Joined to ' + (i.track?.title || 'a song'), duplicate: i.track ? `Already here, as ${i.track.title}` : 'Already in your library', skipped: i.reason || 'Skipped', unmatched: i.reason || 'No track goes with this name' }[i.state];
    i.el.className = 'is-' + i.state;
    i.el.replaceChildren(h('div', { class: 'st-item' }, h('span', { class: 'st-item-name', title: i.file.webkitRelativePath || i.name }, i.name), h('span', { class: 'st-item-state' }, i.state === 'added' || i.state === 'updated' ? icon('check') : null, i.state === 'skipped' ? 'Skipped. ' + text : text)));
    if (i.state === 'working') i.el.append(h('progress', { max: 1, 'aria-label': i.name, value: i.progress || null }));
    if (i.state === 'unmatched') i.el.append(assignRow(i));
  }
  function assignRow(i) {
    const wanted = lib().wanted().filter(w => !w.track), kinds = { art: ['art', 'profile'], video: ['video', 'canvas'], audio: ['audio'], lyrics: ['lyrics'] }[kindOf(i.file)] || [];
    if (!kinds.length) return '';
    const who = h('select', { 'aria-label': `Track for ${i.name}`, 'data-k': 'who-' + i.name }, h('option', { value: '' }, 'Choose a track'),
      mine().map(t => h('option', { value: t.id }, `${t.title}, ${t.artist}`)), wanted.map(w => h('option', { value: 'w:' + w.slug }, `${w.title}, ${w.artist}`)));
    const what = kinds.length > 1 && h('select', { 'aria-label': `Use ${i.name} as` }, kinds.map(k => h('option', { value: k }, PARTS[k].label)));
    return h('div', { class: 'st-assign' }, who, what, h('button', { class: 'st-btn is-small', disabled: i.busy, onclick: async e => {
      if (!who.value) { say('Choose a track first.'); return who.focus(); }
      const target = who.value.startsWith('w:') ? lib().wanted().find(w => 'w:' + w.slug === who.value) : mine().find(t => t.id === who.value);
      e.target.disabled = true;
      try { i.track = await give(target?.track || target, what ? what.value : kinds[0], i.file); i.state = 'updated'; i.reason = ''; say(`${i.name} joined to ${i.track.title}.`); paint(); root.querySelector('.st-items').focus(); }
      catch (err) { e.target.disabled = false; say(failed(err), { error: true }); }
    } }, 'Add to track'));
  }

  function drawWanted() {
    const box = root.querySelector('.st-wanted'), songs = lib().wanted(), ready = songs.reduce((n, s) => n + !!s.audio + !!s.video, 0);
    const sig = JSON.stringify([songs.map(s => [s.slug, s.audio, s.video, s.track?.id, s.track?.files, s.track?.art]), [...uploads]]);
    if (box.sig === sig) return; box.sig = sig;
    const one = [...new Set(songs.map(s => s.artist))];
    const slot = (song, kind) => {
      const has = song[kind], key = song.slug + kind, up = uploads.get(key), word = kind === 'audio' ? 'Song' : 'Video', file = song.track?.files?.[kind]?.name;
      return h('div', { class: 'st-slot' + (has ? ' is-ready' : ''), role: 'group', 'aria-label': `${word} for ${song.title}` },
        h('span', { class: 'st-slot-text' }, h('span', {}, word), h('small', { title: has ? file : null }, up != null ? 'Adding' : has ? [icon('check'), 'Ready'] : 'Needs a file')),
        up != null ? h('progress', { max: 1, value: up || null, 'aria-label': `Adding ${word.toLowerCase()} for ${song.title}` })
          : !has && h('button', { class: 'st-btn is-small', 'data-k': key, 'aria-label': `${PARTS[kind].add}: ${song.title}`, onclick: () => fillSlot(song, kind) }, PARTS[kind].add));
    };
    box.replaceChildren(
      h('div', { class: 'st-section-head' }, h('div', {}, h('h2', { id: 'st-wanted-h' }, 'Collection'), h('p', { class: 'st-hint' }, `${ready} of ${songs.length * 2} files ready. Afterglow does not come with these recordings. Add your own files.`)),
        ready < songs.length * 2 && h('button', { class: 'st-btn', 'data-k': 'all', onclick: async () => addFiles(await choose({ multiple: true }), one.length === 1 ? { artist: one[0] } : {}) }, 'Add the whole collection')),
      h('ul', { class: 'st-songs' }, songs.map(s => h('li', {}, coverBox(s.track), h('div', { class: 'st-name' }, h('strong', {}, s.title), h('small', {}, [s.artist, s.album, s.year].filter(Boolean).join(' · '))),
        slot(s, 'audio'), slot(s, 'video'),
        s.track ? h('button', { class: 'st-round', 'data-k': 'wedit-' + s.slug, 'aria-label': 'Edit ' + s.title, title: 'Edit', onclick: () => openEditor(s.track) }, icon('edit')) : h('span', { class: 'st-gap' })))));
  }

  function coverBox(track, tag = 'span', props = {}) {
    const box = h(tag, { ...props, class: 'st-thumb ' + (props.class || '') }, icon('note'));
    if (track?.art || track?.profile) {
      box.loadCover = async () => { const url = await lib().url(track, track.art ? 'art' : 'profile').catch(() => null); if (url) { const img = h('img', { alt: '', src: url }); img.onerror = () => img.remove(); box.prepend(img); } };
      watcher.observe(box);
    }
    return box;
  }

  const shown = () => {
    const words = home.query.toLowerCase().split(/\s+/).filter(Boolean), [, test] = FILTERS[home.filter];
    return mine().filter(t => test(t) && words.every(w => `${t.title} ${t.artist} ${t.album || ''}`.toLowerCase().includes(w)));
  };
  function drawList() {
    const all = mine(), list = root.querySelector('.st-list'), now = shown(), ids = new Set(all.map(t => t.id));
    for (const id of home.picked) if (!ids.has(id)) home.picked.delete(id);
    root.querySelector('.st-total').textContent = all.length ? count(all.length, 'track') : '';
    root.querySelector('.st-tools').hidden = root.querySelector('.st-head-row').hidden = !all.length;
    if (!now.length) root.querySelector('.st-head-row').hidden = true;
    for (const b of root.querySelectorAll('[data-filter]')) { b.setAttribute('aria-pressed', String(b.dataset.filter === home.filter)); b.lastChild.textContent = b.dataset.filter === 'all' ? '' : ` ${all.filter(FILTERS[b.dataset.filter][1]).length}`; }
    now.forEach((t, i) => {
      const sig = JSON.stringify([t.title, t.artist, t.album, t.hidden, t.art, t.profile, !!t.audio, !!t.video, !!t.canvas, t.lines?.length, t.added, t.show]);
      let row = rows.get(t.id); if (!row || row.sig !== sig) { const old = row?.el; row = { sig, el: listRow(t) }; rows.set(t.id, row); if (old?.parentNode) old.replaceWith(row.el); }
      row.el.querySelector('input').checked = home.picked.has(t.id); row.el.classList.toggle('is-picked', home.picked.has(t.id));
      if (list.children[i] !== row.el) list.insertBefore(row.el, list.children[i] || null);
    });
    while (list.children.length > now.length) list.lastChild.remove();
    const empty = root.querySelector('.st-empty'); empty.hidden = !!now.length;
    empty.textContent = !all.length ? 'Nothing here yet.' : home.query ? `No track matches “${home.query}”.` : { video: 'Every track has a video.', lyrics: 'Every track has lyrics.', hidden: 'No hidden tracks.' }[home.filter] || '';
    root.querySelector('.st-demos input').checked = demos().some(t => !t.hidden);
    drawBar(now);
  }
  function listRow(t) {
    const have = { audio: !!t.audio, video: !!t.video, canvas: !!t.canvas, lyrics: !!t.lines?.length }, words = Object.entries({ audio: 'song', video: 'video', canvas: 'canvas', lyrics: 'lyrics' }).filter(([k]) => have[k]).map(([, w]) => w);
    const plain = words.length ? words.join(', ') : 'no files';
    const act = (name, label, run) => h('button', { class: 'st-round', 'data-k': name + '-' + t.id, 'aria-label': `${label} ${t.title}`, title: label, onclick: run }, icon({ hide: t.hidden ? 'eye' : 'eyeOff', del: 'bin', edit: 'edit' }[name]));
    const cur = () => lib().tracks.find(x => x.id === t.id) || t;
    return h('li', { class: t.hidden ? 'is-hidden' : '' },
      h('label', { class: 'st-pick-box' }, h('input', { type: 'checkbox', 'data-k': 'pick-' + t.id, 'aria-label': 'Select ' + t.title, onchange: e => { home.picked[e.target.checked ? 'add' : 'delete'](t.id); paint(); } })),
      coverBox(t, 'button', { 'data-k': 'play-' + t.id, 'aria-label': 'Preview ' + t.title, title: 'Preview', onclick: () => previewTrack(cur()) }),
      h('div', { class: 'st-name' }, h('strong', {}, t.title), h('small', {}, [t.artist, t.album, t.hidden && 'Hidden', t.show && 'Joelito OS'].filter(Boolean).join(' · ')), h('small', { class: 'st-parts' }, plain[0].toUpperCase() + plain.slice(1))),
      Object.values(have).map(on => h('span', { class: 'st-has', 'aria-hidden': 'true' }, on ? icon('check') : '–')),
      h('div', { class: 'st-row-actions' }, act('hide', t.hidden ? 'Show' : 'Hide', () => setHidden([cur()], !t.hidden)), act('del', 'Delete', () => remove([cur()])), act('edit', 'Edit', () => openEditor(cur()))));
  }
  function drawBar(now) {
    const bar = root.querySelector('.st-bar'), picked = mine().filter(t => home.picked.has(t.id)); bar.hidden = !picked.length; if (!picked.length) return bar.replaceChildren();
    const every = now.length && now.every(t => home.picked.has(t.id)), anyShown = picked.some(t => !t.hidden);
    bar.replaceChildren(h('span', { role: 'status' }, `${picked.length} selected`),
      h('button', { class: 'st-btn is-small', 'data-k': 'b-all', onclick: () => { if (every) home.picked.clear(); else now.forEach(t => home.picked.add(t.id)); paint(); } }, every ? 'Select none' : 'Select all'),
      h('button', { class: 'st-btn is-small', 'data-k': 'b-hide', onclick: () => setHidden(picked, anyShown) }, anyShown ? 'Hide' : 'Show'),
      h('button', { class: 'st-btn is-small', 'data-k': 'b-del', onclick: () => remove(picked) }, 'Delete'));
  }

  async function showDemos(on) { try { for (const t of demos()) if (!!t.hidden === on) await lib().save({ ...t, hidden: !on }); say(on ? 'The demo songs are back in the player.' : 'The demo songs are hidden.'); } catch (e) { say(failed(e), { error: true }); } paint(); }
  async function setHidden(tracks, hidden) {
    try { for (const t of tracks) if (!!t.hidden !== hidden) await lib().save({ ...t, hidden }); say(`${tracks.length === 1 ? tracks[0].title : count(tracks.length, 'track')} ${hidden ? 'hidden from the player' : 'back in the player'}.`); }
    catch (e) { say(failed(e), { error: true }); }
    paint();
  }
  // What deleting does to the files. The server says per file whether it is Afterglow's own copy (`own`).
  function fate(tracks) {
    const server = tracks.filter(t => t.store === 'server'), local = tracks.length - server.length, own = server.flatMap(t => Object.values(t.files || {}).map(f => f?.own)), out = [];
    if (local) out.push(`${server.length ? count(local, 'track') + ' in this browser: the copy' : 'The copy kept in this browser'} is deleted and cannot be brought back. The original files on your computer are not touched.`);
    if (!server.length) return out;
    const stored = 'move to the folder media/.trash, where you can still get them back.', watched = 'stay where they are. Afterglow only stops showing them.';
    if (own.length && own.every(o => o === true)) out.push('The files ' + stored);
    else if (own.length && own.every(o => o === false)) out.push('The files ' + watched);
    else out.push('Files you uploaded here ' + stored, 'Files in your own folders ' + watched);
    return out;
  }
  async function remove(tracks) {
    if (!await confirm(tracks.length === 1 ? `Delete “${tracks[0].title}”?` : `Delete ${tracks.length} tracks?`, fate(tracks), 'Delete')) return false;
    let done = 0;
    try { for (const t of tracks) { await lib().remove(t.id); home.picked.delete(t.id); done++; } say(tracks.length === 1 ? `${tracks[0].title} deleted.` : `${done} tracks deleted.`); }
    catch (e) { say(failed(e), { error: true }); }
    if (page === 'home') { keepFocus(drawHome); if (document.activeElement === document.body) root.querySelector('#st-uploads').focus(); }
    return true;
  }

  // ---------- Folders and storage ----------

  async function drawFolders() {
    const box = root.querySelector('.st-folders');
    if (lib().mode !== 'server') return box.replaceChildren(h('h2', { id: 'st-folders-h' }, 'Folders'), h('p', { class: 'st-hint' }, 'Afterglow can also watch folders on this computer when you start it with Start-Afterglow.bat.'));
    let list; try { list = await lib().folders(); } catch (e) { return box.replaceChildren(h('h2', { id: 'st-folders-h' }, 'Folders'), h('p', { class: 'st-hint' }, failed(e))); }
    if (!root || page !== 'home') return;
    const store = async (next, text) => {
      try { await lib().setFolders(next); } catch (e) { say(failed(e), { error: true }); return false; }
      say(text); if (root && page === 'home') { const key = document.activeElement?.dataset.k; await drawFolders(); if (key) [...root?.querySelectorAll('.st-folders [data-k]') || []].find(x => x.dataset.k === key)?.focus(); } return true;
    };
    const path = h('input', { id: 'st-path', type: 'text', spellcheck: 'false', autocomplete: 'off', placeholder: 'C:\\Users\\you\\Music', 'data-k': 'path' });
    const result = h('div', { class: 'st-scan', role: 'status' }), report = () => result.replaceChildren(...scanNote.map(line => h('p', { class: 'st-hint' }, line))); report();
    const scan = h('button', { class: 'st-btn', 'data-k': 'scan', onclick: async () => {
      scan.disabled = true; scanNote = ['Reading your folders…']; report();
      try { scanNote = scanText(await lib().scan()); } catch (e) { scanNote = [failed(e)]; }
      scan.disabled = false; report(); paint();
    } }, 'Scan now');
    box.replaceChildren(
      h('div', { class: 'st-section-head' }, h('div', {}, h('h2', { id: 'st-folders-h' }, 'Folders'), h('p', { class: 'st-hint' }, 'Files stay where they are and are only read. Unless you import everything, only songs from the collection are taken.')), scan),
      h('ul', { class: 'st-paths' }, list.map((f, i) => h('li', {}, icon('folder'), h('div', { class: 'st-name' }, h('strong', {}, f.path)),
        h('label', { class: 'st-check' }, h('input', { type: 'checkbox', checked: !!f.all, 'data-k': 'all-' + f.path, onchange: async e => { if (!await store(list.map((x, n) => n === i ? { ...x, all: e.target.checked } : x), 'Saved. It counts from the next scan.')) e.target.checked = !e.target.checked; } }), 'Import everything in it'),
        h('button', { class: 'st-round', 'aria-label': 'Remove ' + f.path, title: 'Remove', onclick: () => store(list.filter((_, n) => n !== i), 'Folder removed. Its files were not touched.').then(() => root?.querySelector('#st-path')?.focus()) }, icon('close'))))),
      h('form', { class: 'st-add-path', onsubmit: async e => {
        e.preventDefault(); const value = path.value.trim().replace(/^"|"$/g, ''); if (!value) return path.focus();
        if (list.some(f => f.path.toLowerCase() === value.toLowerCase())) return say('That folder is already in the list.');
        await store([...list, { path: value, all: false }], 'Folder added. Scan now to read it.');
      } }, h('label', { for: 'st-path' }, 'Add a folder'), h('div', {}, path, h('button', { class: 'st-btn', type: 'submit' }, 'Add folder'))),
      result);
  }
  function scanText({ scanned = 0, matched = 0, added = 0, updated = 0, duplicates = 0, errors = 0, problems = [] } = {}) {
    if (!scanned && !errors) return ['No songs, videos, covers or lyrics were found.'];
    const left = scanned - matched, bits = [added && `${added} added`, updated && `${updated} updated`, duplicates && `${duplicates} already here`].filter(Boolean);
    return [`${count(scanned, 'file')} read. ${bits.length ? bits.join(', ') + '.' : 'Nothing new.'}`, left > 0 && `${count(left, 'file was', 'files were')} left out because no song goes with ${left === 1 ? 'it' : 'them'}.`,
      ...problems.slice(0, 5).map(p => `${p.path}: ${p.message}`), errors > 5 && `${errors - 5} more could not be read.`].filter(Boolean);
  }
  async function drawStorage(el) {
    if (lib().mode === 'server' || !navigator.storage?.estimate) return el.remove();
    try { const { usage, quota } = await navigator.storage.estimate(); el.textContent = `Your files take ${size(usage)} in this browser. About ${size(quota - usage)} is free. Clearing site data removes them.`; } catch { el.remove(); }
  }

  // ---------- Editor ----------

  const FIELDS = ['title', 'artist', 'album', 'year', 'trackNo', 'sound', 'videoOffset', 'colors', 'lrc', 'hidden', 'show', 'rights', 'tint', 'effect', 'instrumental'];
  const fieldsOf = t => ({ title: t.title || '', artist: t.artist || '', album: t.album || '', year: t.year ? String(t.year) : '', trackNo: t.trackNo ? String(t.trackNo) : '', sound: t.sound || (t.audio ? 'audio' : 'video'), videoOffset: +t.videoOffset || 0, colors: t.colors || null, lrc: t.lines?.length ? toLrc(t.lines) : t.lyrics || '', hidden: !!t.hidden, show: !!t.show, rights: !!t.rights, tint: t.tint || null, effect: t.effect || null, instrumental: !!t.instrumental });
  const dirty = d => !!d && (Object.keys(d.files).length > 0 || FIELDS.some(k => JSON.stringify(d.now[k]) !== JSON.stringify(d.was[k])));
  const guard = e => { if (dirty(draft)) { e.preventDefault(); e.returnValue = ''; } };

  async function leaveEditor() {
    if (draft?.busy) return;
    if (dirty(draft) && !await confirm('Leave without saving?', 'Your changes to this track will be lost.', 'Discard changes', 'Keep editing')) return;
    const { track, from } = draft; endDraft(); back(from, track.id || null);
  }
  const back = (from, id) => from === 'os' ? openOs(id) : openHome(id);
  function endDraft() { releaseUrls(); draft = null; removeEventListener('beforeunload', guard); }
  function releaseUrls() { for (const u of draft?.own || []) URL.revokeObjectURL(u); if (draft) { draft.own = []; draft.urls = {}; } }

  function openEditor(track, resume, from) {
    dropPreview(); hush(); page = 'edit'; root.classList.add('is-editing');
    if (!resume) { const was = fieldsOf(track || {}); draft = { track: track || {}, was, now: { ...was }, files: {}, urls: {}, own: [], colorsTouched: false, offsetTouched: false, from }; addEventListener('beforeunload', guard); }
    const d = draft, now = d.now, alive = () => root && draft === d && page === 'edit' && view.isConnected;
    preview = createPreview(); const pv = preview;
    const file = k => d.files[k], has = k => d.files[k] === null ? false : !!(d.files[k] || d.track[k]);
    const status = h('p', { class: 'st-hint is-status', role: 'status' });
    const field = (key, label, attrs = {}) => {
      const input = h('input', { type: 'text', value: now[key], maxlength: 200, 'data-k': 'ed-' + key, autocomplete: 'off', ...attrs, oninput: () => { now[key] = input.value; input.removeAttribute('aria-invalid'); changed(); } });
      return h('label', { class: 'st-field' }, label, input);
    };

    // Files
    const picks = {};
    const pick = k => {
      const p = PARTS[k], round = k === 'profile', small = k === 'art' || k === 'profile';
      const pic = h('span', { class: 'st-pic' + (round ? ' is-round' : '') + (small ? '' : ' is-symbol') }), sub = h('small');
      const open = h('button', { class: 'st-pick-main', 'data-k': 'pick-' + k, onclick: async () => { const [f] = await choose({ accept: p.accept }); if (f && alive()) put(k, f); } }, pic, h('span', { class: 'st-pick-text' }, p.label, sub), small ? null : h('span', { class: 'st-plus' }, icon('plus')));
      const off = h('button', { class: 'st-round', 'aria-label': 'Remove ' + p.label.toLowerCase(), title: 'Remove', onclick: () => { if (d.track[k]) d.files[k] = null; else delete d.files[k]; if (k !== 'profile') now.rights = false; load(k).then(() => open.focus()); } }, icon('close'));
      picks[k] = { pic, sub, off, open }; return h('div', { class: 'st-pick' }, open, off);
    };
    function put(k, f) {
      const got = kindOf(f), want = { audio: 'audio', video: 'video', canvas: 'video', art: 'art', profile: 'art' }[k];
      if (!f.size) return tell(`${f.name} is empty.`, true);
      if (got !== want) return tell(`${f.name} does not look like ${{ audio: 'a song', video: 'a video', art: 'an image' }[want]}.`, true);
      d.files[k] = f; tell(''); if (k !== 'profile') now.rights = false; // Another file, another confirmation.
      if (k === 'audio' || k === 'video') { now.videoOffset = offset.value = 0; d.offsetTouched = false; matchNote.textContent = ''; } // New files, new timing. The library matches it after saving.
      if (k === 'audio' && has('video') && !d.track.audio) now.sound = 'audio';
      load(k);
    }
    const tell = (text, bad) => { status.textContent = text; status.classList.toggle('is-error', !!bad); };
    async function load(k) {
      const old = d.urls[k]; if (old && d.own.includes(old)) { URL.revokeObjectURL(old); d.own = d.own.filter(u => u !== old); }
      const f = file(k); let url = null;
      if (f) { url = URL.createObjectURL(f); d.own.push(url); } else if (f !== null && d.track[k]) url = await lib().url(d.track, k).catch(() => null);
      if (!alive()) return; d.urls[k] = url;
      const { pic, sub, off } = picks[k]; off.hidden = !has(k);
      sub.textContent = f ? f.name : has(k) ? d.track.files?.[k]?.name || 'Saved' : PARTS[k].hint;
      if (k === 'art' || k === 'profile') pic.replaceChildren(url ? h('img', { alt: '', src: url }) : icon('plus')); else pic.replaceChildren(icon(PARTS[k].icon));
      if (k === 'art' && !d.colorsTouched && (f || (url && !now.colors))) extract(url, !f);
      if (k === 'art' && f === null && !d.colorsTouched) now.colors = null;
      if ((k === 'audio' || k === 'video') && !(has('audio') && has('video'))) now.sound = has('audio') || !has('video') ? 'audio' : 'video';
      changed();
    }
    async function extract(url, quiet) {
      if (!url) return; const c = await Promise.resolve(lib().colors(url)).catch(() => null);
      if (!alive() || !c) return; now.colors = c; if (quiet) d.was.colors = c; changed();
    }

    // Sound and timing
    const radio = (value, label) => h('label', {}, h('input', { type: 'radio', name: 'st-sound', value, 'data-k': 'snd-' + value, checked: now.sound === value, onchange: () => { now.sound = value; changed(); } }), h('span', {}, label));
    const offset = h('input', { type: 'number', step: 0.05, value: now.videoOffset, id: 'st-offset', 'data-k': 'offset', oninput: () => { now.videoOffset = Math.max(-600, Math.min(600, +offset.value || 0)); d.offsetTouched = true; changed(); } });
    const nudge = by => h('button', { class: 'st-btn is-small', 'aria-label': `${by > 0 ? 'Later' : 'Earlier'} by ${Math.abs(by)} seconds`, onclick: () => setOffset(now.videoOffset + by) }, (by > 0 ? '+' : '−') + Math.abs(by));
    const setOffset = v => { now.videoOffset = Math.round(v * 1000) / 1000; d.offsetTouched = true; offset.value = now.videoOffset; changed(); };
    const matchNote = h('p', { class: 'st-hint', role: 'status' });
    const together = h('button', { class: 'st-btn is-small', 'data-k': 'both', onclick: () => pv.both ? pv.stop() : pv.start({ both: true }) }, 'Play both');
    const match = h('button', { class: 'st-btn is-small', 'data-k': 'match', onclick: async () => {
      match.disabled = true; matchNote.textContent = 'Comparing the song with the sound of the video…';
      try {
        const r = await lib().align(alignTrack());
        if (!alive()) return;
        if (!r?.confidence) matchNote.textContent = 'No match was found. Set the time by hand.';
        else { setOffset(r.offset); matchNote.textContent = r.confidence < 0.5 ? 'This is a guess. Play both and check it.' : `Matched at ${r.offset.toFixed(2)} seconds.`; }
      } catch (e) { matchNote.textContent = failed(e); }
      match.disabled = false;
    } }, 'Match automatically');
    // Addresses instead of stored keys, so files that are not saved yet can be compared too.
    const meta = k => file(k) ? { name: file(k).name, size: file(k).size } : d.track.files?.[k];
    const alignTrack = () => ({ store: 'demo', duration: Number.isFinite(pv.audioLength) ? pv.audioLength : null, audio: d.urls.audio, video: d.urls.video, files: { audio: meta('audio'), video: meta('video') } });
    const timing = h('fieldset', { class: 'st-group' }, h('legend', {}, 'Sound while the video plays'),
      h('div', { class: 'st-choice' }, radio('audio', 'Song file'), radio('video', 'Sound of the video')),
      h('div', { class: 'st-timing' }, h('label', { for: 'st-offset' }, 'Video runs ahead by'), h('div', { class: 'st-offset' }, nudge(-0.5), nudge(-0.05), h('span', { class: 'st-num' }, offset, 's'), nudge(0.05), nudge(0.5)),
        h('p', { class: 'st-hint' }, 'Use this when the video has extra footage before the song starts. When you play both and hear no echo, the time is right.'),
        h('div', { class: 'st-actions' }, match, together), matchNote));

    // Lyrics
    const lyrics = h('textarea', { rows: 7, spellcheck: 'false', id: 'st-lrc', 'data-k': 'lrc', value: now.lrc, placeholder: '[00:12.50] First line\n[00:16.20] Second line', oninput: () => { now.lrc = lyrics.value; changed(); } });
    const lyricNote = h('p', { class: 'st-hint', role: 'status' });
    const setTime = h('button', { class: 'st-btn is-small', 'data-k': 'stamp', hidden: true, onclick: () => {
      const { untimed } = readLrc(lyrics.value), all = lyrics.value.split('\n'), i = untimed[0]; if (i === undefined) return;
      all[i] = stamp(pv.time) + ' ' + all[i].trim(); now.lrc = lyrics.value = all.join('\n');
      const at = all.slice(0, i).join('\n').length; lyrics.scrollTop = Math.max(0, (i - 2) * 24); lyrics.setSelectionRange(at, at); changed();
    } });
    const lrcFile = async f => { const text = await f.text(); if (!alive()) return; lyrics.value = now.lrc = text.replace(/\r\n?/g, '\n').trim(); changed(); };
    const words = h('div', { class: 'st-group' }, h('div', { class: 'st-line' }, h('label', { for: 'st-lrc' }, 'Lyrics'), h('button', { class: 'st-btn is-small', 'data-k': 'lrc-file', onclick: async () => { const [f] = await choose({ accept: '.lrc,.txt,text/plain' }); if (f) lrcFile(f); } }, 'Choose .lrc file')), lyrics, h('div', { class: 'st-line' }, lyricNote, setTime));

    // Colours
    const swatches = [0, 1, 2].map(i => h('input', { type: 'color', 'aria-label': ['First', 'Second', 'Third'][i] + ' colour', 'data-k': 'c' + i, oninput: e => { const c = [...(now.colors || ['#ffb599', '#6b3a4d', '#1c1420'])]; c[i] = e.target.value; now.colors = c; d.colorsTouched = true; changed(); } }));
    const reset = h('button', { class: 'st-btn is-small', 'data-k': 'recolour', onclick: () => { d.colorsTouched = false; extract(d.urls.art); } }, 'Take from the cover');
    const colours = h('div', { class: 'st-group' }, h('span', { class: 'st-label', id: 'st-colours' }, 'Colours'), h('div', { class: 'st-swatches', role: 'group', 'aria-labelledby': 'st-colours' }, swatches, reset));

    // Joelito OS
    const tick = (key, label) => h('label', { class: 'st-check' }, h('input', { type: 'checkbox', checked: now[key], 'data-k': 'os-' + key, onchange: e => { now[key] = e.target.checked; changed(); } }), h('span', {}, label));
    const showIt = tick('show', 'Show in Joelito OS'), rights = tick('rights', 'I made this or have permission to share it publicly'), instrumental = tick('instrumental', 'Instrumental, no lyrics to show');
    const tint = h('input', { type: 'color', 'aria-label': 'Accent colour', 'data-k': 'os-tint', oninput: () => { now.tint = tint.value; changed(); } });
    const tintReset = h('button', { class: 'st-btn is-small', 'data-k': 'os-tint-reset', onclick: () => { now.tint = null; changed(); tint.focus(); } }, 'Take from the cover');
    const effect = h('select', { id: 'st-effect', 'data-k': 'os-effect', onchange: () => { now.effect = effect.value || null; changed(); } }, Object.entries(EFFECTS).map(([v, label]) => h('option', { value: v, selected: v === (now.effect || '') }, label)));
    const osNote = h('p', { class: 'st-hint' });
    const osMore = h('div', { class: 'st-os-more' },
      h('div', { class: 'st-os-pair' }, h('div', {}, h('span', { class: 'st-label' }, 'Accent colour'), h('div', { class: 'st-swatches' }, tint, tintReset)), h('div', {}, h('label', { class: 'st-label', for: 'st-effect' }, 'Desktop effect'), effect)),
      instrumental, rights);
    const os = h('div', { class: 'st-group st-os', role: 'group', 'aria-label': 'Joelito OS' }, h('span', { class: 'st-label' }, 'Joelito OS'), showIt, osNote, osMore);

    const facts = h('dl', { class: 'st-facts' });
    const hide = h('label', { class: 'st-check' }, h('input', { type: 'checkbox', checked: now.hidden, 'data-k': 'hidden', onchange: e => { now.hidden = e.target.checked; changed(); } }), 'Hide from the player');
    const progress = h('progress', { max: 1, value: 0, hidden: true, 'aria-label': 'Saving' });
    const save = h('button', { class: 'st-btn is-main', type: 'submit', 'data-k': 'save' }, d.track.id ? 'Save changes' : 'Add to library');
    const cancel = h('button', { class: 'st-btn', 'data-k': 'cancel', onclick: leaveEditor }, 'Cancel');
    const aside = h('aside', {}, pv.el);
    const form = h('form', { class: 'st-form', novalidate: true, onsubmit: submit },
      h('div', { class: 'st-inputs' },
        h('div', { class: 'st-pair' }, field('title', 'Track title', { placeholder: 'Song name', required: true }), field('artist', 'Artist', { placeholder: 'Artist name', required: true })),
        h('div', { class: 'st-trio' }, field('album', 'Album', { placeholder: 'Optional' }), field('year', 'Year', { inputmode: 'numeric', maxlength: 4 }), field('trackNo', 'Track no.', { inputmode: 'numeric', maxlength: 3 })),
        h('div', { class: 'st-pair' }, pick('art'), pick('profile')), pick('audio'), pick('video'), pick('canvas'),
        timing, words, colours, os, facts,
        h('div', { class: 'st-line' }, hide, d.track.id && h('button', { class: 'st-btn is-small', onclick: async () => { const t = d.track; if (await remove([t])) { if (!lib().tracks.some(x => x.id === t.id)) { endDraft(); back(d.from, null); } } } }, 'Delete track'))),
      aside,
      h('div', { class: 'st-save' }, progress, status, h('div', { class: 'st-actions' }, save, cancel)));
    const view = h('div', { class: 'st-edit' }, h('div', { class: 'st-heading' }, h('h1', { tabindex: '-1' }, d.track.id ? 'Edit track' : 'Add a track'), h('button', { class: 'st-btn', 'data-k': 'back', onclick: leaveEditor }, d.from === 'os' ? 'Joelito OS' : 'My uploads')), form);
    d.put = put; d.lrcFile = lrcFile;
    // The library may find the timing or colours while the editor is open. Take them unless they were changed here.
    d.sync = () => {
      const live = d.track.id && fieldsOf(d.track); if (!live || d.busy) return;
      if (!d.offsetTouched && !d.files.audio && !d.files.video) { d.was.videoOffset = now.videoOffset = live.videoOffset; offset.value = live.videoOffset; }
      if (!d.colorsTouched && !('art' in d.files) && live.colors) d.was.colors = now.colors = live.colors;
      if (now.rights === d.was.rights) d.was.rights = now.rights = live.rights;
      changed();
    };

    const length = () => Number.isFinite(pv.audioLength) ? pv.audioLength : d.files.audio ? null : d.track.duration || (Number.isFinite(pv.videoLength) ? pv.videoLength : null);
    function changed() {
      if (!alive()) return;
      const read = readLrc(now.lrc, length()), n = read.lines.length;
      lyricNote.classList.toggle('is-error', !!read.problems.length);
      lyricNote.textContent = !now.lrc.trim() ? 'Optional. Each line starts with its time.' : read.problems.length ? read.problems.slice(0, 2).join(' ') + (read.problems.length > 2 ? ` And ${read.problems.length - 2} more.` : '')
        : read.untimed.length ? `${count(read.untimed.length, 'line has', 'lines have')} no time yet${n ? '' : ', so the player cannot follow along'}. Play the preview and press the button as each line starts.` : `${count(n, 'line')}, from ${clock(read.lines[0]?.time)} to ${clock(read.lines.at(-1)?.time)}. The times look right.`;
      setTime.hidden = !read.untimed.length; if (read.untimed.length) setTime.textContent = `Set time for line ${read.untimed[0] + 1}`;
      timing.hidden = !(has('audio') && has('video')); for (const r of timing.querySelectorAll('[type=radio]')) r.checked = r.value === now.sound;
      reset.disabled = !d.urls.art; const c = now.colors || ['#ffb599', '#6b3a4d', '#1c1420']; swatches.forEach((s, i) => { s.value = c[i] || c[0]; }); colours.classList.toggle('is-unset', !now.colors); colours.hidden = !now.colors && !Object.keys(PARTS).some(has);
      pv.set({ title: now.title, artist: now.artist, art: d.urls.art || (!Object.keys(PARTS).some(has) ? 'assets/0.webp' : null), photo: d.urls.profile, audio: d.urls.audio, video: d.urls.video, canvas: d.urls.canvas, lines: read.lines, colors: now.colors, sound: now.sound, offset: now.videoOffset });
      const rows = ['audio', 'video', 'canvas'].filter(has).map(k => { const f = file(k), m = d.track.files?.[k], len = k === 'audio' ? pv.audioLength : k === 'video' ? pv.videoLength : NaN; return [PARTS[k].label, [clock(len) || (k === 'audio' && !f ? clock(d.track.duration) : ''), (f || m?.size) && size((f || m).size), ext((f || m)?.name).toUpperCase()].filter(Boolean).join(' · ') || 'Saved']; });
      facts.replaceChildren(...rows.map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, b)))); facts.hidden = !rows.length;
      osMore.hidden = !now.show; rights.firstChild.checked = now.rights; tint.value = now.tint || now.colors?.[0] || '#f29b7c'; tintReset.disabled = !now.tint;
      osNote.textContent = !now.show ? 'Off. This track stays in your private library.' : now.rights ? 'It becomes public when you publish on the Joelito OS page.' : 'It cannot be published until you confirm that you may share it.';
      const isDirty = dirty(d); save.disabled = d.track.id ? !isDirty : false;
      if (!d.busy && !status.classList.contains('is-error')) status.textContent = isDirty && d.track.id ? 'Unsaved changes' : '';
    }
    pv.el.addEventListener('meta', changed);
    pv.el.addEventListener('playchange', () => { together.textContent = pv.both ? 'Stop' : 'Play both'; aside.classList.toggle('is-playing', pv.playing); });

    async function submit(e) {
      e.preventDefault(); if (d.busy) return;
      const bad = ['title', 'artist'].find(k => !now[k].trim());
      const wrong = (key, text) => { tell(text, true); const el = [...form.querySelectorAll('[data-k]')].find(x => x.dataset.k === key); el.setAttribute('aria-invalid', 'true'); el.focus(); };
      if (bad) return wrong('ed-' + bad, bad === 'title' ? 'Enter the title.' : 'Enter the artist.');
      if (now.year && !/^\d{4}$/.test(now.year.trim())) return wrong('ed-year', 'The year needs four digits.');
      if (now.trackNo && !/^\d{1,3}$/.test(now.trackNo.trim())) return wrong('ed-trackNo', 'The track number must be a number.');
      if (!has('audio') && !has('video')) { tell('Choose a song, a video, or both.', true); return picks.audio.open.focus(); }
      const read = readLrc(now.lrc), plain = !read.lines.length; if (read.untimed.length && !plain) return wrong('lrc', 'Some lyric lines have a time and some do not. Set the missing times or remove those lines.');
      d.busy = true; pv.stop(); form.inert = true; progress.hidden = false; progress.removeAttribute('value'); tell('Saving…');
      const isNew = !d.track.id, all = { title: now.title.trim(), artist: now.artist.trim(), album: now.album.trim() || null, year: +now.year || null, trackNo: +now.trackNo || null, sound: now.sound, colors: now.colors, hidden: now.hidden, show: now.show, rights: now.rights, tint: now.tint, effect: now.effect, instrumental: now.instrumental };
      // Only what was changed here: the library may have found the timing or colours in the meantime.
      const data = isNew ? all : { id: d.track.id }; if (!isNew) for (const k in all) if (JSON.stringify(now[k]) !== JSON.stringify(d.was[k])) data[k] = all[k];
      data.confirmed = now.rights; // asked for again when a file changes
      if (d.offsetTouched) data.videoOffset = now.videoOffset;
      if (now.lrc !== d.was.lrc) { data.lines = plain ? null : read.lines; data.lyrics = plain ? now.lrc.trim() || null : null; }
      const sound = now.sound;
      try {
        const saved = await lib().save(data, d.files, p => { progress.value = p; });
        if (saved.audio && saved.video && saved.sound !== sound) await lib().save({ id: saved.id, sound });
        d.busy = false; if (draft === d) endDraft(); if (!root) return;
        back(d.from, saved.id); say(isNew ? `${saved.title} is in your library.` : `${saved.title} saved.`, saved.hidden ? {} : { track: saved });
      } catch (err) { d.busy = false; form.inert = false; progress.hidden = true; tell(failed(err), true); save.focus(); }
    }

    root.querySelector('.st-view').replaceChildren(view);
    for (const k of Object.keys(PARTS)) load(k);
    changed(); if (resume) say('Your unsaved changes are still here.');
    view.querySelector('h1').focus({ preventScroll: true }); toTop();
    if (d.from === 'os' && !resume) { os.scrollIntoView({ block: 'center' }); showIt.firstChild.focus({ preventScroll: true }); }
  }

  // ---------- Joelito OS: what visitors of the portfolio can play ----------
  // `base` is the public collection as it is in the portfolio, `plan` what the owner wants it to become. Nothing leaves before Publish.

  const os = { base: null, text: '', folder: null, files: [], problem: '', plan: null, open: new Set(), asking: false, note: '' };
  const SLUGS = ['forme', 'signbridge', 'transitgo', 'jyn', 'afterglow', 'liloan'];
  const kept = () => { try { return JSON.parse(localStorage.getItem('ag:joelito')) || null; } catch { return null; } };
  const keepPlan = () => { try { localStorage.setItem('ag:joelito', JSON.stringify({ text: os.text, plan: os.plan })); } catch { /* it lasts until the page closes */ } };
  function setBase({ text, manifest = null, folder = null, files = [], problem = '' }) {
    Object.assign(os, { folder, files, problem, base: null, plan: null, text: '' }); if (!text) return;
    os.base = manifest || AG.publish.check(AG.publish.parse(text)); os.text = text;
    const old = kept(), fresh = AG.publish.planOf(os.base); os.plan = old?.text === text && old.plan ? old.plan : fresh;
    os.note = old && old.text !== text && !AG.publish.same(old.plan, AG.publish.planOf(AG.publish.parse(old.text))) ? 'music.js was changed since you were last here. Your unpublished playlist changes were set aside.' : '';
    keepPlan();
  }
  const songsNow = () => os.base ? AG.publish.songs(os.base, lib().tracks, os.plan.removed) : [];
  const titleOf = s => (s.track || s.entry).title;

  let osFrame = 0;
  const paintOs = () => { if (!osFrame) osFrame = requestAnimationFrame(() => { osFrame = 0; if (root && page === 'os') keepFocus(drawOs); }); };
  async function openOs(focusId) {
    dropPreview(); hush(); page = place = 'os'; root.classList.remove('is-editing');
    root.querySelector('.st-view').replaceChildren(h('div', { class: 'st-home st-public' }, sections('os'),
      h('div', { class: 'st-heading' }, h('h1', { tabindex: '-1' }, 'Joelito OS'), h('button', { class: 'st-btn is-main', 'data-k': 'review', hidden: true, onclick: openReview }, 'Review and publish')),
      h('div', { class: 'st-os-body' }, h('p', { class: 'st-hint' }, 'Opening the public collection…'))));
    const view = root.querySelector('.st-public');
    if (focusId !== undefined) { root.querySelector('h1').focus({ preventScroll: true }); toTop(); }
    try {
      if (lib().mode === 'server') setBase(await lib().portfolio.get());
      else if (!os.base) { const old = kept(); if (old?.text) try { setBase({ text: old.text }); } catch { /* choose the file again */ } }
    } catch (e) { os.base = null; os.problem = failed(e); }
    if (!root || !view.isConnected) return; drawOs();
    const row = focusId && [...view.querySelectorAll('[data-k]')].find(e => e.dataset.k === 'os-edit-' + focusId); if (row) { row.focus({ preventScroll: true }); row.scrollIntoView({ block: 'center' }); }
  }

  function drawOs() {
    const body = root.querySelector('.st-os-body'); root.querySelector('[data-k=review]').hidden = !os.base;
    body.replaceChildren(...[
      h('p', { class: 'st-hint st-lead' }, 'Every visitor of the portfolio can play and download what is listed here. The rest of your library stays private.'), os.note && h('p', { class: 'st-hint is-error', role: 'status' }, os.note),
      drawPlace(), os.base && drawSongs(), os.base && drawPlaylists(), os.base && drawProjects()].filter(Boolean));
  }
  const heading = (id, title, hint, ...rest) => h('div', { class: 'st-section-head' }, h('div', {}, h('h2', { id }, title), hint && h('p', { class: 'st-hint' }, hint)), ...rest);

  function drawPlace() {
    if (lib().mode !== 'server') {
      const ask = async () => { const [f] = await choose({ accept: '.js,text/javascript' }); if (!f) return; try { setBase({ text: await f.text() }); say('The public collection is open.'); } catch (e) { say(failed(e), { error: true }); } drawOs(); };
      return h('section', { 'aria-labelledby': 'st-place' }, heading('st-place', 'Portfolio', os.base ? 'Working from the music.js you chose. Choose it again if it was changed since.' : 'Choose assets/data/music.js from your portfolio folder. Afterglow then gives you a .zip to unpack there.',
        h('button', { class: 'st-btn', 'data-k': 'place', onclick: ask }, os.base ? 'Choose again' : 'Choose music.js')));
    }
    if (os.folder && !os.problem && !os.asking) return h('section', { 'aria-labelledby': 'st-place' }, heading('st-place', 'Portfolio', null, h('button', { class: 'st-btn', 'data-k': 'place', onclick: () => { os.asking = true; drawOs(); root.querySelector('#st-portfolio').focus(); } }, 'Change')), h('p', { class: 'st-place' }, icon('folder'), h('span', {}, os.folder)));
    const input = h('input', { id: 'st-portfolio', type: 'text', value: os.folder || '', spellcheck: 'false', autocomplete: 'off', placeholder: 'C:\\Users\\you\\portfolio', 'data-k': 'portfolio' });
    return h('section', { 'aria-labelledby': 'st-place' }, h('h2', { id: 'st-place' }, 'Portfolio'), os.problem && h('p', { class: 'st-hint is-error', role: 'status' }, os.problem),
      h('form', { class: 'st-add-path is-plain', onsubmit: async e => {
        e.preventDefault(); const value = input.value.trim().replace(/^"|"$/g, ''); if (!value) return input.focus();
        try { setBase(await lib().portfolio.choose(value)); os.asking = false; drawOs(); root.querySelector('[data-k=place]').focus(); say('The public collection is open.'); } catch (err) { say(failed(err), { error: true }); }
      } }, h('label', { for: 'st-portfolio' }, 'Folder of the portfolio on this computer'), h('div', {}, input, h('button', { class: 'st-btn', type: 'submit' }, 'Open'), os.asking && h('button', { class: 'st-btn', onclick: () => { os.asking = false; drawOs(); root.querySelector('[data-k=place]').focus(); } }, 'Cancel'))));
  }

  function drawSongs() {
    const list = songsNow(), others = mine().filter(t => !t.show), staying = list.filter(s => !s.gone);
    const pickSong = h('select', { 'aria-label': 'Song from your library', 'data-k': 'os-pick' }, h('option', { value: '' }, 'Song from your library'), others.map(t => h('option', { value: t.id }, `${t.title}, ${t.artist}`)));
    const showTrack = async (track, on) => { try { await lib().save({ id: track.id, show: on }); } catch (e) { say(failed(e), { error: true }); } };
    return h('section', { 'aria-labelledby': 'st-pub-songs' }, heading('st-pub-songs', 'Songs', `${count(staying.length, 'song')} after the next publish.`),
      h('ul', { class: 'st-rows' }, list.map(s => {
        const { entry, track, gone } = s, song = track || entry, { blocks } = track && !gone ? AG.publish.look(track) : { blocks: [] };
        const state = gone ? 'Comes out when you publish' : blocks.length ? blocks[0] : !entry ? 'New' : 'Public';
        const act = on => { if (track) showTrack(track, on); else { os.plan.removed = on ? os.plan.removed.filter(id => id !== entry.id) : [...os.plan.removed, entry.id]; keepPlan(); paintOs(); } };
        return h('li', { class: gone ? 'is-gone' : '' }, publicCover(entry, track), h('div', { class: 'st-name' }, h('strong', {}, song.title), h('small', {}, [song.artist, song.album].filter(Boolean).join(' · '))),
          h('span', { class: 'st-state' + (blocks.length ? ' needs' : '') }, state),
          h('div', { class: 'st-row-actions' }, track && h('button', { class: 'st-round', 'data-k': 'os-edit-' + track.id, 'aria-label': 'Edit ' + song.title, title: 'Edit', onclick: () => openEditor(track, false, 'os') }, icon('edit')),
            gone ? h('button', { class: 'st-btn is-small', 'data-k': 'os-act-' + s.key, 'aria-label': `Keep ${song.title}`, onclick: () => act(true) }, 'Keep') : h('button', { class: 'st-round', 'data-k': 'os-act-' + s.key, 'aria-label': `Take ${song.title} out`, title: 'Take out', onclick: () => act(false) }, icon('close'))));
      })), !list.length && h('p', { class: 'st-empty' }, 'No public songs.'),
      others.length > 0 && h('div', { class: 'st-adder' }, pickSong, h('button', { class: 'st-btn', 'data-k': 'os-add', onclick: async () => { const t = mine().find(x => x.id === pickSong.value); if (!t) return pickSong.focus(); await showTrack(t, true); if (t.show) t.rights ? say(`${t.title} is on the list.`) : openEditor(t, false, 'os'); } }, 'Add song')));
  }
  function publicCover(entry, track) {
    const file = AG.publish.fileOf(entry?.art), box = h('span', { class: 'st-thumb' }, icon('note'));
    const put = src => { if (!src) return; const img = h('img', { alt: '', src }); img.onerror = () => img.remove(); box.prepend(img); };
    if (track?.art) lib().url(track, 'art').then(put, () => {}); else if (file && lib().mode === 'server') put('api/publish/cover/' + file);
    return box;
  }

  function drawPlaylists() {
    const songs = songsNow().filter(s => !s.gone), find = ref => songs.find(s => s.key === ref), { playlists } = os.plan, change = () => { keepPlan(); paintOs(); };
    // A new song is known by its library id until it is published, so older references to it still count.
    const full = p => p.tracks.map(find).filter(Boolean);
    const move = (p, ref, by) => { const now = full(p).map(s => s.key), i = now.indexOf(ref); now.splice(i, 1); if (by) now.splice(i + by, 0, ref); p.tracks = now; change();
      // At either end one arrow switches off, so the focus goes to the other one.
      if (by) requestAnimationFrame(() => { const at = way => root?.querySelector(`[data-k="${way}-${p.id}-${CSS.escape(ref)}"]`), key = by < 0 ? 'up' : 'down', el = at(key); (el?.disabled ? at(by < 0 ? 'down' : 'up') : el)?.focus({ preventScroll: true }); });
    };
    const row = p => {
      const open = os.open.has(p.id), list = full(p), rest = songs.filter(s => !list.includes(s)), id = 'st-pl-' + p.id;
      const title = h('strong', {}, p.name || 'Untitled'), text = (key, label, max) => h('label', { class: 'st-field' }, label, h('input', { type: 'text', value: p[key] || '', maxlength: max, autocomplete: 'off', 'data-k': `pl-${key}-${p.id}`, oninput: e => { p[key] = e.target.value; if (key === 'name') title.textContent = p.name || 'Untitled'; keepPlan(); } }));
      const add = h('select', { 'aria-label': `Add a song to ${p.name}`, 'data-k': 'pl-add-' + p.id, onchange: e => { if (e.target.value) { p.tracks = [...list.map(s => s.key), e.target.value]; change(); } } }, h('option', { value: '' }, 'Add a song'), rest.map(s => h('option', { value: s.key }, `${titleOf(s)}, ${(s.track || s.entry).artist}`)));
      return h('li', {}, h('button', { class: 'st-fold', 'aria-expanded': String(open), 'aria-controls': id, 'data-k': 'pl-' + p.id, onclick: () => { os.open[open ? 'delete' : 'add'](p.id); paintOs(); } }, h('span', { class: 'st-name' }, title, h('small', {}, list.length ? count(list.length, 'song') + (os.plan.featured === p.id ? ' · Featured' : '') : 'Empty, hidden from visitors')), icon('more')),
        open && h('div', { class: 'st-fold-body', id },
          h('div', { class: 'st-os-pair' }, text('name', 'Name', 80), h('label', { class: 'st-field' }, 'Cover', h('select', { 'data-k': 'pl-cover-' + p.id, onchange: e => { p.cover = e.target.value; keepPlan(); } }, Object.entries(COVERS).map(([v, label]) => h('option', { value: v, selected: v === p.cover }, label))))), text('note', 'Note', 200),
          h('ol', { class: 'st-order' }, list.map((s, i) => h('li', {}, h('span', { class: 'st-num-text' }, i + 1), h('div', { class: 'st-name' }, h('strong', {}, titleOf(s)), h('small', {}, (s.track || s.entry).artist)),
            h('button', { class: 'st-round', disabled: !i, 'data-k': `up-${p.id}-${s.key}`, 'aria-label': `Move ${titleOf(s)} up`, onclick: () => move(p, s.key, -1) }, icon('up')),
            h('button', { class: 'st-round', disabled: i === list.length - 1, 'data-k': `down-${p.id}-${s.key}`, 'aria-label': `Move ${titleOf(s)} down`, onclick: () => move(p, s.key, 1) }, icon('down')),
            h('button', { class: 'st-round', 'data-k': `off-${p.id}-${s.key}`, 'aria-label': `Take ${titleOf(s)} out of ${p.name}`, onclick: () => { move(p, s.key, 0); requestAnimationFrame(() => root?.querySelector(`[data-k="pl-add-${p.id}"]`)?.focus()); } }, icon('close'))))),
          h('div', { class: 'st-line' }, rest.length ? add : h('span'), h('button', { class: 'st-btn is-small', 'data-k': 'pl-del-' + p.id, onclick: async () => {
            if (!await confirm(`Delete “${p.name}”?`, 'The songs in it stay public.', 'Delete')) return;
            os.plan.playlists = os.plan.playlists.filter(x => x !== p); if (os.plan.featured === p.id) os.plan.featured = null; for (const slug in os.plan.projects) if (os.plan.projects[slug] === p.id) delete os.plan.projects[slug]; keepPlan(); drawOs(); root.querySelector('[data-k=pl-new]').focus();
          } }, 'Delete playlist'))));
    };
    const featured = h('select', { id: 'st-featured', 'data-k': 'featured', onchange: e => { os.plan.featured = e.target.value || null; change(); } }, h('option', { value: '' }, 'None'), playlists.map(p => h('option', { value: p.id, selected: p.id === os.plan.featured }, p.name)));
    return h('section', { 'aria-labelledby': 'st-pub-lists' }, heading('st-pub-lists', 'Playlists', null, h('button', { class: 'st-btn', 'data-k': 'pl-new', onclick: () => {
      const id = AG.publish.safeId('playlist', new Set([...playlists.map(p => p.id), ...os.base.tracks.map(t => t.id)]), 'playlist'); playlists.push({ id, name: 'New playlist', note: '', cover: 'night', tracks: [] }); os.open.add(id); keepPlan(); drawOs(); const name = root.querySelector(`[data-k="pl-name-${id}"]`); name.focus(); name.select();
    } }, 'Add a playlist')), h('ul', { class: 'st-rows st-lists' }, playlists.map(row)), h('div', { class: 'st-choose' }, h('label', { for: 'st-featured', class: 'st-label' }, 'Featured playlist'), featured));
  }

  function drawProjects() {
    const songs = songsNow().filter(s => !s.gone), { projects, playlists } = os.plan, slugs = [...new Set([...SLUGS, ...Object.keys(projects)])];
    const row = slug => h('li', {}, h('label', { for: 'st-pr-' + slug }, slug), h('select', { id: 'st-pr-' + slug, 'data-k': 'pr-' + slug, onchange: e => { if (e.target.value) projects[slug] = e.target.value; else if (SLUGS.includes(slug)) delete projects[slug]; else projects[slug] = ''; keepPlan(); } },
      h('option', { value: '' }, 'No soundtrack'), h('optgroup', { label: 'Playlists' }, playlists.map(p => h('option', { value: p.id, selected: projects[slug] === p.id }, p.name))), h('optgroup', { label: 'Songs' }, songs.map(s => h('option', { value: s.key, selected: projects[slug] === s.key }, titleOf(s))))));
    const input = h('input', { id: 'st-slug', type: 'text', autocomplete: 'off', spellcheck: 'false', maxlength: 60, placeholder: 'low-tide', 'data-k': 'slug' });
    return h('section', { 'aria-labelledby': 'st-pub-projects' }, heading('st-pub-projects', 'Project soundtracks', 'A project with a soundtrack offers it to visitors. It never starts by itself.'),
      h('ul', { class: 'st-rows st-projects' }, slugs.map(row)),
      h('form', { class: 'st-add-path is-plain', onsubmit: e => {
        e.preventDefault(); const slug = input.value.trim().toLowerCase(); if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(slug)) { say('Use small letters, numbers and dashes, like low-tide.', { error: true }); return input.focus(); }
        if (!(slug in projects)) projects[slug] = ''; keepPlan(); drawOs(); root.querySelector('#st-pr-' + slug).focus();
      } }, h('label', { for: 'st-slug' }, 'Another project, by its short name'), h('div', {}, input, h('button', { class: 'st-btn', type: 'submit' }, 'Add project'))));
  }

  // ---------- Review and publish ----------

  async function openReview() {
    const unnamed = os.plan.playlists.find(p => !p.name.trim()); if (unnamed) { os.open.add(unnamed.id); drawOs(); root.querySelector(`[data-k="pl-name-${unnamed.id}"]`).focus(); return say('Give this playlist a name.', { error: true }); }
    page = 'review'; hush(); const status = h('p', { class: 'st-hint', role: 'status' }, 'Preparing…'), body = h('div', {}, status);
    const view = h('div', { class: 'st-review' }, h('div', { class: 'st-heading' }, h('h1', { tabindex: '-1' }, 'Review'), h('button', { class: 'st-btn', 'data-k': 'back', onclick: () => openOs(null) }, 'Joelito OS')), body);
    root.querySelector('.st-view').replaceChildren(view); view.querySelector('h1').focus({ preventScroll: true }); toTop();
    let made; try {
      made = await AG.publish.build({ base: os.base, tracks: lib().tracks, plan: os.plan, taken: os.files.map(f => f.name), peaks: AG.publish.peaks, cover: AG.publish.cover, step: title => { status.textContent = `Preparing ${title}…`; },
        get: async (t, k) => { const url = await lib().url(t, k); if (!url) return null; const res = await fetch(url); return res.ok ? res.blob() : null; } });
    } catch (e) { status.textContent = failed(e); status.classList.add('is-error'); return; }
    if (root && view.isConnected) drawReview(view, body, made);
  }
  const KIND = { audio: 'Song', art: 'Cover', video: 'Video', canvas: 'Canvas loop' };
  function drawReview(view, body, made) {
    const { report, files, manifest, gone, drop, blocked } = made, server = lib().mode === 'server', fresh = report.filter(r => r.state !== 'same' || r.blocks.length || r.warnings.length), same = report.filter(r => !fresh.includes(r)), total = files.reduce((n, f) => n + f.size, 0);
    const lists = manifest.playlists.filter(p => p.tracks.length), playlistsChanged = !AG.publish.same([manifest.playlists, manifest.featured, manifest.projects], [os.base.playlists, os.base.featured, os.base.projects]);
    const names = id => manifest.playlists.find(p => p.id === id)?.name || manifest.tracks.find(t => t.id === id)?.title;
    const status = h('p', { class: 'st-hint is-status', role: 'status' }), progress = h('progress', { max: 1, hidden: true, 'aria-label': 'Publishing' });
    const go = h('button', { class: 'st-btn is-main', 'data-k': 'publish', disabled: blocked || !made.changed, onclick: async () => {
      go.disabled = true; view.inert = true; progress.hidden = false; status.classList.remove('is-error'); status.textContent = server ? 'Writing the files…' : 'Packing the files…';
      try {
        let done; if (server) done = await lib().portfolio.write({ base: os.text, manifest, files }, p => { progress.value = p; });
        else {
          const text = AG.publish.write(manifest), entries = [{ name: AG.publish.MANIFEST, data: new TextEncoder().encode(text) }]; for (const f of files) entries.push({ name: AG.publish.MUSIC + f.name, data: new Uint8Array(await f.blob.arrayBuffer()) });
          const url = URL.createObjectURL(new Blob(AG.publish.zip(entries), { type: 'application/zip' })), link = h('a', { href: url, download: 'joelito-os-music.zip', hidden: true }); root.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
          done = { text, manifest, written: entries.map(e => e.name), removed: drop.map(n => AG.publish.MUSIC + n) };
        }
        // Remember in the private library which entry each song became, so the next publish updates it.
        for (const t of mine()) { const mark = made.marks.get(t.id) || null; if (mark ? !AG.publish.same(mark, t.published) : t.published && !t.show) await lib().save({ id: t.id, published: mark }).catch(() => {}); }
        os.plan = null; setBase({ ...done, folder: done.folder || os.folder, files: done.files || [] }); os.plan = AG.publish.planOf(os.base); os.note = ''; keepPlan();
        if (root && view.isConnected) drawDone(body, done, server);
      } catch (e) { status.textContent = failed(e); status.classList.add('is-error'); progress.hidden = true; go.disabled = false; }
      view.inert = false;
    } }, server ? 'Publish to the portfolio' : 'Download the .zip');
    const label = r => r.blocks.length ? 'Cannot be published' : { new: 'New', changed: 'Changed', same: 'Already public' }[r.state];
    body.replaceChildren(...[
      h('p', { class: 'st-lead' }, blocked ? 'Some songs are not ready. Fix them or take them out, then review again.' : !made.changed ? 'Nothing has changed since the last publish.' : files.length ? `${count(files.length, 'file')}, ${size(total)}, will become public. Anyone can download them from your portfolio.` : 'No new files. The list of songs, playlists or soundtracks changes.'),
      fresh.length > 0 && h('section', { 'aria-labelledby': 'st-r-songs' }, h('h2', { id: 'st-r-songs' }, 'Songs'), h('ul', { class: 'st-rows st-report' }, fresh.map(r => h('li', { class: r.blocks.length ? 'is-blocked' : '' },
        h('div', { class: 'st-line' }, h('div', { class: 'st-name' }, h('strong', {}, r.title), h('small', {}, r.artist)), h('span', { class: 'st-state' + (r.blocks.length ? ' needs' : '') }, label(r)), r.trackId && h('button', { class: 'st-round', 'data-k': 'r-edit-' + r.trackId, 'aria-label': 'Edit ' + r.title, title: 'Edit', onclick: () => { const t = mine().find(x => x.id === r.trackId); if (t) openEditor(t, false, 'os'); } }, icon('edit'))),
        r.files.some(f => f.fresh) && h('ul', { class: 'st-files' }, r.files.filter(f => f.fresh).map(f => h('li', {}, h('span', {}, KIND[f.kind]), h('span', {}, f.name), h('span', {}, size(f.size))))),
        [...r.blocks, ...r.warnings].map((text, i) => h('p', { class: 'st-hint' + (i < r.blocks.length ? ' is-error' : '') }, text)))))),
      gone.length > 0 && h('section', { 'aria-labelledby': 'st-r-gone' }, h('h2', { id: 'st-r-gone' }, 'Taken out'), h('p', { class: 'st-hint' }, `${gone.map(t => t.title).join(', ')}. ${server ? 'Copies of the files are kept in Afterglow’s media folder.' : 'The zip cannot delete files, so remove these from assets/os/music yourself: ' + drop.join(', ') + '.'}`)),
      h('section', { 'aria-labelledby': 'st-r-lists' }, h('h2', { id: 'st-r-lists' }, 'Playlists and soundtracks'), h('dl', { class: 'st-facts is-plain' },
        [...lists.map(p => [p.name, p.tracks.map(names).join(', ')]), ['Featured', names(manifest.featured) || 'None'], ...Object.entries(manifest.projects).map(([slug, id]) => [slug, names(id)])].map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, b)))),
        manifest.playlists.length > lists.length && h('p', { class: 'st-hint' }, `${count(manifest.playlists.length - lists.length, 'empty playlist stays', 'empty playlists stay')} hidden.`), !playlistsChanged && h('p', { class: 'st-hint' }, 'No changes here.')),
      same.length > 0 && h('section', { 'aria-labelledby': 'st-r-same' }, h('h2', { id: 'st-r-same' }, 'Already public, no changes'), h('p', { class: 'st-hint' }, same.map(r => r.title).join(', '))),
      h('div', { class: 'st-save' }, progress, status, h('div', { class: 'st-actions' }, go, h('button', { class: 'st-btn', 'data-k': 'r-cancel', onclick: () => openOs(null) }, 'Cancel')))].filter(Boolean));
  }
  function drawDone(body, done, server) {
    const title = root.querySelector('.st-review h1'); title.textContent = server ? 'Written to the portfolio' : 'Your .zip is ready';
    body.replaceChildren(...[
      h('p', { class: 'st-lead', role: 'status' }, server ? 'It is not online yet. Look at the changes in the portfolio folder, then commit and push them yourself.' : 'It is not online yet. Unpack it in the portfolio folder and replace the files it asks about. Then look at the changes, commit and push them yourself.'),
      h('section', {}, h('h2', {}, 'Files'), h('ul', { class: 'st-paths-list' }, done.written.map(n => h('li', {}, n)))),
      done.removed.length > 0 && h('section', {}, h('h2', {}, server ? 'Deleted' : 'Delete these yourself'), h('ul', { class: 'st-paths-list' }, done.removed.map(n => h('li', {}, n)))),
      done.backup && h('p', { class: 'st-hint' }, `The version from before is kept in ${done.backup}`)].filter(Boolean));
    title.focus({ preventScroll: true }); toTop();
  }

  // ---------- Drop anywhere ----------

  function watchDrops(signal) {
    let depth = 0; const files = e => [...e.dataTransfer?.types || []].includes('Files'), cover = on => root.classList.toggle('is-dropping', on);
    const blocked = () => root.querySelector('dialog[open]');
    addEventListener('dragenter', e => { if (!files(e)) return; e.preventDefault(); depth++; if (!blocked()) { root.querySelector('.st-veil').textContent = page === 'edit' ? 'Drop to add to this track' : 'Drop to add to your library'; cover(true); } }, { signal });
    addEventListener('dragover', e => { if (files(e)) { e.preventDefault(); e.dataTransfer.dropEffect = blocked() ? 'none' : 'copy'; } }, { signal });
    addEventListener('dragleave', e => { if (files(e) && --depth <= 0) { depth = 0; cover(false); } }, { signal });
    addEventListener('drop', async e => {
      if (!files(e)) return; e.preventDefault(); depth = 0; cover(false); if (blocked()) return;
      const list = await dropped(e.dataTransfer); if (!root) return;
      if (page !== 'edit') return addFiles(list);
      if (draft.busy) return;
      for (const f of list) { const k = kindOf(f); if (k === 'lyrics') draft.lrcFile(f); else if (k) draft.put(k, f); else say(`${f.name} is not a song, video, image or .lrc file.`, { error: true }); }
    }, { signal });
  }

  // ---------- Mount ----------

  const listen = location.protocol === 'file:' ? 'index.html' : './';
  async function mount(element) {
    if (root) unmount();
    root = h('div', { class: 'studio' },
      h('header', { class: 'st-top' }, h('a', { class: 'st-brand', href: listen }, h('img', { src: 'assets/mark.svg', alt: '' }), 'Afterglow'), h('span', { class: 'st-badge' }, 'Manage'), h('a', { class: 'st-btn', href: listen }, 'Back to Afterglow')),
      h('div', { class: 'st-view' }), h('div', { class: 'st-toast', role: 'status' }), h('div', { class: 'st-veil', 'aria-hidden': 'true' }));
    const here = root; element.replaceChildren(root); life = new AbortController();
    if (!lib()) { root.querySelector('.st-view').append(h('p', { class: 'st-hint' }, 'The library could not be loaded.')); return; }
    let problem = null; await lib().ready.catch(e => { problem = e; }); if (root !== here) return;
    watchDrops(life.signal); lib().on('change', refresh);
    const track = asked && mine().find(t => t.id === asked); asked = null;
    if (draft) openEditor(null, true); else if (track) openEditor(track); else if (place === 'os') openOs(); else openHome();
    if (problem) say(failed(problem), { error: true });
  }
  // Opens one track in the editor, now or as soon as this page is shown. Never replaces unsaved changes.
  function edit(id) {
    if (!root || !page) { asked = id; return; }
    const track = mine().find(t => t.id === id); if (track && !dirty(draft) && !draft?.busy) { endDraft(); openEditor(track); }
  }
  // Shows files another page could not place, so they can be given to a track here.
  function review(unmatched) {
    for (const x of unmatched || []) { const file = x?.file || x; if (file instanceof File) batch.items.push({ file, name: file.name, state: 'unmatched', progress: 1, reason: x.reason || '' }); }
    paint();
  }
  function unmount() {
    if (!root) return;
    if (!dirty(draft)) { if (!draft?.busy) endDraft(); } else releaseUrls();
    dropPreview(); life.abort(); lib()?.off('change', refresh); watcher?.disconnect(); watcher = null; cancelAnimationFrame(frame); frame = 0; clearTimeout(toastTimer);
    rows.clear(); for (const i of batch.items) { delete i.el; delete i.sig; }
    root.remove(); root = null; page = null;
  }
  AG.studio = { mount, unmount, edit, review };
})();
