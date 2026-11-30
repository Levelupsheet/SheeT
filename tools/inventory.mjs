// Produce a private review manifest. Hashes group duplicate assets across historical copies.
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const files = execFileSync('git', ['ls-files','-z'], {maxBuffer:32*1024*1024}).toString().split('\0').filter(Boolean);
for (const path of files) {
  if (path.split('/').includes('node_modules')) continue;
  const data = await readFile(path);
  const group = /\.(png|gif|jpg|webp|svg|ico)$/i.test(path) ? 'art' :
    /\.(mp4|ogg|mp3|wav)$/i.test(path) ? 'audio/video' :
    /\.(woff2?|ttf|otf)$/i.test(path) ? 'font' : 'code/document/other';
  console.log(JSON.stringify({path,group,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),rights:'owner confirmation required'}));
}
const lock = JSON.parse(await readFile('package-lock.json','utf8'));
for (const [path, pkg] of Object.entries(lock.packages)) {
  if (path) console.log(JSON.stringify({path,version:pkg.version,declaredLicense:pkg.license || null,rights:'notice review required'}));
}
