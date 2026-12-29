// The music app plays its own sound only: no YouTube player, no frames, no foreign scripts in what is shipped to the listener.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
// Every script and style the listener's page can load; the Manage page is a separate, private place.
const shipped = ['index.html', ...fs.readdirSync(path.join(root, 'js')).filter(f => /\.js$/.test(f) && !['studio.js', 'manage.js'].includes(f)).map(f => 'js/' + f), ...fs.readdirSync(path.join(root, 'css')).filter(f => !['studio.css', 'manage.css'].includes(f)).map(f => 'css/' + f)];
const code = f => read(f).replace(/^\s*\/\/.*$/gm, ''); // whole-line comments may name what is not there
const none = (pattern, what) => test('no ' + what, () => { for (const f of shipped) { const hit = code(f).match(pattern); assert.equal(hit && hit[0], null, `${f} contains ${what}`); } });

none(/youtube(-nocookie)?\.com\/(embed|iframe_api|player)|iframe_api|youtubei|https?:\/\/[^'"`\s]*googlevideo/i, 'YouTube embed or player script');
none(/\bYT\.Player\b|onYouTubeIframeAPIReady/, 'YouTube player object');
none(/<iframe|<embed|<object\b|createElement\(\s*['"`](iframe|embed|object)['"`]|\bh\(\s*['"`](iframe|embed|object)\b/i, 'frame');

test('index.html loads scripts from its own folder only', () => {
  for (const [, src] of read('index.html').matchAll(/<script[^>]*\ssrc="([^"]+)"/g)) { assert.ok(!/^(https?:)?\/\//.test(src), src); assert.ok(fs.existsSync(path.join(root, src)), src + ' is missing'); }
});
