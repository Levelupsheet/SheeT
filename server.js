// Guest service. Historical database and wallet handlers are archived in Git at 023c53b.
import {createGzip} from 'node:zlib';
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { managedIdentity,abyssIdentity } from './sheet-auth.js';
const identity=abyssIdentity();

const root = join(dirname(fileURLToPath(import.meta.url)), 'dist-guest');
await stat(join(root, 'SheeTyGame.html'));
const types = { '.mp3':'audio/mpeg', '.woff2':'font/woff2', '.webp':'image/webp', '.glb':'model/gltf-binary', '.svg':'image/svg+xml', '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.gif':'image/gif', '.ogg':'audio/ogg', '.mp4':'video/mp4', '.webmanifest':'application/manifest+json' };
const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const planet=path==='/orbit/planet.html'||path==='/orbit/quantum.html';
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; script-src-attr 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; font-src 'self'; manifest-src 'self'; worker-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors "+(planet?"'self'":"'none'")+"; base-uri 'none'; form-action 'none'");
  if (path.startsWith('/api/sheet/')) return identity(req,res);
  if (path.startsWith('/api/')) { res.writeHead(410).end(); return; }
  if (!['HEAD','GET'].includes(req.method)) { res.writeHead(405, {Allow:'GET, HEAD'}).end(); return; }
  if (path === '/healthz') { res.writeHead(200, {'Content-Type':'text/plain'}).end('ok'); return; }
  const worker=path==='/abyss-worker.js';
  const game = path === '/' || path === '/SheeTyGame.html';
  const bundle=/^\/orbit\/assets\/[\w.-]+-[A-Za-z0-9_-]{8,}\.(?:js|css|glb|webp|mp3|woff2)$/.test(path);
  const asset = bundle || /^\/assets\/[\w.-]+\.(?:js|css|png|jpg|gif|svg|woff2)$/.test(path);
  if (/^\/Sounds\/Sonic(?:-audio)?\./i.test(path)) { res.writeHead(404).end(); return; }
  const media = path==='/manifest.webmanifest' || /^\/icons\/abyss-[\w-]+\.png$/.test(path) || path==='/Sprites/sheet-icon.svg' || /^\/(?:Sprites|Levels|Sounds)\/[\w.-]+\.(?:png|jpe?g|gif|ogg|mp4)$/i.test(path);
  if (!(worker || game || asset || media || planet)) { res.writeHead(404).end(); return; }
  const file = join(root, game ? 'SheeTyGame.html' : path);
  try {
    const info = await stat(file);
    if (!info.isFile()) { res.writeHead(404).end(); return; }
    const ext = extname(file).toLowerCase();
    const headers = {'Content-Type':(/^\/Sounds\/(?:sfx_(?:laser1|lose|shieldDown|shieldUp))\.mp4$/.test(path)) ? 'audio/mp4' : types[ext], 'Content-Length':info.size};
    if(bundle&&ext!=='.mp3'&&ext!=='.glb'&&ext!=='.webp'&&ext!=='.woff2'&&!req.headers.range){
      headers.Vary='Accept-Encoding';
      if(/(?:^|,)[ ]*gzip(?:,|$)/.test(req.headers['accept-encoding']||'')){
        delete headers['Content-Length'];headers['Content-Encoding']='gzip';
        headers['Cache-Control']='public, max-age=31536000, immutable';res.writeHead(200,headers);
        if(req.method==='HEAD')return res.end();
        return await pipeline(createReadStream(file),createGzip({level:2}),res);
      }
    }
    let start = 0, end = info.size - 1, status = 200;
    if(planet||worker)headers['Cache-Control']='no-store';
    if(game){headers['Cache-Control']='no-store';headers['X-Abyss-Build']='v12';headers['X-Abyss-Live']=managedIdentity()?.earning?'1':'0';}
    if (asset && /-[A-Za-z0-9_-]{8,}\./.test(path)) headers['Cache-Control']='public, max-age=31536000, immutable';
    if (media) headers['Cache-Control'] = 'public, max-age=3600';
    if (ext === '.mp4') {
      headers['Accept-Ranges'] = 'bytes';
      if (req.headers.range) {
        const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
        if (!range || (!range[1] && !range[2])) { res.writeHead(416,{'Content-Range':'bytes */'+info.size}).end(); return; }
        if (range[1]) { start = Number(range[1]); if (range[2]) end = Math.min(end,Number(range[2])); }
        else start = Math.max(0,info.size-Number(range[2]));
        if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= info.size) {
          res.writeHead(416,{'Content-Range':'bytes */'+info.size}).end(); return;
        }
        status = 206;
        headers['Content-Length'] = end-start+1;
        headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
      }
    }
    res.writeHead(status, headers);
    if (req.method === 'HEAD') res.end();
    else await pipeline(createReadStream(file,status===206?{start,end}:{}), res);
  } catch {
    if (!res.headersSent) res.writeHead(404).end();
    else res.destroy();
  }
});
server.listen(Number(process.env.PORT || 4173), '127.0.0.1', () => console.log(JSON.stringify({event:'guest-listening',port:server.address().port})));
