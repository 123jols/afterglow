// Start, addresses and keys. The page never reloads, so the music keeps playing everywhere.
(() => {
  'use strict';
  const AG = window.AG, { ui, me, player, library, pages, now } = AG, { $, h, toast, close, count } = ui, view = $('view');
  let current = null, path = null, trail = 0; const places = new Map();

  function go(to) { const next = '#/' + to; if (location.hash === next || (!to && !location.hash)) route(); else location.hash = next; }
  const replace = to => { history.replaceState(history.state, '', '#/' + to); path = to; };
  const back = () => { if (trail > 0) history.back(); else { history.replaceState(history.state, '', '#/' + (path || '')); route(); } };
  function route() {
    const raw = location.hash.replace(/^#\/?/, ''), old = { player: 'playing', find: 'search', admin: '' }, parts = raw.split('/'); if (Object.hasOwn(old, parts[0])) { history.replaceState(history.state, '', '#/' + [old[parts[0]], ...parts.slice(1)].filter(Boolean).join('/')); return route(); }
    const track = me.byId(raw); if (track) { player.play(track, [track, ...me.similar(track, 20)]); history.replaceState(history.state, '', '#/playing'); return route(); }
    ui.close(); if (raw === 'playing') { if (!current) render(''); if (player.current) now.show(true); else { history.replaceState(history.state, '', '#/'); } return; }
    now.show(false); if (raw !== path) render(raw); else document.title = current.title2 === 'Afterglow' ? 'Afterglow' : `${current.title2} · Afterglow`;
  }
  function render(raw) {
    const [name, ...rest] = raw.split('/'), page = pages.has(name) ? name : ''; if (path !== null) places.set(path, view.scrollTop); if (page !== name) history.replaceState(history.state, '', '#/');
    const same = path === raw, top = view.scrollTop; path = raw; const el = pages.show(page, rest); if (same) el.classList.add('still'); current = el; view.replaceChildren(el); view.scrollTop = same ? top : places.get(raw) || 0; places.delete(raw); el.ready?.();
    if (location.hash !== '#/playing') document.title = el.title2 === 'Afterglow' ? 'Afterglow' : `${el.title2} · Afterglow`; chrome(page); document.body.classList.toggle('scrolled', view.scrollTop > 40);
  }
  // Navigation, greeting and the listener's face.
  function chrome(page = path?.split('/')[0] || '') {
    const area = { '': 'home', search: 'search', mood: 'search', genre: 'search', library: 'library', liked: 'liked', profile: 'profile', settings: 'settings' }[page]; for (const a of document.querySelectorAll('[data-nav]')) { const on = a.dataset.nav === area || (a.dataset.nav === 'library' && area === 'liked' && a.closest('#tabs')) || (a.dataset.nav === 'profile' && area === 'settings' && a.closest('#tabs')); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }
    $('hello').textContent = page === '' ? pages.hello() : ''; document.body.dataset.page = page || 'home'; $('me').replaceChildren(pages.face()); $('go-back').hidden = page === '' || ['search', 'library', 'profile'].includes(page);
    $('side-lists').replaceChildren(...me.lists.all.slice(0, 30).map(p => { const a = h('a', { href: '#/' + pages.to.playlist(p) }, pages.playlistCover(p), h('span', {}, p.name)); if (path === 'playlist/' + p.id) a.setAttribute('aria-current', 'page'); return a; }));
  }
  const again = () => { if (path !== null) render(path); };
  view.addEventListener('scroll', () => document.body.classList.toggle('scrolled', view.scrollTop > 40), { passive: true }); addEventListener('hashchange', () => { trail = history.state?.n ?? trail + 1; history.replaceState({ n: trail }, ''); route(); });
  $('go-back').onclick = back; $('new-list').onclick = () => pages.newPlaylist();

  // ---------- Adding the listener's own music ----------
  async function take(files) {
    if (!files.length) return; toast(`Adding ${count(files.length, 'file')}`);
    try {
      const r = await library.importFiles(files), n = key => r[key]?.length || 0, parts = [n('added') && `${count(n('added'), 'song')} added`, n('updated') && `${n('updated')} updated`, n('duplicates') && `${n('duplicates')} already here`, n('skipped') && `${n('skipped')} could not be added`].filter(Boolean);
      if (n('unmatched')) return leftover(r.unmatched); toast(parts.join(', ') || 'Nothing to add in those files.', n('added') ? 'View' : null, () => go('library/songs'));
    } catch (error) { toast(error.message || 'Those files could not be added.'); }
  }
  // Videos, covers and lyrics that do not say which song they belong to.
  function leftover(list) {
    const mine = me.own().filter(t => t.store === 'browser'), KIND = { video: 'video', canvas: 'canvas', art: 'art', profile: 'art', lines: 'lines' };
    ui.sheet('Which song is this for?', list.map(x => { const pick = h('select', { 'aria-label': x.name }, new Option('Choose a song', ''), mine.map(t => new Option(`${t.title} · ${t.artist}`, t.id))); const el = h('div.setting', {}, h('div', {}, h('b', {}, x.name)), pick); pick.onchange = async () => { const t = me.byId(pick.value), kind = KIND[x.kind] || 'video'; if (!t) return; try { if (kind === 'lines') await library.save({ ...t, lines: AG.lyrics.parse(await x.file.text()) }); else await library.save(t, { [kind]: x.file }); el.remove(); toast(`Added to ${t.title}`); } catch (e) { toast(e.message); } }; return el; }), mine.length ? null : h('p.quietly', {}, 'Add the song itself first, then its video, artwork or lyrics.'));
  }
  AG.addMusic = () => ui.sheet('Add your own music', h('p.quietly', {}, 'Choose songs, videos, artwork or .lrc lyrics you own. They stay in this browser and are never uploaded.'), h('div.actions', {}, h('button.btn.solid', { onclick: () => pages.pickFile('audio/*,video/*,image/*,.mp3,.wav,.flac,.m4a,.mp4,.webm,.mov,.ogg,.lrc', files => { close(); take(files); }, true) }, 'Choose files')));
  addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); document.body.classList.add('dropping'); } }); addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dropping'); }); addEventListener('drop', e => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); document.body.classList.remove('dropping'); close(); take([...e.dataTransfer.files]); });

  // ---------- Keys ----------
  addEventListener('keydown', e => {
    if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !e.target.matches('input,textarea,select'))) { e.preventDefault(); close(); AG.typed = true; return path?.startsWith('search') && !now.isOpen ? view.querySelector('.search-field input').focus() : go('search'); }
    if ($('sheet').open || e.ctrlKey || e.altKey || e.metaKey || e.target.matches('input:not([type=range]):not([type=checkbox]),select,textarea')) return; const range = e.target.matches('input[type=range]');
    const act = { ' ': player.toggle, k: player.toggle, ...(!range && { ArrowRight: () => player.seek(player.time + 5), ArrowLeft: () => player.seek(player.time - 5) }), n: player.next, p: player.prev, m: player.mute, l: () => now.lyrics(), q: () => now.queue(), h: () => $('bar-heart').click(), Escape: () => document.body.classList.contains('queued') ? now.queue(false) : now.singing ? now.lyrics(false) : now.isOpen ? back() : null, ...(now.isOpen && { f: now.full, v: () => { const all = ['audio', 'video', 'canvas'].filter(m => player.can(player.current, m)); player.setMode(all[(all.indexOf(player.mode) + 1) % all.length]); } }) }[e.key];
    if (!act || !player.current || (e.key === ' ' && e.target.matches('button,a,input'))) return; e.preventDefault(); act();
  });

  // ---------- Start ----------
  Object.assign(AG, { go, back, replace, render: again, from: '' }); let soon;
  me.on(what => { chrome(); if (what === 'prefs') { current?.look?.(); return; } if (what === 'history' && path) return; if (what === 'likes' && !['liked', 'library/songs'].includes(path)) return; if (what === 'albums') return; clearTimeout(soon); soon = setTimeout(() => { if (what === 'history' && view.scrollTop > 200) return; if (!view.contains(document.activeElement) || !document.activeElement.matches('input')) again(); }, 60); });
  library.ready.catch(() => toast('This browser does not allow storage, so your files will not be kept.')).then(() => {
    me.gather(); const first = me.mixes()[0]?.tracks || me.tracks; player.setVolume(ui.read('volume', 75) / 100); player.restore([...first, ...me.tracks.filter(t => !first.includes(t))]); route(); now.start(); document.body.classList.add('ready');
    library.on('change', () => { me.gather(); player.refresh(me.tracks); chrome(); again(); });
  });
})();
