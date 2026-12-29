/** Local QA only: serves dist under /killflash/ to exercise GitHub Pages paths. */
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs/promises';
const root = path.resolve('dist'), prefix = '/killflash/';
const types = { '.jpg': 'image/jpeg', '.xml': 'application/xml; charset=utf-8', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.md': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml' };
const port = Number(process.argv[2] || 4175);
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/') { res.writeHead(302, { Location: prefix }); res.end(); return; }
    if (url.pathname.startsWith('/hexa/')) url.pathname = prefix + url.pathname.slice(6);
    if (!url.pathname.startsWith(prefix)) { res.writeHead(404); res.end(); return; }
    const relative = decodeURIComponent(url.pathname.slice(prefix.length)) + (url.pathname.endsWith('/') ? 'index.html' : '');
    const file = path.resolve(root, relative);
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
    const bytes = await fs.readFile(file);
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(bytes);
  } catch { res.writeHead(404); res.end(); }
}).listen(port, '127.0.0.1', () => console.log(`Killflash http://127.0.0.1:${port}${prefix}`));
