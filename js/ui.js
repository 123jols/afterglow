// Small shared parts of the interface: elements, icons, covers, sheets, messages and the timeline.
(() => {
  'use strict';
  const AG = window.AG, $ = id => document.getElementById(id);
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem('ag:' + key)) ?? fallback; } catch { return fallback; } };
  let warned = false;
  const save = (key, value) => { try { localStorage.setItem('ag:' + key, JSON.stringify(value)); return true; } catch { if (!warned) toast('Your browser is out of space, so this will not be remembered.'); warned = true; return false; } };
  const fold = s => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’‘`´]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
  const plain = s => fold(s).replace(/ /g, ''), same = (a, b) => plain(a) === plain(b);
  const clock = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
  const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const calm = () => document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion:reduce)').matches;
  const phone = matchMedia('(max-width:820px)');

  // ---------- Icons ----------
  const line = {
    ...AG.art.iconPaths,
    home: '<path d="M4 10.4 12 4l8 6.4V19a1.5 1.5 0 0 1-1.5 1.5H15v-6H9v6H5.500A1.5 1.5 0 0 1 4 19Z"/>',
    library: '<path d="M4.5 4v16M9.5 4v16M14 4.600l5.5 15"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.500c.8-4 3.7-6 7.5-6s6.7 2 7.5 6"/>',
    tune: '<path d="M4 7h9m5 0h2M4 17h2m5 0h9"/><circle cx="15.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>',
    chevron: '<path d="m9 5 7 7-7 7"/>', back: '<path d="m15 5-7 7 7 7"/>', check: '<path d="m5 12.5 4.5 4.500L19 7.5"/>',
    pin: '<path d="M9 4h6l-.8 6 3.3 3.500h-11L9.8 10ZM12 13.500V20"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.3 2"/>', moon: '<path d="M20 14.500A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.500Z"/>',
    mark: '<path d="M6.5 4h11v16.500L12 16.500l-5.5 4Z"/>', disc: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.2"/>',
    album: '<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="12" cy="12" r="4"/><path d="M12 12h.01"/>', pen: '<path d="m4 20 1-4L16.5 4.500l3 3L8 19Z"/>',
    trash: '<path d="M5 7h14M9.5 7V4.500h5V7M7 7l.8 13h8.400L17 7"/>', info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8v.01"/>', art: '<rect x="4" y="4" width="16" height="16" rx="3"/>',
    scenes: '<rect x="3.5" y="5" width="11" height="14" rx="2"/><path d="m17 6.500 2.600.8a1.500 1.500 0 0 1 1 1.900l-2.800 8.600"/>', list: '<path d="M4 6h16M4 12h16M4 18h10"/>', later: '<path d="M4 6h11M4 12h11M4 18h7M18 13v7m-3.5-3.500h7"/>', person: '<circle cx="12" cy="9" r="3.5"/><path d="M5 20c.6-3.6 3.4-5.5 7-5.500s6.4 1.9 7 5.5"/>', type: '<path d="M4 19 9 6l5 13M5.7 15h6.600M15.5 19l2.8-7 2.7 7m-4.6-2.200h3.7"/>'
  };
  const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24">${line[name] || ''}</svg>`;

  // h('button.quiet', { onclick }, 'Text'). Names and titles always go in as text, never as markup.
  function h(spec, props = {}, ...children) {
    const [tag, ...classes] = spec.split('.'), el = document.createElement(tag);
    if (classes.length) el.className = classes.join(' ');
    if (tag === 'button') el.type = 'button';
    for (const [key, value] of Object.entries(props || {})) if (value === undefined || value === null) continue; else if (key === 'style') el.style.cssText = value; else if (key === 'data') Object.assign(el.dataset, value); else if (key in el && !key.startsWith('aria')) el[key] = value; else el.setAttribute(key, value);
    el.append(...children.flat(3).filter(child => child !== null && child !== undefined && child !== false));
    return el;
  }
  const glyph = name => { const el = h('span.glyph'); el.innerHTML = icon(name); return el.firstChild; };
  function iconButton(name, label, onclick, cls = '') { const el = h('button.ico' + cls, { 'aria-label': label, title: label, onclick }); el.innerHTML = icon(name); return el; }
  function setIcon(el, name, label) { if (el.dataset.now === name + label) return; el.dataset.now = name + label; el.innerHTML = icon(name); el.title = label; el.setAttribute('aria-label', label); }
  const press = (el, on) => el.setAttribute('aria-pressed', String(!!on));

  for (const el of document.querySelectorAll('[data-icon]')) { el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)); if (el.tagName === 'BUTTON') el.title = el.getAttribute('aria-label') || ''; }
  for (const el of document.querySelectorAll('button')) el.type = 'button';

  let toastTimer;
  function toast(text, action, run) {
    const el = $('toast'); el.replaceChildren(h('span', {}, text), action ? h('button', { onclick: () => { el.classList.remove('on'); run(); } }, action) : '');
    if (sheetEl()?.open) sheetEl().append(el); else if (el.parentNode !== document.body) document.body.append(el); // a modal sheet covers everything else
    el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), action ? 6000 : 3200);
  }

  // ---------- Covers ----------
  const inks = ['#5d2f3b', '#2c3a5a', '#6b4a2e', '#28504d', '#48366b', '#6a3330', '#33495c'];
  const inkOf = text => inks[[...plain(text)].reduce((sum, x) => (sum * 31 + x.codePointAt(0)) >>> 0, 7) % inks.length];
  // A song without a picture gets a sleeve of its own: folds of velvet in the colour of its name, and the name set in a serif.
  function sleeve(title, artist = '') {
    const words = String(title || '?').split(/\s+/), rows = []; for (const w of words) { const last = rows.length - 1; if (last >= 0 && (rows[last] + ' ' + w).length < 12) rows[last] += ' ' + w; else rows.push(w); }
    if (rows.length > 4) rows[3] += ' …'; const safe = t => t.replace(/[&<>"]/g, x => `&#${x.charCodeAt(0)};`), shown = rows.slice(0, 4), size = Math.min(74, 690 / Math.max(7, ...shown.map(r => r.length))), n = [...plain(title)].reduce((sum, x) => (sum * 33 + x.codePointAt(0)) >>> 0, 5), turn = 18 + n % 40, name = String(artist || ''), who = name.length > 34 ? name.slice(0, 33) + '…' : name;
    const folds = [0, 1, 2, 3].map(i => { const x = -60 + i * 150 + (n >> i * 3) % 50; return `<path d="M${x} -90C${x + 90} 90 ${x - 70} 250 ${x + 50} 500" stroke="${i % 2 ? '#000' : '#fff'}" stroke-opacity="${i % 2 ? .42 : .2}" stroke-width="${46 + (n >> i * 2) % 40}" fill="none"/>`; }).join('');
    return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="800" height="800"><defs><filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22"/></filter><linearGradient id="d" x1="0" y1="0" x2="0" y2="1"><stop offset=".25" stop-opacity="0"/><stop offset="1" stop-opacity=".5"/></linearGradient></defs><path fill="${inkOf(title)}" d="M0 0h400v400H0z"/><g filter="url(#b)" transform="rotate(${turn} 200 200)">${folds}</g><path fill="url(#d)" d="M0 0h400v400H0z"/><g fill="#fbf3ea" font-family="Georgia,Times New Roman,serif" font-size="${size}" letter-spacing="${-size / 34}">${shown.map((r, i) => `<text x="28" y="${(who ? 336 : 366) - (shown.length - 1 - i) * size * .98}">${safe(r)}</text>`).join('')}</g>${who ? `<text x="30" y="370" fill="#fbf3ea" fill-opacity=".78" font-family="DM Sans,Segoe UI,Helvetica,Arial,sans-serif" font-size="${Math.min(17, 560 / who.length)}">${safe(who)}</text>` : ''}</svg>`);
  }
  const web = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : null; } catch { return null; } };
  const artUrl = async t => (t.store ? await AG.library.url(t, 'art') : web(t.artwork || t.art)) || sleeve(t.title || t.name, t.title ? t.artist : '');
  async function picture(img, track) {
    const key = (track.id || track.title) + (track.art || track.artwork || ''); if (img.dataset.key === key) return; img.dataset.key = key;
    const url = await artUrl(track); if (img.dataset.key !== key) return;
    img.onerror = () => { img.onerror = null; img.src = sleeve(track.title || track.name, track.title ? track.artist : ''); }; img.src = url;
  }
  const cover = (track, cls = '') => { const img = h('img.art' + cls, { alt: '', loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer', draggable: false }); picture(img, track); return img; };

  // ---------- Sheets ----------
  const sheetEl = () => $('sheet'); let before = null;
  function sheet(title, ...content) {
    const el = sheetEl(), body = h('div.sheet-body', {}, content);
    el.replaceChildren(h('header', {}, title instanceof Node ? h('div', { id: 'sheet-title', className: 'about' }, title) : title ? h('h2', { id: 'sheet-title' }, title) : h('span', { id: 'sheet-title', className: 'sr' }, 'Options'), iconButton('x', 'Close', close)), body);
    if (!el.open) { before = document.activeElement; el.showModal(); } body.scrollTop = 0; return body;
  }
  function close() { const el = sheetEl(); if (el.open) el.close(); }
  addEventListener('DOMContentLoaded', () => {
    const el = sheetEl(); let down = false, from = null;
    el.addEventListener('pointerdown', e => { down = e.target === el; const head = e.target.closest('header'); if (phone.matches && head && !e.target.closest('button')) { from = e.clientY; head.setPointerCapture(e.pointerId); } });
    el.addEventListener('pointermove', e => { if (from !== null) el.style.translate = `0 ${Math.max(0, e.clientY - from)}px`; });
    for (const name of ['pointerup', 'pointercancel']) el.addEventListener(name, e => { if (from === null) return; const far = e.clientY - from; from = null; el.style.translate = ''; if (far > 90 && name === 'pointerup') close(); });
    el.addEventListener('click', e => { if (e.target === el && down) close(); });
    el.addEventListener('close', () => { if ($('toast').parentNode === el) document.body.append($('toast')); el.replaceChildren(); before?.isConnected && before.focus?.({ preventScroll: true }); before = null; AG.now?.wake?.(); });
  });
  const line1 = (name, text, onclick, extra) => { const el = h('button.item', { onclick }, glyph(name), h('span', {}, text), extra || null); return el; };
  // A question with two answers. Resolves to true or false.
  const confirm = (title, text, yes) => new Promise(done => { let answer = false; sheet(title, h('p.quietly', {}, text), h('div.actions', {}, h('button.btn', { onclick: close }, 'Cancel'), h('button.btn.solid', { onclick: () => { answer = true; close(); } }, yes))); sheetEl().addEventListener('close', () => done(answer), { once: true }); });

  // ---------- Timeline ----------
  // One control in five looks. All timelines on the page show the same song.
  const lines = new Set(); let dragging = null;
  function timeline(label = 'Position') {
    const input = h('input', { type: 'range', min: 0, max: 1, step: 0.01, value: 0, 'aria-label': label }), el = h('div.timeline', {}, h('i.rail'), h('i.knob'), input);
    const set = at => el.style.setProperty('--at', at);
    input.oninput = () => { dragging = el; set(input.value / input.max || 0); el.onpreview?.(+input.value); };
    input.onchange = () => { dragging = null; AG.player.seek(+input.value); };
    el.input = input; el.paint = (time, duration) => { if (dragging === el) return; input.max = duration || 1; input.value = time; set(duration ? time / duration : 0); input.setAttribute('aria-valuetext', `${clock(time)} of ${clock(duration)}`); };
    lines.add(el); return el;
  }
  const paintLines = (time, duration) => { for (const el of lines) el.isConnected ? el.paint(time, duration) : el.parentNode || lines.delete(el); };
  // The real shape of a song, measured once, used by the waveform look.
  const peaks = new Map();
  async function wave(track) {
    if (!track || !['demo', 'browser', 'server', 'open'].includes(track.store)) return null;
    const id = track.id + (track.audio || track.video); if (peaks.has(id)) return peaks.get(id);
    const job = (async () => {
      if (track.store === 'audius') return null; /* its terms allow streaming, not keeping */ const kept = read('wave' + track.id, null); if (kept?.length === 110) return kept;
      const url = await AG.library.url(track, track.audio ? 'audio' : 'video'); if (!url || location.protocol === 'file:') return null;
      const data = await (await fetch(url)).arrayBuffer(), sound = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(data), wave = sound.getChannelData(0), size = Math.floor(wave.length / 110), out = [];
      for (let i = 0; i < 110; i++) { let sum = 0; for (let j = i * size; j < (i + 1) * size; j += 8) sum += wave[j] * wave[j]; out.push(Math.sqrt(sum / (size / 8))); }
      const top = Math.max(...out) || 1, list = out.map(v => Math.round(100 * Math.max(.06, (v / top) ** .8)) / 100); try { localStorage.setItem('ag:wave' + track.id, JSON.stringify(list)); } catch { /* measured again next time */ } return list;
    })().catch(() => { peaks.delete(id); return null; });
    peaks.set(id, job); return job;
  }
  const waveMask = list => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 40" preserveAspectRatio="none">${list.map((v, i) => `<rect x="${i * 4}" y="${20 - v * 19}" width="2.4" height="${v * 38}" rx="1.2"/>`).join('')}</svg>`)}")`;

  AG.ui = { $, h, read, save, fold, plain, same, clock, count, calm, phone, icon, glyph, iconButton, setIcon, press, toast, sleeve, inkOf, web, artUrl, picture, cover, sheet, close, item: line1, confirm, timeline, paintLines, dragging: () => dragging, wave, waveMask };
})();
