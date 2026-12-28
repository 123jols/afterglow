// Music beyond this library: the search page and the page of one song. Facts come from AG.discover, everything is shown as text.
// AG.find.show(element, 'find' | 'song', path, kit) draws, AG.find.leave() stops requests and any video. `kit` holds helpers of app.js.
(() => {
  'use strict';
  // The public page has no server of its own, so it asks the one of the portfolio.
  if (location.hostname === '123jols.github.io') AG.discover.use({ base: 'https://portfolio-iota-sand-jgrv3gwq99.vercel.app/api/discover' });
  const D = AG.discover, seen = new Map(), key = t => D && `${t.artist}\n${t.title}`; let stop = null, box = null, film = null, off = null;
  const recall = path => { const [artist = '', title = ''] = path.map(p => { try { return decodeURIComponent(p).slice(0, 200); } catch { return ''; } }), k = `${artist}\n${title}`; if (seen.has(k)) return seen.get(k);
    try { const kept = JSON.parse(sessionStorage.getItem('ag:song') || 'null'); if (kept && key(kept) === k) return kept; } catch { /* no storage */ } return { artist, title }; };
  const remember = t => { seen.set(key(t), t); if (seen.size > 200) seen.delete(seen.keys().next().value); try { sessionStorage.setItem('ag:song', JSON.stringify(t)); } catch { /* no storage */ } };
  const pathOf = t => `song/${encodeURIComponent(t.artist)}/${encodeURIComponent(t.title)}`;
  // Pictures and links come from an answer, so only plain https addresses are used.
  const web = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : null; } catch { return null; } };
  const year = d => /^\d{4}/.exec(d || '')?.[0] || '';
  const say = { live: 'Live', cover: 'Cover', remix: 'Remix', acoustic: 'Acoustic', instrumental: 'Instrumental', remaster: 'Remaster', sped_up: 'Sped up', slowed: 'Slowed', acapella: 'A cappella', extended: 'Extended', edit: 'Edit', demo: 'Demo',
    official_video: 'Music video', artist_upload: 'From the artist', visualizer: 'Visualizer', official_lyric_video: 'Official lyric video', official_audio: 'Official audio', lyric_video: 'Lyric video', unofficial: 'Not official' };
  const words = v => say[v] || String(v || '').replaceAll('_', ' ');

  function leave() { stop?.abort(); stop = null; box?.cancel(); box = null; film?.(); film = null; off?.(); off = null; }
  function show(el, view, path, kit) { leave(); el.replaceChildren(); (view === 'song' ? song : search)(el, path, kit); }

  const cover = (h, t, cls = '') => { const letter = h('span.tile' + cls, { 'aria-hidden': 'true' }, (t.title || '?')[0]), src = web(t.artwork); if (!src) return letter; const img = h('img' + cls, { alt: '', referrerPolicy: 'no-referrer', onload: () => letter.replaceWith(img) }); img.src = cls ? src : src.replace(/\/front-500$/, '/front-250'); return letter; }; // covers can take seconds, the letter waits for them
  const link = (h, text, href, cls = '') => web(href) ? h('a' + cls, { href: web(href), target: '_blank', rel: 'noopener noreferrer' }, text) : null;
  const block = (h, title, ...content) => h('section.block', { 'aria-label': title }, h('div.shelfTitle', {}, h('h2', {}, title)), content.flat());
  const own = (kit, t) => kit.tracks().find(x => kit.same(x.artist, t.artist) && AG.match.sameTitle(x.title, t.title));
  function row({ h, go, clock }, t) {
    return h('div.songLine', {}, h('button.lineMain', { type: 'button', 'aria-label': `${t.title} by ${t.artist}`, onclick: () => { remember(t); go(pathOf(t)); } }, cover(h, t), h('span', {}, h('strong', {}, t.title), h('small', {}, [[t.artist, ...(t.featuredArtists || [])].filter(Boolean).join(', '), t.album, year(t.releaseDate)].filter(Boolean).join(' · ')))),
      t.versions?.length ? h('span.kind', {}, t.versions.map(words).join(', ')) : null, h('span.length', {}, t.durationMs ? clock(t.durationMs / 1000) : ''));
  }

  // ---------- Search ----------
  function search(el, path, kit) {
    const { h, songRow } = kit; let q = ''; try { q = decodeURIComponent(path[0] || '').slice(0, 120); } catch { /* a broken link */ }
    const field = h('input', { type: 'search', value: q, placeholder: 'Songs, artists, albums', 'aria-label': 'Search all music', autocomplete: 'off', maxLength: 120 }), mine = h('div'), found = h('div'), note = h('p.note', { role: 'status' });
    el.append(h('form.findArtist.wide', { onsubmit: e => { e.preventDefault(); box.now(field.value); } }, kit.iconOf('search'), field), mine, note, found);
    const me = box = D.createSearch({ tracks: kit.tracks, limit: 12, onState: draw });
    function draw(s) {
      if (box !== me && box) return;
      mine.replaceChildren(...(s.local.length ? [block(h, 'In your library', s.local.map(t => songRow(t.artist, t, t, s.local)))] : []));
      note.textContent = s.status === 'loading' ? 'Searching…' : s.status === 'empty' ? `Nothing found for “${s.query}”. Check the spelling, or add the artist.` : s.status === 'error' ? s.error.message : s.status === 'idle' && !s.query ? 'Find a song, then see its album, videos and lyrics.' : '';
      found.replaceChildren(...(s.results.length ? [block(h, 'Songs', s.results.map(t => row(kit, t)), s.hasMore ? h('button.mini.showAll', { type: 'button', onclick: () => me.more() }, 'Show more') : null)] : []), ...(s.status === 'error' ? [h('button.mini', { type: 'button', onclick: () => me.now(field.value) }, 'Try again')] : []));
      el.setAttribute('aria-busy', String(s.status === 'loading'));
    }
    field.oninput = () => { history.replaceState(null, '', '#/find/' + encodeURIComponent(field.value.trim())); me.type(field.value); };
    if (q) me.now(q); else draw(me.state); field.focus({ preventScroll: true });
  }

  // ---------- One song ----------
  async function song(el, path, kit) {
    const { h, go, clock, songRow } = kit, base = recall(path), mine = stop = new AbortController(), gone = () => mine.signal.aborted;
    if (!base.title || !base.artist) return go('find/');
    const head = h('header.songHead'), main = h('div'); el.append(h('button.mini.back', { type: 'button', onclick: () => history.length > 1 ? history.back() : go('find/') }, 'Back'), head, main);
    function top(t, more) {
      const file = own(kit, t);
      head.replaceChildren(cover(h, t, '.big'), h('div', {}, h('h1', { tabIndex: -1 }, t.title), h('p', {}, h('button.quiet', { type: 'button', onclick: () => go('artist/' + encodeURIComponent(t.artist)) }, t.artist), t.featuredArtists?.length ? ` with ${t.featuredArtists.join(', ')}` : ''),
        h('p.tally', {}, [t.album, t.releaseDate, t.durationMs ? clock(t.durationMs / 1000) : ''].filter(Boolean).join(' · ')),
        file ? h('div.row', {}, h('button.mini.primary', { type: 'button', onclick: () => AG.player.play(file, [file]) }, 'Play your file')) : null,
        h('div.services', {}, (more?.listenOn || []).filter(x => !(t.appleMusicUrl && x.name === 'Apple Music')).map(x => link(h, x.type === 'direct' ? x.name : `Search ${x.name}`, x.url)), link(h, 'Apple Music', t.appleMusicUrl))));
    }
    // Lyrics and videos answer in a second or two, the music database can need much longer. So each part shows up by itself.
    const now = { time: null }, spot = (title, text) => block(h, title, h('p.note', { role: 'status' }, text)), slots = { videos: spot('Music videos', 'Looking for videos…'), lyrics: spot('Lyrics', 'Looking for lyrics…') }, rest = h('div', {}, h('p.note.block', { role: 'status' }, 'Finding the album and artist…'));
    const put = (name, el) => { if (!gone()) slots[name].replaceWith(el); };
    top(base); document.title = `${base.title} · ${base.artist}`; main.append(slots.videos, slots.lyrics, rest);
    D.getMusicVideos(base, { signal: mine.signal }).then(r => put('videos', videos(kit, { track: base, videos: r.videos }, now, r.provider?.status === 'ok' ? null : r.provider?.status === 'not_configured' ? 'Videos are not set up yet.' : r.provider?.message)), e => put('videos', videos(kit, { track: base }, now, e.message)));
    D.getSynchronizedLyrics(base, { signal: mine.signal }).then(l => l, e => ({ status: 'error', message: e.message })).then(l => put('lyrics', lyrics(kit, base, l, now, mine.signal)));
    let s; try { s = await D.getSongDetails(base, { include: ['album', 'artist', 'related'], signal: mine.signal }); } catch (error) { if (gone() || error.code === 'cancelled') return; rest.replaceChildren(h('p.note.block', { role: 'status' }, error.message), h('button.mini', { type: 'button', onclick: () => show(el, 'song', path, kit) }, 'Try again')); return; }
    if (gone()) return;
    // What was chosen stays; the longer answer only fills in what is missing.
    const t = { ...s.track }; for (const k of ['title', 'artist', 'album', 'releaseDate', 'durationMs', 'featuredArtists', 'appleMusicUrl']) if (base[k]?.length || base[k] > 0) t[k] = base[k]; t.artwork ||= s.album?.artwork || base.artwork; top(t, s);
    const page = [], failed = s.errors?.find(e => e.part === 'album' || e.part === 'artist' || e.part === 'track');
    if (s.album?.tracks?.length) page.push(block(h, s.album.title, h('p.note', {}, [s.album.artist, s.album.releaseDate, s.album.label, `${s.album.tracks.length} songs`].filter(Boolean).join(' · ')), s.album.tracks.map(x => { const file = own(kit, { title: x.title, artist: x.artist || s.album.artist }); return file ? songRow(file.artist, file, file, [file]) : row(kit, { ...x, artist: x.artist || s.album.artist, album: s.album.title, albumId: s.album.id, releaseDate: s.album.releaseDate, artwork: s.album.artwork, recordingId: x.recordingId || x.id }); })));
    const a = s.artist; if (a?.name && (a.biography || a.photo)) page.push(block(h, 'About ' + a.name, h('div.bio', {}, a.photo && web(a.photo.url) ? h('figure', {}, h('img', { src: web(a.photo.url), alt: a.name, loading: 'lazy', referrerPolicy: 'no-referrer' }), h('figcaption.note', {}, 'Photo: ', link(h, a.photo.credit, a.photo.source) || a.photo.credit, ', ', link(h, a.photo.license, a.photo.licenseUrl) || a.photo.license)) : null,
      a.biography ? h('div', {}, h('p', {}, a.biography.text), h('p.note', {}, 'From ', link(h, a.biography.source, a.biography.url) || a.biography.source, `, ${a.biography.license}`)) : null)));
    for (const [title, list] of [['Other versions', s.otherVersions], ['You might also like', s.relatedTracks]]) if (list?.length) page.push(block(h, title, list.slice(0, 8).map(x => row(kit, { ...x, artist: x.artist || t.artist }))));
    if (failed && !s.album?.title) page.push(h('p.note.block', { role: 'status' }, failed.message), h('button.mini', { type: 'button', onclick: () => show(el, 'song', path, kit) }, 'Try again'));
    page.push(h('p.note.block', {}, 'Facts from ', link(h, 'MusicBrainz', 'https://musicbrainz.org'), ' and ', link(h, 'ListenBrainz', 'https://listenbrainz.org'), '.')); rest.replaceChildren(...page);
  }

  // ---------- Videos: always the official YouTube player, visible, with its own controls ----------
  let api = null; const youtube = () => api ||= new Promise((ok, no) => { if (window.YT?.Player) return ok(window.YT); window.onYouTubeIframeAPIReady = () => ok(window.YT); const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { api = null; no(new Error('YouTube cannot be reached right now.')); }; document.head.append(s); });
  function videos(kit, s, now, problem) {
    const { h, clock } = kit, screen = h('div.yt', { hidden: true }), list = s.videos || [];
    if (!list.length) return block(h, 'Music videos', h('p.note', {}, problem || 'No music video was found.'), h('div.services', {}, link(h, 'Search YouTube', 'https://www.youtube.com/results?search_query=' + encodeURIComponent(`${s.track.artist} ${s.track.title} official video`))));
    function play(v) {
      film?.(); const src = D.embedUrl(v, { autoplay: true }); if (!src) return; AG.player.pause();
      const frame = h('iframe', { src, title: v.title, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowFullscreen: true, referrerPolicy: 'strict-origin-when-cross-origin' }); screen.replaceChildren(frame); screen.hidden = false; screen.scrollIntoView({ block: 'nearest' });
      let timer, ended = false; const quiet = () => { if (AG.player.playing) film?.(); }; AG.player.on('state', quiet);
      film = () => { ended = true; clearInterval(timer); AG.player.off?.('state', quiet); now.time = null; now.follow = false; screen.hidden = true; screen.replaceChildren(); film = null; };
      // Times fit only when YouTube shows the same recording, so other videos never move the lyrics.
      if (v.lyricsSyncSafe) youtube().then(YT => { if (ended) return; const p = new YT.Player(frame, { events: { onReady: () => { if (ended) return; now.follow = true; timer = setInterval(() => { now.time = p.getCurrentTime?.() ?? null; }, 200); } } }); }).catch(() => {});
    }
    return block(h, 'Music videos', screen, h('div.clips', {}, list.slice(0, 8).map(v => { const src = web(v.thumbnail), ready = D.embedUrl(v) && v.availableInRegion !== false, shot = h('span.shot', {}, src ? h('img', { src, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }) : null), text = [h('strong', {}, v.title), h('small', {}, [words(v.version), v.channel, v.durationSeconds ? clock(v.durationSeconds) : ''].filter(Boolean).join(' · '))];
      return ready ? h('button.clip', { type: 'button', 'aria-label': `Play ${v.title}`, onclick: () => play(v) }, shot, text) : h('a.clip', { href: web(v.watchUrl), target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Open ${v.title} on YouTube` }, shot, text, h('small', {}, 'Opens on YouTube')); })),
      h('p.note', {}, 'Videos play from YouTube. ', link(h, 'YouTube Terms', 'https://www.youtube.com/t/terms'), ' · ', link(h, 'Google Privacy Policy', 'https://policies.google.com/privacy')));
  }

  // ---------- Lyrics ----------
  function lyrics(kit, t, l, now, signal) {
    const { h, clock } = kit, el = block(h, 'Lyrics'), title = el.firstChild; draw(l); return el;
    function draw(l) {
      off?.(); off = null; const note = text => h('p.note', { role: 'status' }, text), credit = l?.available ? h('p.note', {}, 'Lyrics from ', link(h, 'LRCLIB', 'https://lrclib.net')) : null; let body;
      if (!l || l.status === 'unavailable' || l.status === 'not_found') body = [note('No lyrics were found for this recording.')];
      else if (l.instrumental || l.status === 'instrumental') body = [note('This song is instrumental.')];
      else if (l.status === 'display_not_authorized') body = [note(l.syncType === 'word' ? 'Lyrics were found, timed word by word. Showing them is switched off.' : l.syncType === 'line' ? 'Lyrics were found, timed line by line. Showing them is switched off.' : 'Lyrics were found. Showing them is switched off.')];
      else if (l.status === 'needs_selection') body = [note('There is more than one recording. Which one is it?'), h('div.row.pick', {}, (l.candidates || []).slice(0, 6).map(c => h('button.mini', { type: 'button', onclick: async () => { title.nextSibling.textContent = 'Loading…'; try { const r = await D.getSynchronizedLyrics({ ...t, lrclibId: c.lrclibId }, { signal }); if (!signal.aborted) draw(r); } catch (e) { if (e.code !== 'cancelled') draw({ status: 'error', message: e.message }); } } }, [c.album || c.title, c.durationSeconds ? clock(c.durationSeconds) : ''].filter(Boolean).join(' · '))))];
      else if (l.status !== 'available') body = [note(l.message || 'Lyrics cannot be reached right now. Try again later.')];
      else if (!l.lines?.length) body = [h('p.words', {}, l.plainLyrics || ''), credit];
      else { const lines = D.toLines(l), rows = lines.map(x => h('p', {}, x.text || '♪')), box = h('div.timed', { tabIndex: 0, role: 'group', 'aria-label': 'Lyrics' }, rows); body = [box, credit]; let at = -1;
        const tick = () => { const file = AG.player.current, mine = file && kit.same(file.artist, t.artist) && AG.match.sameTitle(file.title, t.title), time = now.follow ? now.time : mine ? AG.player.songTime : null, i = time === null ? -1 : AG.lyrics.find(lines, time).line; if (i === at) return; rows[at]?.classList.remove('now'); at = i; box.classList.toggle('live', i >= 0); if (i < 0) return; rows[i].classList.add('now'); box.scrollTo({ top: rows[i].offsetTop - box.clientHeight * .4, behavior: kit.calm() ? 'auto' : 'smooth' }); };
        const timer = setInterval(tick, 200); off = () => clearInterval(timer); tick(); }
      el.replaceChildren(title, ...body.filter(Boolean));
    }
  }

  AG.find = { show, leave };
})();
