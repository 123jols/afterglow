// Makes js/open-lyrics.js: timed words for catalogue songs under CC BY, CC0 or in the public domain. See docs/PROVIDERS.md.
//   node scripts/build-open-lyrics.mjs [--work folder] [--measured folder]
// Words and line times come from LRCLIB, chosen by the same rules as in the app. Answers are kept in the work folder and not asked for twice.
// --measured: results of scripts/measure-lyrics.py, <track id>.json. They add word times, and may correct or replace line times.
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { createRequire } from 'node:module';
const need = createRequire(import.meta.url), root = path.join(import.meta.dirname, '..'), option = (name, or) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : or; };
globalThis.AG = {}; for (const f of ['match', 'lyrics', 'open-catalog', 'song-words']) need(`../js/${f}.js`); const { songWords } = AG;
const work = option('work', path.join(os.tmpdir(), 'open-lyrics')), measured = option('measured', null); fs.mkdirSync(work, { recursive: true });
const out = {}, read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
for (const track of AG.openCatalog) {
  if (track.instrumental !== false || songWords.refuse(track) || !['by', 'zero', 'mark'].includes(songWords.licenceOf(track))) continue;
  const kept = path.join(work, track.id + '.json'); let rows;
  if (fs.existsSync(kept)) rows = read(kept); else {
    const r = await fetch('https://lrclib.net/api/search?' + new URLSearchParams({ track_name: track.title, artist_name: track.artist }), { headers: { 'User-Agent': 'Afterglow-build v1' } }); if (!r.ok) throw new Error(`LRCLIB answered ${r.status}`);
    rows = await r.json(); fs.writeFileSync(kept, JSON.stringify(rows)); await new Promise(done => setTimeout(done, 500));
  }
  const found = songWords.choose(rows, track), file = measured && path.join(measured, track.id + '.json'), own = file && fs.existsSync(file) ? read(file) : null, lines = own?.lines || found.lines, words = lines?.filter(l => l.words).length || 0;
  // What the measuring needs: the text line by line, with times where people gave them.
  const plain = !found.lines && rows.find(r => !r.instrumental && r.plainLyrics && AG.match.same({ title: r.trackName, artist: r.artistName }, track) && Math.abs(r.duration - track.duration) <= 2);
  fs.writeFileSync(path.join(work, track.id + '.in.json'), JSON.stringify({ id: track.id, audio: track.audio, duration: track.duration, lines: found.lines || (plain ? plain.plainLyrics.split(/\r?\n/).map(t => t.trim()).filter(Boolean).map(text => ({ text })) : []) }));
  const how = !own ? 'Line times from LRCLIB.' : words ? `Word times measured from the recording${own.people ? ', other line times from LRCLIB' : ''}.` : 'Line times measured from the recording.';
  if (lines) out[track.id] = { timing: own ? 'measured' : 'people', credit: songWords.creditOf(track, how), lines };
  console.log(track.title.padEnd(20), lines ? `${lines.length} lines, ${words} with word times` : `none (${found.reason})`);
}
const body = Object.entries(out).map(([id, o]) => `    ${JSON.stringify(id)}: { timing: ${JSON.stringify(o.timing)}, credit: ${JSON.stringify(o.credit)}, lines: [\n${o.lines.map(l => '      ' + JSON.stringify(l)).join(',\n')}\n    ] }`).join(',\n');
fs.writeFileSync(path.join(root, 'js/open-lyrics.js'), `// Timed words of openly licensed songs, only where the licence allows showing and changing them. Made by scripts/build-open-lyrics.mjs, do not edit by hand.
(root => {
  const AG = root.AG = root.AG || {};
  AG.openLyrics = {
${body}
  };
  if (typeof module !== 'undefined') module.exports = AG.openLyrics;
})(typeof window !== 'undefined' ? window : globalThis);
`);
