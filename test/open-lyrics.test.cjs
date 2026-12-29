const test = require('node:test'), assert = require('node:assert/strict');
globalThis.AG = {}; require('../js/match.js'); require('../js/lyrics.js'); const catalog = require('../js/open-catalog.js'), words = require('../js/open-lyrics.js'), songWords = require('../js/song-words.js');

test('timed words belong to a sung catalogue song whose licence allows showing and changing them', () => {
  assert.ok(Object.keys(words).length >= 8);
  for (const [id, song] of Object.entries(words)) {
    const track = catalog.find(t => t.id === id); assert.ok(track, id); assert.match(track.licence.name, /^(CC BY \d|CC0|Public domain)/, id); assert.equal(track.instrumental, false, id); assert.equal(songWords.refuse(track), null, id);
    assert.ok(song.credit.text.includes(track.artist) && song.credit.text.includes(track.licence.name), id); assert.match(song.credit.url, /^https:\/\//); assert.equal(song.credit.licence, track.licence.url); assert.ok(['people', 'measured'].includes(song.timing), id);
  }
});
test('times rise, stay inside the song, and word times spell the line', () => {
  for (const [id, song] of Object.entries(words)) {
    const { duration } = catalog.find(t => t.id === id); assert.ok(song.lines.length > 5, id);
    song.lines.forEach((l, i) => {
      const at = `${id} line ${i + 1}`, next = song.lines[i + 1]?.time ?? duration + 1; assert.ok(l.text && l.text === l.text.trim(), at); assert.ok(l.time >= 0 && l.time < next && l.time <= duration, at); if (l.end !== undefined) assert.ok(l.end > l.time && l.end <= Math.min(next + .01, duration + 1), at);
      if (!l.words) return; assert.equal(l.words.map(w => w.text).join(''), l.text, at); assert.ok(l.words.slice(0, -1).every(w => w.text.endsWith(' ')), at);
      l.words.forEach((w, k) => assert.ok(w.time >= (k ? l.words[k - 1].time : l.time) - .001 && w.time < next, `${at} word ${k + 1}`));
    });
  }
});
test('word times are measured, not spread evenly over the line', () => {
  for (const [id, song] of Object.entries(words)) song.lines.forEach((l, i) => { if (!l.words || l.words.length < 5) return; const gaps = l.words.slice(1).map((w, k) => w.time - l.words[k].time); assert.ok(Math.max(...gaps) - Math.min(...gaps) > .03, `${id} line ${i + 1}`); });
});
