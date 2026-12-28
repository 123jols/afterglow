// The public music of Joelito OS: reads and writes its manifest (assets/data/music.js), checks it, and prepares files for it.
// The manifest is data. It is read by a small strict parser and never run. Works in the browser and in Node.
(root => {
  const AG = root.AG = root.AG || {};
  const MANIFEST = 'assets/data/music.js', MUSIC = 'assets/os/music/', MB = 1048576;
  const EFFECTS = ['silk', 'midnight', 'golden', 'cherry', 'dream', 'aura', 'cinema'], COVERS = ['night', 'city', 'glow', 'grid', 'noon', 'wine', 'heart', 'loop'];
  const EXT = { audio: ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'opus', 'flac'], video: ['mp4', 'webm', 'mov', 'm4v'], canvas: ['mp4', 'webm', 'mov', 'm4v'], art: ['webp', 'jpg', 'jpeg', 'png'] };
  const KINDS = Object.keys(EXT);
  const TRACK = ['id', 'title', 'artist', 'album', 'year', 'duration', 'audio', 'art', 'video', 'canvas', 'videoOffset', 'instrumental', 'lines', 'tint', 'colors', 'focus', 'effect', 'peaks'];
  // What the private library knows and visitors must not.
  const PRIVATE = ['files', 'file', 'hash', 'hashes', 'path', 'paths', 'folder', 'lyrics', 'rights', 'show', 'published', 'profile', 'store', 'added', 'hidden', 'own', 'parts', 'name'];
  const fail = text => { throw new Error(text); };
  const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);

  // ---------- Reading ----------
  // One statement: window.MUSIC = { … }; with comments. Only objects, lists, quoted text, numbers, true, false and null.
  function parse(source) {
    const s = String(source).replace(/^\uFEFF/, ''); let i = 0;
    const bad = what => fail(`music.js could not be read: ${what}, line ${s.slice(0, i).split('\n').length}.`);
    const space = () => {
      for (;;) {
        while (/\s/.test(s[i] || '')) i++;
        if (s.startsWith('//', i)) { while (i < s.length && !/[\n\r\u2028\u2029]/.test(s[i])) i++; } else if (s.startsWith('/*', i)) { const end = s.indexOf('*/', i + 2); if (end < 0) bad('a comment does not end'); i = end + 2; } else return;
      }
    };
    const take = c => { space(); if (!s.startsWith(c, i)) bad(`expected ${c}`); i += c.length; };
    const at = re => { re.lastIndex = i; const m = re.exec(s); if (m) i = re.lastIndex; return m?.[0]; };
    function text() {
      const quote = s[i++]; let out = '';
      for (;;) {
        const c = s[i++]; if (c === undefined || c === '\n' || c === '\r') { i--; bad('a text does not end'); }
        if (c === quote) return out;
        if (c !== '\\') { out += c; continue; }
        const e = s[i++], hex = e === 'x' ? at(/[0-9a-f]{2}/iy) : e === 'u' ? at(/[0-9a-f]{4}/iy) : null;
        if (hex) out += String.fromCharCode(parseInt(hex, 16));
        else if (e in { n: 1, r: 1, t: 1, b: 1, f: 1, v: 1 }) out += { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v' }[e];
        else if (/[\\'"`/]/.test(e || '')) out += e; else bad('an unknown escape');
      }
    }
    function value(depth) {
      space(); if (depth > 8) bad('it is nested too deep');
      const c = s[i];
      if (c === '{') {
        const out = {}; i++;
        for (;;) {
          space(); if (s[i] === '}') { i++; return out; }
          const key = s[i] === '"' || s[i] === "'" ? text() : at(/[A-Za-z_$][\w$]*/y); if (key === undefined) bad('expected a name');
          if (key === '__proto__' || key === 'constructor' || key === 'prototype') bad(`${key} is not allowed`);
          if (Object.hasOwn(out, key)) bad(`${key} is there twice`);
          take(':'); out[key] = value(depth + 1); space(); if (s[i] === ',') i++; else if (s[i] !== '}') bad('expected , or }');
        }
      }
      if (c === '[') {
        const out = []; i++;
        for (;;) { space(); if (s[i] === ']') { i++; return out; } out.push(value(depth + 1)); space(); if (s[i] === ',') i++; else if (s[i] !== ']') bad('expected , or ]'); }
      }
      if (c === '"' || c === "'") return text();
      const number = at(/-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?(?![\w$])/iy); if (number !== undefined) { const n = +number; return Number.isFinite(n) ? n : bad('a number is too large'); }
      const word = at(/(?:true|false|null)(?![\w$])/y); return word ? { true: true, false: false, null: null }[word] : bad('only plain values are allowed');
    }
    space(); if (!at(/window\s*\.\s*MUSIC\s*=/y)) bad('it does not start with window.MUSIC');
    const found = value(0); space(); if (s[i] === ';') i++; space(); if (i < s.length) bad('there is something after the collection');
    return found;
  }

  // ---------- Checking ----------
  const ID = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/, HEX = /^#[0-9a-f]{6}$/i, FILE = /^[a-z0-9][a-z0-9-]{0,79}\.[a-z0-9]{2,5}$/;
  const fileOf = address => typeof address === 'string' && address.startsWith(MUSIC) ? address.slice(MUSIC.length) : null;
  function check(m) {
    if (!plain(m) || m.version !== 1) fail('This is not a music collection Afterglow knows.');
    if (!Array.isArray(m.tracks) || !Array.isArray(m.playlists)) fail('The songs or playlists are missing.');
    const ids = new Set(), files = new Set(), str = (v, what, max = 300) => typeof v === 'string' && v.length <= max || fail(`${what} is not right.`);
    for (const t of m.tracks) {
      if (!plain(t) || !ID.test(t.id) || ids.has(t.id)) fail(`A song has no usable id${t?.id ? `: ${t.id}` : ''}.`); ids.add(t.id);
      const of = what => `The ${what} of ${t.id}`, optional = (v, ok, what) => v == null || ok(v) || fail(`${of(what)} is not right.`);
      const secret = PRIVATE.find(k => k in t); if (secret) fail(`${t.id} holds “${secret}”, which is private.`);
      str(t.title, of('title')); str(t.artist, of('artist')); if (!t.title.trim()) fail(`${of('title')} is empty.`);
      optional(t.album, v => typeof v === 'string' && v.length <= 300, 'album'); optional(t.year, Number.isInteger, 'year'); optional(t.duration, v => Number.isFinite(v) && v >= 0, 'length'); optional(t.videoOffset, Number.isFinite, 'video timing');
      if (!t.audio) fail(`${t.id} has no song file.`);
      for (const k of KINDS) if (t[k] != null) {
        const name = fileOf(t[k]); if (!name || !FILE.test(name) || !EXT[k].includes(name.split('.')[1])) fail(`${of(k)} points to a file that is not allowed.`);
        if (files.has(name)) fail(`Two songs use the file ${name}.`); files.add(name);
      }
      optional(t.instrumental, v => typeof v === 'boolean', 'instrumental mark'); optional(t.tint, v => HEX.test(v), 'accent colour'); optional(t.colors, v => Array.isArray(v) && v.length === 3 && v.every(c => HEX.test(c)), 'colours');
      optional(t.focus, v => /^\d{1,3}(\.\d+)?%$/.test(v), 'cover position'); optional(t.effect, v => EFFECTS.includes(v), 'desktop effect'); optional(t.peaks, v => /^[0-9a-z]{20,400}$/.test(v), 'loudness'); // 120 when written here
      const word = w => plain(w) && Number.isFinite(w.time) && typeof w.text === 'string';
      optional(t.lines, v => Array.isArray(v) && v.length <= 5000 && v.every(l => word(l) && Object.keys(l).every(k => ['time', 'text', 'end', 'words'].includes(k)) && (l.end === undefined || Number.isFinite(l.end)) && (l.words === undefined || Array.isArray(l.words) && l.words.every(word))), 'lyrics');
    }
    const lists = new Set();
    for (const p of m.playlists) {
      if (!plain(p) || !ID.test(p.id) || lists.has(p.id) || ids.has(p.id)) fail(`A playlist has no usable id${p?.id ? `: ${p.id}` : ''}.`); lists.add(p.id);
      str(p.name, `The name of ${p.id}`); if (p.note != null) str(p.note, `The note of ${p.id}`, 600); if (p.cover != null && !COVERS.includes(p.cover)) fail(`${p.id} has a cover Joelito OS does not know.`);
      if (!Array.isArray(p.tracks) || new Set(p.tracks).size !== p.tracks.length || !p.tracks.every(id => ids.has(id))) fail(`${p.name} lists a song that is not public.`);
    }
    if (m.featured != null && !lists.has(m.featured)) fail('The featured playlist is not there.');
    if (m.projects != null && (!plain(m.projects) || !Object.entries(m.projects).every(([slug, id]) => ID.test(slug) && (lists.has(id) || ids.has(id))))) fail('A project points to a playlist or song that is not there.');
    return m;
  }
  const filesOf = m => [...new Set(m.tracks.flatMap(t => KINDS.map(k => fileOf(t[k])).filter(Boolean)))];

  // ---------- Writing ----------
  const HEAD = `// The public music collection of Joelito OS. Everything listed here is downloadable by any visitor, so only publish music you made or have permission to share.
// Afterglow's Admin writes this file: mark a song with "Show in Joelito OS", then publish. It can also be edited by hand.
// \`peaks\` is the loudness of the song in 120 steps (0 to z). \`lines\` are timed lyrics or null. \`instrumental\` songs show a visualizer instead of lyrics.
`;
  const code = c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0');
  const quote = s => "'" + s.replace(/[\\']/g, '\\$&').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replace(/<(?=[/!])/g, '\\x3C')
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\ufeff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, code) + "'";
  const RESERVED = /^(break|case|catch|class|const|continue|debugger|default|delete|do|else|enum|export|extends|false|finally|for|function|if|import|in|instanceof|new|null|return|super|switch|this|throw|true|try|typeof|var|void|while|with|yield|let|static)$/;
  const name = k => /^[A-Za-z_$][\w$]*$/.test(k) && !RESERVED.test(k) ? k : quote(k);
  function text(v, order = []) {
    if (v === null || v === undefined) return 'null';
    if (typeof v === 'string') return quote(v);
    if (typeof v === 'number') return Number.isFinite(v) ? String(v) : fail('A number is not right.');
    if (typeof v === 'boolean') return String(v);
    if (Array.isArray(v)) return `[${v.map(x => text(x)).join(', ')}]`;
    if (!plain(v)) fail('Only plain values can be published.');
    const keys = [...order.filter(k => v[k] !== undefined), ...Object.keys(v).filter(k => !order.includes(k) && v[k] !== undefined)];
    return keys.length ? `{ ${keys.map(k => `${name(k)}: ${text(v[k])}`).join(', ')} }` : '{}';
  }
  function write(manifest) {
    const { version, tracks, playlists, featured, projects, ...more } = check(manifest), rows = (list, order) => list.length ? `[\n${list.map(x => '    ' + text(x, order)).join(',\n')}\n  ]` : '[]';
    const out = `${HEAD}window.MUSIC = {
  version: ${version},
  tracks: ${rows(tracks, TRACK)},
  // \`cover\` picks a drawn cover: night, city, glow, grid, noon, wine, heart or loop. A playlist without songs stays hidden from visitors.
  playlists: ${rows(playlists, ['id', 'name', 'note', 'cover', 'tracks'])},
  featured: ${text(featured)},
  // project slug: a playlist or track id. Only projects listed here offer "Play project soundtrack".
  projects: ${text(projects || {})}${Object.keys(more).map(k => `,\n  ${name(k)}: ${text(more[k])}`).join('')}
};
`;
    if (!same(check(parse(out)), manifest)) fail('The collection could not be written safely. Nothing was changed.');
    return out;
  }
  // Equal in content, whatever the order of the names. Missing and null projects or fields count as the same.
  function same(a, b) {
    if (a == null || b == null) return (a ?? null) === (b ?? null) || (plain(a ?? b) && !Object.keys(a ?? b).length);
    if (typeof a !== 'object' || typeof b !== 'object') return Object.is(a, b) || a === b;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => same(a[k], b[k])) && (!Array.isArray(a) || a.length === b.length);
  }

  // ---------- Putting a new collection together ----------
  function safeId(title, taken = new Set(), fallback = 'song') {
    const base = String(title).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '') || fallback;
    const start = /^(con|prn|aux|nul|com\d|lpt\d)$/.test(base) ? base + '-' + fallback : base;
    for (let n = 1; ; n++) { const id = n > 1 ? `${start}-${n}` : start; if (!taken.has(id)) return id; }
  }
  const known = s => String(s || '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  // The songs that would be public. `key` stays the same while the owner works: the public id, or lib:<id> for a new one.
  function songs(base, tracks, removed = []) {
    const own = tracks.filter(t => t.store !== 'demo'), linked = new Map();
    for (const t of own) {
      const entry = base.tracks.find(e => e.id === t.published?.id) || (t.show && base.tracks.find(e => !linked.has(e.id) && known(e.title) === known(t.title) && known(e.artist) === known(t.artist) && !own.some(o => o.published?.id === e.id)));
      if (entry && !linked.has(entry.id)) linked.set(entry.id, t);
    }
    const old = base.tracks.map(entry => { const track = linked.get(entry.id) || null; return { key: entry.id, entry, track, gone: track ? !track.show : removed.includes(entry.id) }; });
    return [...old, ...own.filter(t => t.show && ![...linked.values()].includes(t)).map(track => ({ key: 'lib:' + track.id, entry: null, track, gone: false }))];
  }
  const LARGE = 50 * MB, HUGE = 100 * MB;
  const kb = n => n >= MB ? `${(n / MB).toFixed(n < 10 * MB ? 1 : 0)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
  // What stops a song (blocks) and what the owner should know (warnings).
  function look(track) {
    const blocks = [], warnings = [], f = k => track.files?.[k], ext = k => /\.([a-z0-9]{2,5})$/i.exec(f(k)?.name || '')?.[1].toLowerCase() || '';
    if (!track.audio) blocks.push('It has no song file.');
    if (!track.rights) blocks.push('You have not confirmed that you may share it.');
    for (const k of ['audio', 'video', 'canvas']) if (track[k]) {
      const what = { audio: 'song', video: 'video', canvas: 'canvas loop' }[k], n = f(k)?.size || 0;
      if (!EXT[k].includes(ext(k))) blocks.push(`The ${what} is not a format the portfolio can use.`);
      if (n > HUGE) blocks.push(`The ${what} is ${kb(n)}. GitHub refuses files over 100 MB.`); else if (n > LARGE) warnings.push(`The ${what} is ${kb(n)}. Visitors wait long for files over 50 MB.`);
    }
    if (track.audio && !['mp3', 'm4a'].includes(ext('audio')) && EXT.audio.includes(ext('audio'))) warnings.push(`${ext('audio').toUpperCase()} is large or does not play in every browser. MP3 or M4A is safer.`);
    if (track.video && ext('video') === 'mov') warnings.push('MOV videos do not play in every browser. MP4 is safer.');
    if (!track.art) warnings.push('It has no cover.');
    if (!track.lines?.length && !track.instrumental) warnings.push('It has no timed lyrics and is not marked as instrumental.');
    return { blocks, warnings };
  }
  // get(track, kind) gives a Blob. peaks(blob) and cover(blob) do the heavy work. taken: file names already in the portfolio.
  async function build({ base, tracks, plan, taken = [], get, peaks, cover, step = () => {} }) {
    const all = songs(base, tracks, plan.removed), list = all.filter(s => !s.gone), ids = new Set([...base.tracks.map(t => t.id), ...plan.playlists.map(p => p.id)]), names = new Set([...taken.map(n => n.toLowerCase()), ...filesOf(base)]);
    const to = new Map(), report = [], files = [], next = [], marks = new Map();
    const place = (id, k, ext, old) => { // the same name again when the song already has one of this kind, otherwise a free one
      if (old && old.split('.')[1] === ext) return old;
      const stem = id + (k === 'canvas' ? '-canvas' : ''); for (let n = 1; ; n++) { const file = `${stem}${n > 1 ? '-' + n : ''}.${ext}`; if (!names.has(file)) { names.add(file); return file; } }
    };
    for (const s of list) {
      const { entry, track } = s;
      if (!track) { to.set(s.key, entry.id); next.push(entry); report.push({ key: s.key, title: entry.title, artist: entry.artist, state: 'same', blocks: [], warnings: [], files: KINDS.filter(k => entry[k]).map(k => ({ kind: k, name: fileOf(entry[k]), size: null, fresh: false })) }); continue; }
      const { blocks, warnings } = look(track), id = entry?.id || safeId(track.title, ids), row = { key: s.key, trackId: track.id, title: track.title, artist: track.artist, state: 'same', blocks, warnings, files: [] };
      ids.add(id); to.set(s.key, id); report.push(row); if (blocks.length) continue;
      step(track.title);
      const before = track.published || {}, made = { ...entry }, mark = { id }; let song = null;
      for (const k of KINDS) {
        const hash = track.files?.[k]?.hash || null, old = fileOf(entry?.[k]);
        if (!track[k]) { made[k] = null; continue; }
        mark[k] = hash;
        if (old && hash && before[k] === hash) { row.files.push({ kind: k, name: old, size: track.files[k].size, fresh: false }); continue; }
        let blob = await get(track, k).catch(() => null); if (!blob) { blocks.push(`The ${{ audio: 'song', art: 'cover' }[k] || k} could not be opened.`); continue; }
        let ext = /\.([a-z0-9]{2,5})$/i.exec(track.files?.[k]?.name || '')?.[1].toLowerCase();
        if (k === 'audio') song = blob;
        if (k === 'art') { const small = await cover(blob).catch(() => null); if (!small) { warnings.push('The cover could not be opened, so it is left out.'); made.art = null; delete mark.art; continue; } blob = small; ext = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' }[small.type]; }
        const file = place(id, k, ext, old); made[k] = MUSIC + file;
        files.push({ name: file, kind: k, trackId: track.id, blob, size: blob.size }); row.files.push({ kind: k, name: file, size: blob.size, fresh: true });
      }
      if (blocks.length) continue;
      if (song || !made.peaks) { song ||= await get(track, 'audio').catch(() => null); made.peaks = song ? await peaks(song).catch(() => null) : null; if (!made.peaks) warnings.push('Its waveform could not be drawn.'); }
      const colors = track.colors?.length === 3 ? track.colors.map(c => c.toUpperCase()) : null;
      Object.assign(made, { id, title: track.title, artist: track.artist, album: track.album || null, year: track.year || null, duration: track.duration ? Math.round(track.duration * 100) / 100 : null, instrumental: !!track.instrumental, lines: track.lines?.length ? track.lines.map(tidy) : null,
        tint: (track.tint || colors?.[0] || '#F29B7C').toUpperCase(), colors, focus: entry?.focus || '50%', effect: EFFECTS.includes(track.effect) ? track.effect : null });
      if (made.video && track.videoOffset) made.videoOffset = track.videoOffset; else delete made.videoOffset;
      row.state = !entry ? 'new' : row.files.some(f => f.fresh) || !same(made, entry) ? 'changed' : 'same'; next.push(made); marks.set(track.id, mark);
    }
    const keep = refs => [...new Set(refs.map(r => to.get(r)).filter(id => id && next.some(t => t.id === id)))], places = new Set([...plan.playlists.map(p => p.id), ...next.map(t => t.id)]);
    const manifest = { ...base, tracks: next, playlists: plan.playlists.map(p => ({ ...p, name: p.name.trim(), note: (p.note || '').trim(), tracks: keep(p.tracks) })), featured: plan.playlists.some(p => p.id === plan.featured) ? plan.featured : null,
      projects: Object.fromEntries(Object.entries(plan.projects).map(([slug, ref]) => [slug, to.get(ref) || ref]).filter(([, id]) => places.has(id))) };
    const blocked = report.some(r => r.blocks.length); if (!blocked) check(manifest);
    const left = new Set(filesOf(manifest));
    return { manifest, files, marks, report, blocked, refs: to, gone: all.filter(s => s.gone && s.entry).map(s => s.entry), drop: filesOf(base).filter(f => !left.has(f)), changed: !same(manifest, base) || files.length > 0 };
  }
  const tidy = l => ({ time: l.time, text: l.text, ...(l.end !== undefined && { end: l.end }), ...(l.words?.length && { words: l.words.map(w => ({ time: w.time, text: w.text })) }) });
  const planOf = base => ({ removed: [], playlists: base.playlists.map(p => ({ ...p, tracks: [...p.tracks] })), featured: base.featured ?? null, projects: { ...base.projects } });

  // ---------- Zip, without compression: music and video are packed already ----------
  let table = null;
  function crc(bytes) { table ||= Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n; }); let c = -1; for (let i = 0; i < bytes.length; i++) c = table[(c ^ bytes[i]) & 255] ^ c >>> 8; return ~c >>> 0; }
  // entries: [{ name, data: Uint8Array }]. Gives the pieces of the file in order.
  function zip(entries, now = new Date()) {
    const out = [], list = [], day = (Math.max(0, now.getFullYear() - 1980) << 9 | now.getMonth() + 1 << 5 | now.getDate()) & 0xffff, time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1; let at = 0, size = 0;
    const block = (length, parts) => { const v = new DataView(new ArrayBuffer(length)); let p = 0; for (const [n, x] of parts) { n === 2 ? v.setUint16(p, x, true) : v.setUint32(p, x, true); p += n; } return new Uint8Array(v.buffer); };
    for (const { name, data } of entries) {
      if (!/^[\w-]+(?:[./][\w-]+)*$/.test(name)) fail('A name in the zip is not safe.');
      const label = new TextEncoder().encode(name), facts = [[2, 0x800], [2, 0], [2, time], [2, day], [4, crc(data)], [4, data.length], [4, data.length], [2, label.length], [2, 0]];
      out.push(block(30, [[4, 0x04034b50], [2, 20], ...facts]), label, data);
      list.push(block(46, [[4, 0x02014b50], [2, 20], [2, 20], ...facts, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), label);
      at += 30 + label.length + data.length; size += 46 + label.length;
    }
    if (at + size > 0xfffffffe || entries.length > 0xfffe) fail('This is too much for one zip file.');
    out.push(...list, block(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, entries.length], [2, entries.length], [4, size], [4, at], [2, 0]]));
    return out;
  }

  // ---------- Heavy work, only in the browser ----------
  // 120 steps of loudness, 0 to z, the loudest step of the song is z.
  function steps(samples) {
    const n = 120, size = samples.length / n, r = [];
    for (let k = 0; k < n; k++) { let sum = 0, c = 0; for (let j = Math.floor(k * size); j < (k + 1) * size && j < samples.length; j++) { sum += samples[j] * samples[j]; c++; } r.push(Math.sqrt(sum / (c || 1))); }
    const top = Math.max(...r); return top > 0 ? r.map(v => Math.round(v / top * 35).toString(36)).join('') : '0'.repeat(n);
  }
  async function peaks(blob) { return steps((await new OfflineAudioContext(1, 8000, 8000).decodeAudioData(await blob.arrayBuffer())).getChannelData(0)); }
  async function cover(blob) {
    const img = await createImageBitmap(blob), scale = Math.min(1, 900 / Math.max(img.width, img.height)), canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale)); canvas.height = Math.max(1, Math.round(img.height * scale));
    const pen = canvas.getContext('2d'); pen.imageSmoothingQuality = 'high'; pen.drawImage(img, 0, 0, canvas.width, canvas.height); img.close();
    return new Promise(done => canvas.toBlob(done, 'image/webp', 0.86));
  }

  AG.publish = { MANIFEST, MUSIC, EFFECTS, COVERS, EXT, FILE, parse, check, write, same, filesOf, fileOf, safeId, songs, look, build, planOf, zip, steps, peaks, cover };
  if (typeof module !== 'undefined') module.exports = AG.publish;
})(typeof window !== 'undefined' ? window : globalThis);
