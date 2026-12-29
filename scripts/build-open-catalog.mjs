// Writes js/open-catalog.js: openly licensed music that Afterglow streams straight from its host.
// node scripts/build-open-catalog.mjs [--check]     --check also asks every address for its first bytes.
// The list below is chosen by hand. Facts (length, licence, files) are read from the Internet Archive and Wikimedia Commons,
// and a track is left out when its file, its length or its licence is not there. Covers are kept in assets/open-<cover>.webp
// (at most 800 px, made from the original named in `from`), because the originals are up to 4 MB each.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), check = process.argv.includes('--check'), IA = 'https://archive.org/';

const albums = [
  { item: 'enrmp345_herr_doktor_-_199x', cover: 'herr-doktor-199x', from: '00_herr_doktor_-_199x.jpg', artist: 'Herr Doktor', album: '199X', genre: 'Synthwave', moods: ['drive', 'night', 'nostalgia', 'energy'], tracks: [2, 3, 6, 7, 8] },
  { item: 'BrokeForFreeLayers', cover: 'broke-for-free-layers', from: 'cover.jpg', artist: 'Broke For Free', album: 'Layers', genre: 'Chillwave', moods: ['golden', 'focus', 'night'], tracks: [1, 2, 3, 4, 6] },
  { item: 'DirectionlessEP', cover: 'broke-for-free-directionless', from: 'cover.jpg', artist: 'Broke For Free', album: 'Directionless', genre: 'Downtempo', moods: ['night', 'focus', 'drive'], tracks: [1, 2, 3, 4], words: { 1: false } }, // no words heard in 1
  { item: 'ca492_ai', cover: 'arcade-island-spring', from: 'ca492_02_front.jpg', artist: 'Arcade Island', album: 'Spring', genre: 'Chillwave', moods: ['golden', 'nostalgia', 'drive'], tracks: [1, 2, 4, 5] },
  { item: 'ca449_sll', cover: '16-lovers-lane', from: 'ca449_02_front.jpg', artist: '16 Lovers Lane', album: 'Don’t Try to Push Me', genre: 'Dream pop', moods: ['heart', 'night', 'nostalgia'], tracks: [1, 2, 3, 4], names: { 1: 'Lay Down', 2: 'Inside Outside', 3: 'David', 4: 'Death by Love' } },
  { item: 'JoshWoodward-Ashes', cover: 'josh-woodward-ashes', from: 'cover-13.jpg', artist: 'Josh Woodward', album: 'Ashes', genre: 'Indie folk', moods: ['heart', 'nostalgia', 'golden'], instrumental: false, tracks: [1, 3, 6, 7, 9] },
  { item: 'JoshWoodward-TheShadeFromOurTrees', cover: 'josh-woodward-shade', from: 'cover.jpg', artist: 'Josh Woodward', album: 'The Shade from Our Trees', genre: 'Indie folk', moods: ['heart', 'nostalgia'], instrumental: false, tracks: [5, 8, 9, 11] },
  { item: 'nine_inch_nails_the_slip', cover: 'nin-the-slip', from: 'cover.jpg', artist: 'Nine Inch Nails', album: 'The Slip', genre: 'Alternative', moods: ['night', 'energy'], instrumental: false, tracks: [4, 5, 7], names: { 4: 'Discipline', 5: 'Echoplex', 7: 'Lights in the Sky' }, own: { 4: ['energy', 'drive', 'night'], 7: ['heart', 'night'] } },
  { item: 'nineinchnails_ghosts_I_IV', cover: 'nin-ghosts', from: 'cover.jpg', artist: 'Nine Inch Nails', album: 'Ghosts I–IV', genre: 'Ambient', moods: ['night', 'focus'], instrumental: true, tracks: [1, 2, 4] },
  { item: 'pandacd-87-listen', cover: 'tryad-listen', from: '[cover] Tryad - Listen.jpg', artist: 'Tryad', album: 'Listen', genre: 'Trip-hop', moods: ['heart', 'night'], tracks: [1, 3, 4, 6, 7], names: { 1: 'Struttin’' }, words: { 1: true, 4: true, 6: true } }, // singing heard by a speech program; 3 and 7 not confirmed
  { item: 'SCL160', cover: 'tigerberry-cold-wave', from: 'Cover_01_Front.png', artist: 'Tigerberry', album: 'Cold Wave', genre: 'Synth-pop', moods: ['drive', 'energy', 'nostalgia'], tracks: [1, 2, 3, 4] },
  { item: 'Vkrsnl038MirandaShvangiradzeTalkToMeEp', cover: 'miranda-shvangiradze-talk-to-me', from: 'Talk-To-Me-front-cover.jpg', artist: 'Miranda Shvangiradze', album: 'Talk to Me', genre: 'Downtempo', moods: ['night', 'heart', 'focus'], tracks: [1, 2, 3, 4], names: { 1: 'Rainy Thoughts', 2: 'Talk to Me', 3: 'Ready for the Trip' } },
  { item: 'mthr013-NEPTVNE', cover: 'akiba-jonze-neptvne', from: 'cover.jpg', artist: 'Akiba Jonze', album: 'NEPTVNE', genre: 'R&B', moods: ['night', 'heart'], files: { 2: '02 - Sweet Escapism.mp3', 3: '03 - Song of the Deep.mp3', 11: '11 - Grooves of the Deep.mp3', 12: '12 - Endless Fantasy.mp3' } },
  { item: 'RevolutionVoidIncreaseTheDosage', cover: 'revolution-void-dosage', from: 'CoverArtA-Front.jpg', artist: 'Revolution Void', album: 'Increase the Dosage', genre: 'Jazz', moods: ['night', 'focus', 'energy'], tracks: [1, 4, 5, 7, 8] },
  { item: 'time-for-tea', cover: 'complex-routine-time-for-tea', from: 'Complex Routine - 2018 - Time for Tea.jpg', artist: 'Complex Routine', album: 'Time for Tea', year: 2018, genre: 'Lo-fi', moods: ['focus', 'golden'], tracks: [7, 9, 11, 12, 14], capital: true },
  { item: 'WakeUp_TheKyotoConnection', cover: 'kyoto-connection-wake-up', from: 'CoverArt-Front.jpg', artist: 'The Kyoto Connection', album: 'Wake Up', genre: 'Electronic', moods: ['golden', 'focus', 'drive'], instrumental: true, tracks: [2, 4, 8, 10] },
  { item: 'ChrisZabriskieDirectToVideo', cover: 'chris-zabriskie-direct-to-video', from: 'cover.jpg', artist: 'Chris Zabriskie', album: 'Direct to Video', genre: 'Ambient', moods: ['focus', 'night'], instrumental: true, tracks: [2, 4, 6, 7] },
  { item: 'Scott_Buckley-moonlight', cover: 'scott-buckley-moonlight', from: 'Moonlight-wide-01.jpg', artist: 'Scott Buckley', album: 'Moonlight', genre: 'Ambient', moods: ['night', 'focus'], tracks: [1] }
];
// Music videos published under an open licence by the artist or the label.
// The Internet Archive sends songs with CORS headers but videos without them, so there the sound comes from the artist's own song file
// and the silent picture follows it. `videoOffset` was measured by comparing the two recordings. Commons sends CORS headers for videos.
const videos = [
  { id: 'open-josh-woodward-saboteurs', item: 'joshwoodward-saboteurs1080p', song: ['josh-woodward-sandcastles', 'JoshWoodward-Saboteurs.mp3'], videoOffset: 0.036, cover: 'josh-woodward-saboteurs', poster: 'josh-woodward-saboteurs', title: 'Saboteurs', artist: 'Josh Woodward', album: 'Sandcastles', year: 2021, trackNo: 1, genre: 'Indie folk', moods: ['drive', 'night', 'heart'], instrumental: false },
  { id: 'open-josh-woodward-the-maze', item: 'joshwoodwardthemazevideosong1080p', song: ['JoshWoodward-TheShadeFromOurTrees', 'JoshWoodward-TheShadeFromOurTrees-12-TheMaze.mp3'], videoOffset: 0.036, cover: 'josh-woodward-shade', poster: 'josh-woodward-the-maze', title: 'The Maze', artist: 'Josh Woodward', album: 'The Shade from Our Trees', year: 2019, trackNo: 12, genre: 'Indie folk', moods: ['heart', 'nostalgia'], instrumental: false },
  { id: 'open-daniel-herskedal-time-of-water', commons: 'File:Daniel Herskedal – Time of Water –– Nature cinematography of Svahken Sijte (Svahken reindeer district), Femunden National Park, Norway.webm', cover: 'daniel-herskedal-time-of-water', poster: 'daniel-herskedal-time-of-water', title: 'Time of Water', artist: 'Daniel Herskedal', album: 'Call for Winter', year: 2020, genre: 'Jazz', moods: ['focus', 'heart', 'night'], instrumental: null }
];

const get = async url => { for (let i = 0; ; i++) try { const r = await fetch(url, { headers: { 'User-Agent': 'Afterglow catalogue builder' }, signal: AbortSignal.timeout(40000) }); if (!r.ok) throw new Error(r.status + ' ' + url); return await r.json(); } catch (e) { if (i === 2) throw e; } };
const slug = s => s.normalize('NFKD').replace(/[\u0300-\u036f’']/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const secs = v => /:/.test(v) ? String(v).split(':').reduce((n, p) => n * 60 + +p, 0) : +v;
const licence = url => { const m = /creativecommons\.org\/(?:licenses\/([a-z-]+)|publicdomain\/(zero|mark))\/([\d.]+)/.exec(url || ''); return m ? { name: m[1] ? `CC ${m[1].toUpperCase()} ${m[3]}` : m[2] === 'zero' ? 'CC0' : 'Public domain', url: url.replace('http:', 'https:') } : null; };
const file = (item, name) => `${IA}download/${item}/${encodeURIComponent(name)}`;
const base = a => ({ store: 'open', album: a.album, year: a.year ?? null, art: `assets/open-${a.cover}.webp`, canvas: null, lines: null, videoOffset: 0, hidden: false, genre: a.genre, moods: a.moods, instrumental: a.instrumental ?? null });
const problems = [], out = [];

for (const a of albums) {
  const d = await get(IA + 'metadata/' + a.item), rights = licence(d.metadata?.licenseurl), mp3 = (d.files || []).filter(f => /\.mp3$/i.test(f.name) && !/64kb|_vbr/i.test(f.name));
  if (!rights) { problems.push(a.item + ': no open licence'); continue; }
  a.year ??= +/^\d{4}/.exec(d.metadata.date || '')?.[0] || null;
  for (const n of a.files ? Object.keys(a.files).map(Number) : a.tracks) {
    // The same track can be there twice: the smaller file is plenty for listening.
    const f = mp3.filter(f => a.files ? f.name === a.files[n] : parseInt(f.track, 10) === n || (!f.track && +/^(\d+)\./.exec(f.title || '')?.[1] === n)).sort((x, y) => x.size - y.size)[0];
    if (!f || !secs(f.length)) { problems.push(`${a.item}: track ${n} not found`); continue; }
    let title = a.names?.[n] || (a.files ? f.name.replace(/^\d+ - |\.mp3$/g, '') : f.title.replace(/^\d+\. .*? - /, '')); if (a.capital) title = title[0].toUpperCase() + title.slice(1);
    title = title.replace(/'/g, '’').replace(/ (And|In) /g, m => m.toLowerCase());
    out.push({ id: `open-${slug(a.artist)}-${slug(title)}`, title, artist: a.artist, trackNo: n, duration: Math.round(secs(f.length)), audio: file(a.item, f.name), video: null, sound: 'audio', ...base(a), instrumental: a.words && n in a.words ? !a.words[n] : a.instrumental ?? null, moods: a.own?.[n] || a.moods, licence: rights, source: { name: 'Internet Archive', url: IA + 'details/' + a.item } });
  }
}
for (const v of videos) {
  let audio = null, video, duration, rights, source;
  if (v.item) {
    const d = await get(IA + 'metadata/' + v.item), f = d.files.find(f => /\.mp4$/.test(f.name)); const song = await get(IA + 'metadata/' + v.song[0]), s = song.files.find(f => f.name === v.song[1]); video = file(v.item, f.name); audio = file(...v.song); duration = secs(s.length); rights = licence(song.metadata.licenseurl) && licence(d.metadata.licenseurl); source = { name: 'Internet Archive', url: IA + 'details/' + v.item };
  } else {
    const d = await get('https://commons.wikimedia.org/w/api.php?action=query&prop=videoinfo&viprop=url|size|extmetadata|derivatives&format=json&titles=' + encodeURIComponent(v.commons)), i = Object.values(d.query.pages)[0].videoinfo[0];
    video = (i.derivatives.find(x => /\.1080p\.vp9\.webm$/.test(x.src)) || i.derivatives.find(x => /\.480p\.vp9\.webm$/.test(x.src))).src.replace(/\?.*$/, ''); duration = i.duration; rights = licence(i.extmetadata.LicenseUrl?.value); source = { name: 'Wikimedia Commons', url: i.descriptionurl };
  }
  if (!rights) { problems.push(v.id + ': no open licence'); continue; }
  out.push({ id: v.id, title: v.title, artist: v.artist, trackNo: v.trackNo ?? null, duration: Math.round(duration), audio, video, sound: audio ? 'audio' : 'video', ...base(v), videoOffset: v.videoOffset || 0, poster: `assets/open-${v.poster}-wide.webp`, licence: rights, source });
}

const ids = new Set(); for (const t of out) { if (ids.has(t.id)) problems.push('Twice: ' + t.id); ids.add(t.id); for (const p of [t.art, t.poster]) if (p && !fs.existsSync(path.join(root, p))) problems.push('No cover: ' + p); }
if (check) {
  const todo = out.flatMap(t => [t.audio && [t, t.audio, true], t.video && [t, t.video, !t.audio]].filter(Boolean)); await Promise.all(Array.from({ length: 6 }, async () => { for (let job; (job = todo.shift());) { const [t, url, sounds] = job; try {
    const r = await fetch(url, { headers: { Range: 'bytes=0-1023', Origin: 'https://example.org' }, signal: AbortSignal.timeout(40000) }), h = r.headers; r.body?.cancel();
    if (r.status !== 206 || !/^(audio|video)\//.test(h.get('content-type')) || sounds && !h.get('access-control-allow-origin')) problems.push(`${t.id}: ${r.status} ${h.get('content-type')} ${h.get('access-control-allow-origin')}`);
  } catch (e) { problems.push(`${t.id}: ${e.message}`); } } }));
}
const text = `// Openly licensed music that Afterglow plays in its own player, straight from the host. Made by scripts/build-open-catalog.mjs, do not edit by hand.
(root => {
  const AG = root.AG = root.AG || {};
  AG.openCatalog = [
${out.map(t => '    ' + JSON.stringify(t)).join(',\n')}
  ];
  if (typeof module !== 'undefined') module.exports = AG.openCatalog;
})(typeof window !== 'undefined' ? window : globalThis);
`;
fs.writeFileSync(path.join(root, 'js/open-catalog.js'), text);
console.log(`${out.length} tracks, ${new Set(out.map(t => t.artist)).size} artists, ${out.filter(t => t.video).length} videos`); if (problems.length) { console.log(problems.join('\n')); process.exitCode = 1; }
