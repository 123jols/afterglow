const test = require('node:test'), assert = require('node:assert/strict');
const by = { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' }, source = { name: 'Archive', url: 'https://archive.org/details/paper-boats' };
const base = { id: 'open-mira-paper-boats', title: 'Paper Boats', artist: 'Mira Vale', album: 'Low Tide', duration: 200, store: 'open', instrumental: false, licence: by, source, lines: null };
globalThis.AG = { openCatalog: [base] }; require('../js/match.js'); require('../js/lyrics.js'); const W = require('../js/song-words.js'), AG = globalThis.AG;
let n = 0; const track = (more = {}) => ({ ...base, id: 'open-t' + ++n, ...more });
const synced = '[00:10.00] a lantern on the water\n[00:14.50] the harbour hums a tune\n[00:18.00]\n[00:30.00] and every paper sailor\n', plain = synced.replace(/\[[^\]]*\] ?/g, '');
const row = (more = {}) => ({ id: 1, trackName: 'Paper Boats', artistName: 'Mira Vale', albumName: 'Low Tide', duration: 200.4, instrumental: false, plainLyrics: plain, syncedLyrics: synced, ...more });
let calls = []; const answer = (rows, more = {}) => { calls = []; globalThis.fetch = async (url, options) => { calls.push({ url, options }); if (rows instanceof Error) throw rows; return { ok: true, status: 200, headers: new Map(), json: async () => rows, ...more }; }; };
const lic = (code, name = 'x') => ({ name, url: `https://creativecommons.org/licenses/${code}/4.0/` });

test('found words arrive with credit, line times and the end of a line', async () => {
  answer([row()]); const t = track(); assert.equal(W.now(t).state, 'loading'); const a = await W.get(t);
  assert.equal(a.state, 'ready'); assert.equal(a.timing, 'line'); assert.equal(a.reason, null); assert.equal(a.lines.length, 3); assert.equal(a.lines[1].end, 18); assert.ok(!a.lines.some(l => l.words));
  assert.match(a.credit.text, /Mira Vale.*CC BY 4\.0/); assert.equal(a.credit.url, source.url); assert.equal(t.lines, a.lines); assert.equal(t.lyricsCredit, a.credit); assert.equal(W.now(t), a);
  await W.get(t); await W.get({ ...t, lines: null }); assert.equal(calls.length, 1); assert.ok(calls[0].url.startsWith('https://lrclib.net/api/search?')); assert.ok(calls[0].options.headers['Lrclib-Client']);
});
test('the listener\'s own words win, then the measured ones, both without the network', async () => {
  answer(new Error('no network')); const lines = [{ time: 1, text: 'hush now', words: [{ time: 1, text: 'hush ' }, { time: 1.6, text: 'now' }] }], mine = track({ store: 'browser', licence: undefined, lines });
  let a = await W.get(mine); assert.equal(a.lines, lines); assert.equal(a.timing, 'word'); assert.equal(a.credit, null);
  AG.openLyrics = { [base.id]: { lines: [{ time: 2, text: 'measured line' }], credit: { text: 'c', url: 'u' }, timing: 'people' } }; const t = { ...base }; a = W.now(t); assert.equal(a.state, 'ready'); assert.equal(t.lines[0].text, 'measured line');
  assert.equal(W.now(track()).lines[0].text, 'measured line'); assert.equal(W.now({ ...track(), duration: 230 }).state, 'loading'); delete AG.openLyrics; assert.equal(calls.length, 0);
});
test('licence and origin decide, and nothing is asked when words may not be shown', async () => {
  answer([row()]); const no = async (more, reason = 'not_licensed') => assert.equal((await W.get(track(more))).reason, reason, JSON.stringify(more));
  await no({ licence: lic('by-nd') }); await no({ licence: lic('by-nc-nd') }); await no({ licence: undefined }); await no({ licence: { name: 'All rights reserved', url: null } }); await no({ licence: { name: 'CC BY 4.0', url: 'https://example.com/' } }); await no({ store: 'browser', licence: undefined });
  await no({ version: 'cover' }); await no({ title: 'Paper Boats (Cover)' }); await no({ title: 'Paper Boats (Someone Remix)' }); await no({ instrumental: true }, 'instrumental'); await no({ title: 'Paper Boats (Instrumental)' }, 'instrumental');
  await no({ title: 'Another Song', source: { name: 'Archive', url: 'https://archive.org/details/unknown-upload' } }); assert.equal(calls.length, 0);
  for (const licence of [lic('by'), lic('by-sa'), lic('by-nc'), lic('by-nc-sa'), { name: 'CC0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' }, { name: 'CC BY-SA 3.0' }]) assert.equal(W.refuse(track({ licence })), null, licence.name);
  assert.equal(W.refuse(track({ title: 'Another Song', source: null, artistVerified: true })), null);
  W.settings.nonCommercial = false; assert.equal(W.refuse(track({ licence: lic('by-nc-sa') })), 'not_licensed'); assert.equal(W.refuse(track({ licence: lic('by-sa') })), null); W.settings.nonCommercial = true;
});
test('only the same recording counts', () => {
  const t = track(), pick = (...rows) => W.choose(rows, t), why = (...rows) => pick(...rows).reason;
  assert.equal(why(), 'not_found'); assert.equal(W.choose({ error: 1 }, t).reason, 'not_found'); assert.equal(why(row({ artistName: 'Other' })), 'not_found'); assert.equal(why(row({ trackName: 'Paper Planes' })), 'not_found'); assert.equal(why(row({ syncedLyrics: null })), 'not_found');
  assert.equal(why(row({ duration: 203 })), 'wrong_match'); assert.equal(why(row({ trackName: 'Paper Boats (Live)' })), 'wrong_match'); assert.equal(why(row({ albumName: 'Low Tide (Instrumental Version)' })), 'wrong_match'); assert.equal(why(row({ albumName: 'Instrumentals' })), 'wrong_match');
  assert.equal(why(row({ instrumental: true, syncedLyrics: null, plainLyrics: null })), 'instrumental'); assert.equal(why(row({ syncedLyrics: synced + '[09:00.00] too late' })), 'not_found');
  assert.equal(pick(row({ id: 5, albumName: 'Summer Sampler', duration: 201.5 }), row({ id: 7 })).row.id, 7);
  const otherWords = '[00:09.00] granite engines thunder\n[00:12.00] beneath copper mountains\n[00:20.00] forever burning'; assert.equal(why(row(), row({ id: 2, syncedLyrics: otherWords, plainLyrics: otherWords.replace(/\[[^\]]*\] /g, '') })), 'wrong_match');
  assert.equal(W.choose([row()], track({ instrumental: null })).reason, 'wrong_match'); // nobody confirmed that it is sung
});
test('without a connection the reason is offline, and it is asked again later', async () => {
  answer(new TypeError('offline')); const t = track(); assert.equal((await W.get(t)).reason, 'offline'); assert.equal(W.now(t).reason, 'offline'); answer([row()]); assert.equal((await W.get(t)).state, 'ready');
});
test('one question for many askers, and a cancelled asker does not stop the others', async () => {
  answer([row()]); const t = track(), heard = [], off = W.on((x, a) => heard.push([x, a.state])), stop = new AbortController(), a = W.get(t, { signal: stop.signal }), b = W.get(t); stop.abort();
  await assert.rejects(a, { code: 'cancelled' }); assert.equal((await b).state, 'ready'); assert.equal(calls.length, 1); assert.deepEqual(heard, [[t, 'ready']]); off();
  const u = track(), quit = new AbortController(), c = W.get(u, { signal: quit.signal }); quit.abort(); await assert.rejects(c, { code: 'cancelled' }); assert.equal(W.now(u).state, 'loading'); assert.equal((await W.get(u)).state, 'ready'); assert.equal(calls.length, 2);
});
test('a busy service is left alone for the time it names', async () => {
  answer([], { ok: false, status: 429, headers: new Map([['retry-after', '60']]) }); assert.equal((await W.get(track())).reason, 'offline'); assert.equal((await W.get(track())).reason, 'offline'); assert.equal(calls.length, 1);
});
