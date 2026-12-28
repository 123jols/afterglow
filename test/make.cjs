// Small music and video files written by hand, so the tests need no real songs.
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; }, u24 = n => u32(n).subarray(1), u16 = n => u32(n).subarray(2), le32 = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const sync = n => Buffer.from([(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127]);
const cat = (...parts) => Buffer.concat(parts.map(p => typeof p === 'string' ? Buffer.from(p, 'latin1') : p));
const png = cat(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));

function wav({ seconds = 1, seed = 1, info, id3 } = {}) {
  const rate = 8000, n = Math.round(rate * seconds), data = Buffer.alloc(n * 2); let x = seed;
  for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; data.writeInt16LE((x % 4000) - 2000, i * 2); }
  const chunk = (name, b) => cat(name, le32(b.length), b, Buffer.alloc(b.length & 1));
  const fmt = Buffer.alloc(16); fmt.writeUInt16LE(1, 0); fmt.writeUInt16LE(1, 2); fmt.writeUInt32LE(rate, 4); fmt.writeUInt32LE(rate * 2, 8); fmt.writeUInt16LE(2, 12); fmt.writeUInt16LE(16, 14);
  const body = cat('WAVE', chunk('fmt ', fmt), info ? chunk('LIST', cat('INFO', ...Object.entries(info).map(([k, v]) => chunk(k, Buffer.from(v + '\0'))))) : '', chunk('data', data), id3 ? chunk('id3 ', id3) : '');
  return cat('RIFF', le32(body.length), body);
}
const latin = s => cat('\0', s), utf16 = s => cat('\x01\xff\xfe', Buffer.from(s, 'utf16le')), utf8 = s => cat('\x03', Buffer.from(s));
// frames: [[name, bytes, flags]]
function id3(major, frames, { unsync = false } = {}) {
  let body = cat(...frames.map(([name, b, flags = 0]) => major === 2 ? cat(name, u24(b.length), b) : cat(name, major === 4 ? sync(b.length) : u32(b.length), Buffer.from([0, flags]), b)), Buffer.alloc(20));
  if (unsync) { const out = []; for (let i = 0; i < body.length; i++) { out.push(body[i]); if (body[i] === 255 && (body[i + 1] >= 224 || body[i + 1] === 0)) out.push(0); } body = Buffer.from(out); }
  return cat('ID3', Buffer.from([major, 0, unsync ? 128 : 0]), sync(body.length), body);
}
// 128 kbps, 44.1 kHz frames without a length header.
const mp3 = (count, first) => cat(...Array.from({ length: count }, (_, i) => { const f = Buffer.alloc(417); f.set([255, 251, 144, 0]); if (!i && first) first(f); return f; }));
function vorbis(fields) { const list = Object.entries(fields).flatMap(([k, v]) => [v].flat().map(x => Buffer.from(`${k}=${x}`))); return cat(le32(4), 'test', le32(list.length), ...list.flatMap(b => [le32(b.length), b])); }
const flacPicture = data => cat(u32(3), u32(9), 'image/png', u32(0), Buffer.alloc(16), u32(data.length), data);
function flac({ seconds = 3, tags = {}, cover } = {}) {
  const info = Buffer.alloc(34), samples = 44100 * seconds; info[10] = 44100 >> 12; info[11] = (44100 >> 4) & 255; info[12] = ((44100 & 15) << 4) | 2; info[13] = 240; info.writeUInt32BE(samples, 14);
  const blocks = [[0, info], [4, vorbis(tags)], ...(cover ? [[6, flacPicture(cover)]] : [])];
  return cat('fLaC', ...blocks.map(([type, b], i) => cat(Buffer.from([type | (i === blocks.length - 1 ? 128 : 0)]), u24(b.length), b)), Buffer.alloc(200));
}
const atom = (name, ...parts) => { const b = cat(...parts); return cat(u32(b.length + 8), name, b); };
function mp4({ seconds = 5, tags = {}, cover, video, audio = true, width = 640, height = 360, front = true, turned = false } = {}) {
  const mvhd = Buffer.alloc(100); mvhd.writeUInt32BE(1000, 12); mvhd.writeUInt32BE(seconds * 1000, 16);
  const track = type => { const t = Buffer.alloc(84); if (turned) { t.writeUInt32BE(65536, 44); t.writeInt32BE(-65536, 52); } else { t.writeUInt32BE(65536, 40); t.writeUInt32BE(65536, 56); } t.writeUInt32BE(type === 'vide' ? width * 65536 : 0, 76); t.writeUInt32BE(type === 'vide' ? height * 65536 : 0, 80); return atom('trak', atom('tkhd', t), atom('mdia', atom('hdlr', u32(0), u32(0), type, Buffer.alloc(13)))); };
  const item = (name, type, b) => atom(name, atom('data', u32(type), u32(0), b));
  const names = { title: '\xa9nam', artist: '\xa9ART', album: '\xa9alb', year: '\xa9day', lyrics: '\xa9lyr' };
  const list = Object.entries(tags).map(([k, v]) => k === 'track' ? item('trkn', 0, cat(u16(0), u16(v), u16(9), u16(0))) : item(names[k], 1, Buffer.from(String(v))));
  if (cover) list.push(item('covr', 14, cover));
  const moov = atom('moov', atom('mvhd', mvhd), video ? track('vide') : '', audio ? track('soun') : '', atom('udta', atom('meta', u32(0), atom('hdlr', Buffer.alloc(25)), atom('ilst', ...list))));
  const ftyp = atom('ftyp', 'isom', u32(0)), mdat = atom('mdat', Buffer.alloc(100000, String(tags.title || seconds)));
  return front ? cat(ftyp, moov, mdat) : cat(ftyp, mdat, moov);
}
const el = (id, ...parts) => { const b = cat(...parts); return cat(Buffer.from(id, 'hex'), Buffer.from([0x10 | (b.length >>> 24), (b.length >> 16) & 255, (b.length >> 8) & 255, b.length & 255]), b); };
function webm({ seconds = 7, title = 'Clip', artist = 'Someone' } = {}) {
  const d = Buffer.alloc(8); d.writeDoubleBE(seconds * 1000); const simple = (k, v) => el('67c8', el('45a3', k), el('4487', v));
  return cat(el('1a45dfa3', el('4282', 'webm')), el('18538067', el('1549a966', el('2ad7b1', u24(1000000)), el('4489', d)), el('1654ae6b', el('ae', el('83', '\x01'), el('e0', el('b0', u16(320)), el('ba', u16(568)))), el('ae', el('83', '\x02'))), el('1f43b675', Buffer.alloc(5000)), el('1254c367', el('7373', simple('TITLE', title), simple('ARTIST', artist)))));
}
module.exports = { wav, id3, mp3, flac, mp4, webm, vorbis, atom, png, cat, u32, latin, utf16, utf8 };
