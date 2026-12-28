const test = require('node:test'), assert = require('node:assert'), P = require('../js/live-plan.js'), demo = require('../js/live-demo.js'), { parse, find } = require('../js/lyrics.js');
const measure = (text, s) => { const w = text.length * (s.up ? .68 : .5); return { l: 0, r: w, a: .75, d: .2, w, adv: w }; };
const song = { id: 'x', title: 'Song', artist: 'Singer', duration: 70, lines: [...demo(0, 64), { time: 65, text: 'This is one very long phrase that somebody wrote without ever stopping to breathe between the words' }] };
const views = [{ w: 1440, h: 900 }, { w: 1440, h: 900, safe: { x: 299, y: 40, w: 980, h: 757 } }, { w: 390, h: 844 }, { w: 390, h: 844, safe: { x: 10, y: 262, w: 370, h: 112 } }, { w: 844, h: 390 }];

test('a song is staged the same way every time', () => { for (const theme of Object.keys(P.themes)) assert.deepEqual(P.plan(song, { theme }).cues, P.plan(song, { theme }).cues); });
test('songs and themes differ', () => { const kinds = s => P.plan(s, { theme: 'velvet' }).cues.map(c => c.kind + c.hero).join(); assert.notEqual(kinds(song), kinds({ ...song, id: 'y' })); });
test('phrases keep their own times and never overlap', () => {
  const { cues } = P.plan(song, { theme: 'velvet' }); assert.equal(cues[0].from, song.lines[0].time); cues.forEach((c, i) => { assert.ok(c.to > c.from); if (cues[i + 1]) assert.ok(c.to <= cues[i + 1].from + .001, c.text); });
  const own = cues.find(c => /own/i.test(c.text)).tokens, real = song.lines.find(l => /own/i.test(l.text)).words; assert.deepEqual(own.map(w => w.time), real.map(w => w.time));
});
test('no word times are invented for a line that has none', () => { const { cues } = P.plan({ ...song, lines: [{ time: 1, text: 'only the line is timed' }] }, {}); assert.ok(cues.every(c => c.tokens.every(w => w.time == null))); });
test('every word is there, once, on every screen and in every theme', () => {
  for (const theme of Object.keys(P.themes)) for (const v of views) { const plan = P.plan(song, { theme }); for (const cue of plan.cues) { const { items } = P.compose(plan, cue, v, measure, {}), said = items.filter(i => i.role !== 'decor').map(i => i.text).join(' ').toLowerCase().split(/\s+/).sort(), want = cue.tokens.map(w => w.text).join(' ').toLowerCase().split(/\s+/).sort(); assert.deepEqual(said, want, `${theme} ${v.w} ${cue.text}`); } }
});
test('words stay inside the free part of the screen', () => {
  for (const theme of Object.keys(P.themes)) for (const v of views) { const plan = P.plan(song, { theme }), room = v.safe || { w: v.w, h: v.h }; for (const cue of plan.cues) { const s = P.compose(plan, cue, v, measure, {}), b = P.bounds(s.items.filter(i => i.role !== 'decor'), s.group, s.F); assert.ok(b.r - b.x <= room.w * 1.02 && b.b - b.y <= room.h * 1.04, `${theme} ${v.w} ${s.kind} "${cue.text}" ${Math.round(b.r - b.x)}x${Math.round(b.b - b.y)} in ${room.w}x${room.h}`); } }
});
test('a song without words has no phrases', () => { assert.equal(P.plan({ id: 'z', title: 'Quiet', lines: [] }, {}).cues.length, 0); });
test('words of the demo songs are in order and end with the song', () => {
  for (let n = 0; n < 5; n++) { const l = demo(n, 60); l.forEach((x, i) => { if (i) assert.ok(x.time > l[i - 1].time); assert.ok(x.time < 64); (x.words || []).forEach((w, j, a) => j && assert.ok(w.time > a[j - 1].time)); }); } assert.equal(demo('not-a-demo', 60), null); assert.deepEqual(demo('blue-hour', 44), demo(2, 44));
});
test('subtitle files and JSON', () => {
  const srt = parse('1\n00:00:01,000 --> 00:00:02,500\nHello\nthere\n\n2\n00:01:00,250 --> 00:01:02,000\nAgain'); assert.equal(srt.length, 2); assert.equal(srt[0].text, 'Hello there'); assert.equal(srt[0].end, 2.5); assert.equal(srt[1].time, 60.25);
  const vtt = parse('WEBVTT\n\n00:01.000 --> 00:03.000\nHold <00:01.500>on <00:02.000>now'); assert.equal(vtt[0].words.length, 3); assert.equal(find(vtt, 1.6).word, 1);
  const json = parse(JSON.stringify({ lines: [{ startTimeMs: 1500, text: 'One' }, { startTimeMs: 3000, text: 'Two' }] })); assert.deepEqual(json.map(l => l.time), [1.5, 3]); assert.deepEqual(parse('{"broken'), []);
});
