const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const t = require('../js/tags.js'), make = require('./make.cjs'), { cat, latin, utf16, utf8, png, u32 } = make;
const read = (bytes, name) => t.read(new Blob([bytes]), name);
const has = (got, want) => { for (const k in want) assert.deepEqual(got[k], want[k], k); };
const picture = cat('\0image/png\0\x03\0', png);

test('ID3v2.3 with UTF-16, cover, lyrics', async () => {
  const got = await read(cat(make.id3(3, [['TIT2', utf16('Título – 歌')], ['TPE1', latin('Zoë'.replace('ë', '\xeb'))], ['TALB', utf16('Album')], ['TYER', latin('2016')], ['TRCK', latin('4/12')], ['APIC', picture], ['USLT', cat('\0eng\0', '[00:01.50]One\n[00:03.00]Two')]]), make.mp3(100)), 'a.mp3');
  has(got, { title: 'Título – 歌', artist: 'Zoë', album: 'Album', year: 2016, trackNo: 4, lines: [{ time: 1.5, text: 'One' }, { time: 3, text: 'Two' }] });
  assert.equal(got.cover.type, 'image/png'); assert.deepEqual(Buffer.from(got.cover.data), png); assert.ok(Math.abs(got.duration - 100 * 1152 / 44100) < 0.05);
});
test('ID3v2.4 with UTF-8, several artists, synced lyrics', async () => {
  const sylt = cat('\x03eng\x02\x01\0', ...[['One', 1000], ['Two', 2500]].flatMap(([w, ms]) => [w, '\0', u32(ms)]));
  has(await read(cat(make.id3(4, [['TIT2', utf8('Señal')], ['TPE1', utf8('A\0B')], ['TDRC', utf8('2024-03-08')], ['SYLT', sylt]]), make.mp3(10)), 'a.mp3'), { title: 'Señal', artist: 'A, B', year: 2024, lines: [{ time: 1, text: 'One' }, { time: 2.5, text: 'Two' }] });
});
test('ID3v2.2 and unsynchronised tags', async () => {
  has(await read(cat(make.id3(2, [['TT2', latin('Old')], ['TP1', latin('Band')], ['TRK', latin('7')], ['PIC', cat('\0PNG\x03\0', png)]]), make.mp3(10)), 'a.mp3'), { title: 'Old', artist: 'Band', trackNo: 7 });
  const got = await read(cat(make.id3(3, [['TIT2', utf16('Ünsync')], ['APIC', picture]], { unsync: true }), make.mp3(10)), 'a.mp3');
  assert.equal(got.title, 'Ünsync'); assert.deepEqual(Buffer.from(got.cover.data), png);
});
test('VBR length from the Xing header, and old tags at the end', async () => {
  const old = Buffer.alloc(128); old.write('TAG'); old.write('Last', 3); old.write('Someone', 33); old[126] = 5;
  const got = await read(cat(make.mp3(20, f => { f.write('Xing', 36); f.writeUInt32BE(1, 40); f.writeUInt32BE(5000, 44); }), old), 'a.mp3');
  has(got, { title: 'Last', artist: 'Someone', trackNo: 5 }); assert.ok(Math.abs(got.duration - 5000 * 1152 / 44100) < 0.01);
});
test('FLAC', async () => { const got = await read(make.flac({ seconds: 3, cover: png, tags: { TITLE: 'Flac', ARTIST: ['A', 'B'], DATE: '2020', TRACKNUMBER: '2', LYRICS: 'plain words' } }), 'a.flac'); has(got, { title: 'Flac', artist: 'A, B', year: 2020, trackNo: 2, duration: 3, lyrics: 'plain words' }); assert.deepEqual(Buffer.from(got.cover.data), png); });
test('WAV with INFO and id3 chunks', async () => { has(await read(make.wav({ seconds: 2, info: { INAM: 'Wave', IART: 'Sea' }, id3: make.id3(3, [['TALB', latin('Tide')]]) }), 'a.wav'), { title: 'Wave', artist: 'Sea', album: 'Tide', duration: 2 }); });
for (const front of [true, false]) test(`MP4 with moov ${front ? 'first' : 'last'}`, async () => {
  const got = await read(make.mp4({ front, video: true, cover: png, tags: { title: 'Film', artist: 'Us', album: 'Reel', year: '2019-01-18', track: 6 } }), 'a.mp4');
  has(got, { title: 'Film', artist: 'Us', album: 'Reel', year: 2019, trackNo: 6, duration: 5, hasVideo: true, hasAudio: true, width: 640, height: 360 }); assert.deepEqual(Buffer.from(got.cover.data), png);
});
test('M4A has no picture track, a turned phone video is upright', async () => { has(await read(make.mp4({ tags: { title: 'Song' } }), 'a.m4a'), { title: 'Song', hasAudio: true, hasVideo: false }); has(await read(make.mp4({ video: true, audio: false, turned: true }), 'a.mov'), { width: 360, height: 640, hasAudio: false }); });
test('WebM', async () => has(await read(make.webm(), 'a.webm'), { title: 'Clip', artist: 'Someone', duration: 7, hasAudio: true, hasVideo: true, width: 320, height: 568 }));
test('Ogg Opus', async () => {
  const page = (body, samples = 0) => { const h = Buffer.alloc(27); h.write('OggS'); h.writeUInt32LE(samples, 6); const lacing = []; let n = body.length; for (; n >= 255; n -= 255) lacing.push(255); lacing.push(n); h[26] = lacing.length; return cat(h, Buffer.from(lacing), body); };
  const head = Buffer.alloc(19); head.write('OpusHead'); head.writeUInt16LE(312, 10);
  has(await read(cat(page(head), page(cat('OpusTags', make.vorbis({ TITLE: 'Opus', ARTIST: 'O' }))), page(Buffer.alloc(300), 48000 * 9 + 312)), 'a.opus'), { title: 'Opus', artist: 'O', duration: 9 });
});
test('lyrics files', async () => {
  has(await read(Buffer.from('[ti:Into You]\n[ar:Ariana Grande]\n[00:02.00][00:08.00]Again\n[00:01]First\nno time'), 'a.lrc'), { title: 'Into You', artist: 'Ariana Grande', lines: [{ time: 1, text: 'First' }, { time: 2, text: 'Again' }, { time: 8, text: 'Again' }] });
  assert.equal(t.lrc('nothing here'), null);
});
test('the project’s own files', async () => {
  for (const [name, seconds] of [['0.mp3', 64], ['midnight.mp4', 64]]) { const file = await t.fromFile(path.join(__dirname, '../assets', name)); const got = await t.read(file); await file.close(); assert.ok(Math.abs(got.duration - seconds) < 0.1); }
});
test('a huge file is only sampled', async () => {
  const real = make.mp4({ video: true, front: false, tags: { title: 'Big' } }), size = 3e9, moov = real.subarray(real.indexOf('moov') - 4); let bytes = 0;
  const head = cat(make.atom('ftyp', 'isom', u32(0)), u32(1), 'mdat', u32(0), u32(0)); const start = size - moov.length, long = size - moov.length - 16; head.writeBigUInt64BE(BigInt(long), 24);
  const source = { size, read: async (a, b) => { bytes += b - a; const out = Buffer.alloc(b - a); for (const [at, part] of [[0, head], [start, moov]]) for (let i = Math.max(a, at); i < Math.min(b, at + part.length); i++) out[i - a] = part[i - at]; return out; } };
  assert.equal((await t.read(source, 'big.mp4')).title, 'Big'); assert.ok(bytes < 1e6);
  bytes = 0; assert.match(await t.hash(source), /^part-[0-9a-f]{64}$/); assert.ok(bytes <= 8 * 1048576);
});
test('broken and hostile files give little, quickly', async () => {
  const good = [make.id3(3, [['TIT2', utf16('Title')], ['APIC', picture]]), make.id3(4, [['SYLT', cat('\x01eng\x02\x01', Buffer.alloc(50, 255))]]), make.flac({ cover: png, tags: { TITLE: 'x' } }), make.wav({ info: { INAM: 'x' } }), make.mp4({ video: true, cover: png, tags: { title: 'x' } }).subarray(0, 1200), make.webm(), cat('OggS', Buffer.alloc(60, 255))];
  const began = Date.now(); let seed = 7; const random = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (const [i, file] of good.entries()) for (let n = 0; n < 250; n++) {
    const b = Buffer.from(file.subarray(0, n % 5 ? file.length : random(file.length)));
    for (let k = 0; k < 1 + n % 8; k++) if (b.length > 4) b[4 + random(Math.min(b.length - 4, 400))] = n % 3 ? random(256) : 255;
    const got = await read(b, ['a.mp3', 'a.mp3', 'a.flac', 'a.wav', 'a.mp4', 'a.webm', 'a.ogg'][i]); assert.equal(typeof got, 'object');
  }
  for (const b of [Buffer.alloc(0), Buffer.alloc(3), Buffer.alloc(3e6, 255), Buffer.alloc(3e6), Buffer.alloc(3e6, make.atom('moov', make.atom('trak')))]) await read(b, 'a.mp3');
  await t.read({ size: 1e12, read: async () => { throw new Error('gone'); } }, 'a.mp3');
  await t.read({ size: 1e12, read: async (a, b) => { assert.ok(b - a <= 25e6); return Buffer.alloc(b - a, 'ID3\x04\0\0\x7f\x7f\x7f\x7f', 'latin1'); } }, 'a.mp3');
  assert.ok(Date.now() - began < 20000, `took ${Date.now() - began} ms`);
});
