// Private playback check, only on this computer: node dev/playback-check.cjs, then open http://localhost:3130/
// It is not linked from Afterglow, and nothing in the app or in a deployment loads it. No sound or picture is recorded, only what the official player reports.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), { createProxy } = require('../afterglow-proxy.cjs');
const root = path.join(__dirname, '..'), port = Number(process.env.PORT) || 3130, reports = path.join(__dirname, 'reports'), proxy = createProxy();
const FILES = { '/': ['dev/playback-check.html', 'text/html'], '/js/video.js': ['js/video.js', 'text/javascript'], '/js/quick.js': ['js/quick.js', 'text/javascript'], '/js/afterglow-api.js': ['js/afterglow-api.js', 'text/javascript'] };
const CSP = "default-src 'none'; script-src 'self' 'unsafe-inline' https://www.youtube.com; style-src 'unsafe-inline'; img-src https://*.mzstatic.com https://i.ytimg.com; connect-src 'self' https://itunes.apple.com; frame-src https://www.youtube-nocookie.com; base-uri 'none'; form-action 'none'";
http.createServer(async (req, res) => {
  const reply = (status, body, type = 'application/json') => { res.writeHead(status, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Content-Security-Policy': CSP }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
  try {
    const host = req.headers.host || '', { pathname, searchParams } = new URL(req.url, 'http://x'), own = [`localhost:${port}`, `127.0.0.1:${port}`]; if (!own.includes(host)) return reply(403, {});
    if (req.method === 'POST' && req.headers.origin !== 'http://' + host) return reply(403, {});
    if (req.method === 'GET' && Object.hasOwn(FILES, pathname)) return reply(200, fs.readFileSync(path.join(root, FILES[pathname][0])), FILES[pathname][1]);
    if (pathname.startsWith('/api/discover/')) return proxy.handle(req, res, pathname.slice(14));
    if (pathname === '/listing') { // YouTube's own embed service: does the listing exist, and may it be embedded at all?
      const id = searchParams.get('id') || ''; if (!/^[\w-]{11}$/.test(id)) return reply(400, {});
      const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`, { signal: AbortSignal.timeout(9000) }); const d = r.ok ? await r.json() : {};
      return reply(200, { status: r.status, title: d.title || null, channel: d.author_name || null, channelUrl: d.author_url || null });
    }
    if (pathname === '/country') { const t = await (await fetch('https://www.cloudflare.com/cdn-cgi/trace', { signal: AbortSignal.timeout(6000) })).text(); return reply(200, { country: /^loc=([A-Z]{2})$/m.exec(t)?.[1] || null }); }
    if (pathname === '/report' && req.method === 'POST') { let text = ''; for await (const part of req) { text += part; if (text.length > 200000) return reply(413, {}); } const data = JSON.parse(text), name = `${new Date().toISOString().replace(/[:.]/g, '-')}.json`; fs.mkdirSync(reports, { recursive: true }); fs.writeFileSync(path.join(reports, name), JSON.stringify(data, null, 2)); return reply(200, { saved: 'dev/reports/' + name }); }
    reply(404, {});
  } catch (error) { console.error(error.message); if (!res.headersSent) reply(500, { error: 'failed' }); else res.end(); }
}).listen(port, '127.0.0.1', () => console.log(`Playback check: http://localhost:${port}/`));
