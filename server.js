// Local dev server (no dependencies): serves public/ and /api/dashboard.
// Usage: GENRANK_API_KEY=grk_... node server.js   (or put the key in
// GENRANK_KEY_FILE pointing at a file that contains it)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import handler from './api/dashboard.js';

const root = fileURLToPath(new URL('./public', import.meta.url));
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

if (!process.env.GENRANK_API_KEY && process.env.GENRANK_KEY_FILE) {
  const raw = await readFile(process.env.GENRANK_KEY_FILE, 'utf8');
  process.env.GENRANK_API_KEY = raw.match(/grk_[A-Za-z0-9_-]+/)?.[0] || raw.trim();
}

const port = Number(process.env.PORT || 4173);
createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/dashboard') {
    req.query = Object.fromEntries(url.searchParams);
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (obj) => {
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(obj));
    };
    await handler(req, res);
    return;
  }
  const path = url.pathname === '/' ? '/index.html' : url.pathname;
  try {
    const file = join(root, normalize(path).replace(/^(\.\.[/\\])+/, ''));
    const body = await readFile(file);
    res.setHeader('content-type', MIME[extname(file)] || 'application/octet-stream');
    res.end(body);
  } catch {
    res.statusCode = 404;
    res.end('not found');
  }
}).listen(port, () => console.log(`http://localhost:${port}`));
