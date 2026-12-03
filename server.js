// Guest service. Historical database and wallet handlers are archived in Git at 023c53b.
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';

const root = join(dirname(fileURLToPath(import.meta.url)), 'dist-guest');
await stat(join(root, 'SheeTyGame.html'));
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.jpg':'image/jpeg', '.gif':'image/gif', '.ogg':'audio/ogg', '.mp4':'video/mp4', '.svg':'image/svg+xml', '.wav':'audio/wav' };
const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; script-src-attr 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  if (path.startsWith('/api/')) { res.writeHead(410).end(); return; }
  if (!['HEAD','GET'].includes(req.method)) { res.writeHead(405, {Allow:'GET, HEAD'}).end(); return; }
  if (path === '/healthz') { res.writeHead(200, {'Content-Type':'text/plain'}).end('ok'); return; }
  const game = path === '/' || path === '/SheeTyGame.html';
  const asset = /^\/assets\/[\w.-]+\.(?:js|css|png|jpg|gif)$/.test(path);
  const media = /^\/(?:Sprites|Levels|Sounds)\/[\w.-]+\.(?:svg|wav)$/i.test(path);
  if (!(game || asset || media)) { res.writeHead(404).end(); return; }
  const file = join(root, game ? 'SheeTyGame.html' : path);
  try {
    const info = await stat(file);
    if (!info.isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200, {'Content-Type':types[extname(file).toLowerCase()], 'Content-Length':info.size});
    if (req.method === 'HEAD') res.end();
    else await pipeline(createReadStream(file), res);
  } catch {
    if (!res.headersSent) res.writeHead(404).end();
    else res.destroy();
  }
});
server.listen(Number(process.env.PORT || 4173), '127.0.0.1', () => console.log(JSON.stringify({event:'guest-listening',port:server.address().port})));
