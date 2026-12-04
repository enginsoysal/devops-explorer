const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { inside } = require('./core.cjs');

async function startWebServer({ directory, invoke, getProgress }) {
  const secret = crypto.randomBytes(32).toString('hex');
  let origin;
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    try {
      if (req.headers.host !== new URL(origin).host || (req.headers.origin && req.headers.origin !== origin)) { res.writeHead(403); res.end('Forbidden'); return; }
      const url = new URL(req.url, origin);
      if (url.pathname === '/api') {
        if (req.method !== 'POST' || req.headers.authorization !== `Bearer ${secret}` || req.headers['content-type'] !== 'application/json') { res.writeHead(403); res.end('Forbidden'); return; }
        let chunks = [], length = 0;
        for await (const chunk of req) { length += chunk.length; if (length > 256000) { res.writeHead(413); res.end(); return; } chunks.push(chunk); }
        const { method, args = [] } = JSON.parse(Buffer.concat(chunks).toString());
        if (!Array.isArray(args)) throw new Error('Invalid request.');
        const result = method === 'web-progress' ? { ok: true, data: getProgress() } : await invoke(method, args);
        res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(result)); return;
      }
      if (req.method !== 'GET') { res.writeHead(405); res.end(); return; }
      const file = path.resolve(directory, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
      if (!inside(directory, file)) { res.writeHead(403); res.end(); return; }
      const data = await fs.readFile(file);
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }); res.end(data);
    } catch { if (!res.headersSent) res.writeHead(400); res.end('Request failed.'); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  origin = `http://127.0.0.1:${server.address().port}`;
  return { server, origin, url: `${origin}/#${secret}` };
}
module.exports = { startWebServer };
