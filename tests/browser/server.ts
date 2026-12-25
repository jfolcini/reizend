/** Serves the built pages, and nothing else, for the browser tests. */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';

const dist = path.resolve(import.meta.dirname, '../../dist');

createServer(async (req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost');
  const name = path.basename(pathname) || 'index.html';
  try {
    const html = await readFile(path.join(dist, name));
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html);
  } catch {
    // Browsers ask for an icon by themselves. That is none of the page's business.
    res.writeHead(name === 'favicon.ico' ? 204 : 404).end();
  }
}).listen(Number(process.argv[2] ?? 4173), '127.0.0.1');
