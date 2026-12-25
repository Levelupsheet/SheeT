import {readDestination} from './src/destination.js';
import { createHash } from 'node:crypto';
import { defineConfig } from 'vite';
import { cp, readdir, copyFile, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export default defineConfig({
  publicDir: false,
  build: { outDir: 'dist-guest', rollupOptions: { input: 'SheeTyGame.html' } },
  plugins: [{
    name: 'original-game-assets',
    async writeBundle({ dir }) {
      for (const folder of ['Sprites', 'Levels', 'Sounds']) {
        const base = resolve('public', folder);
        for (const item of await readdir(base, { withFileTypes: true })) {
          if (folder === 'Sounds' && /^Sonic(?:-audio)?\./i.test(item.name)) continue;
          if (item.isFile() && (/\.(png|jpe?g|gif|ogg|mp4)$/i.test(item.name)||folder==='Sprites'&&item.name==='sheet-icon.svg')) {
            await cp(resolve(base, item.name), resolve(dir, folder, item.name));
          }
        }
      }
      if(process.env.VITE_ABYSS_PLANET==='1'){
        if(!process.env.SHEETY_ORBIT_DIST||process.env.VITE_ABYSS_ENCOUNTERS!=='1')throw Error('Build Orbit and enable encounters before packaging Kestrel IX');
        const orbit=resolve(process.env.SHEETY_ORBIT_DIST);
        await cp(resolve(orbit,'planet.html'),resolve(dir,'orbit','planet.html'));
        await cp(resolve(orbit,'quantum.html'),resolve(dir,'orbit','quantum.html'));
        for(const file of await readdir(resolve(orbit,'assets'))){
          if(/^[\w.-]+-[\w-]{8,}\.(?:js|css|glb|webp|mp3|woff2)$/.test(file))await cp(resolve(orbit,'assets',file),resolve(dir,'orbit','assets',file));
        }
        const entry=resolve(dir,'orbit','planet.html');
        const files=await readdir(resolve(dir,'orbit','assets'));
        const html=await readFile(entry,'utf8');
        const terrain=readDestination(html).terrain+'-';
        const circuit=await readFile(resolve(dir,'orbit','quantum.html'),'utf8');
        if(!circuit.includes('/orbit/assets/quantum-')||
           [...circuit.matchAll(/\/orbit\/assets\/([\w.-]+)/g)].some(([,file])=>!files.includes(file))||
           !['.mp3','.webp'].every((ext,i)=>files.filter(f=>f.startsWith(i?'arc':'phase')&&f.endsWith(ext)).length>=(i?8:3)))throw Error('Incomplete wormhole circuit');
        const required=[terrain,'planet-refinery-','planet-vapor-','renderer-','hull-'];
        if(!required.every(prefix=>files.some(file=>file.startsWith(prefix)))||
           !html.includes('/orbit/assets/planet-')||
           [...html.matchAll(/\/orbit\/assets\/([\w.-]+)/g)].some(([,file])=>!files.includes(file)))throw Error('Incomplete orbit package');
        const map=files.find(file=>file.startsWith(terrain));
        let hullTag='';
        if(process.env.VITE_ABYSS_HULL_V4!=='0'&&html.includes('name="abyss-world"')){
          // Keep the planetary package and the flight mesh generator on the
          // same commit without importing a different checkout at runtime.
          const source=await readFile(resolve('src','hull.js'));
          const key=createHash('sha256').update(source).digest('hex').slice(0,16);
          const path='assets/airframe-'+key+'.js';
          await writeFile(resolve(dir,path),source);
          hullTag='<meta name="abyss-airframe" content="/'+path+'">';
        }
        const racer=resolve(dir,'orbit','quantum.html');
        await writeFile(racer,circuit.replace('<title>',hullTag+'<title>'));
        await writeFile(entry,html.replace('</head>',hullTag+'<meta name="abyss-terrain" content="/orbit/assets/'+map+'"></head>'));
        await copyFile(resolve(orbit,'THREE-LICENSE.txt'),resolve(dir,'orbit','THREE-LICENSE.txt'));
      }
      // Home-screen install: manifest and app icons.
      const pwa=process.env.VITE_ABYSS_PWA==='1';
      const manifest=JSON.parse(await readFile(resolve('public','manifest.webmanifest'),'utf8'));
      if(pwa)Object.assign(manifest,{id:'/',orientation:'any',display:'standalone',
        description:'Pilot your ship, fight through space and recover cargo from Kestrel IX.'});
      await writeFile(resolve(dir,'manifest.webmanifest'),JSON.stringify(manifest));
      // Include a retirement worker on rollback so an existing install can
      // clear only this feature's old cache and release the scope.
      const worker=await readFile(resolve('src','abyss-worker.js'),'utf8');
      const version=pwa?createHash('sha256').update(worker).update(JSON.stringify(manifest))
        .update(await readFile(resolve(dir,'SheeTyGame.html')))
        .update(await readFile(resolve('public','icons','abyss-192.png'))).digest('hex').slice(0,20):'disabled';
      await writeFile(resolve(dir,'abyss-worker.js'),worker.replace('__ABYSS_SHELL_VERSION__',version));
      await cp(resolve('public','icons'), resolve(dir,'icons'), { recursive: true });
      await copyFile("node_modules/vite/LICENSE.md", resolve(dir, "VITE-LICENSE.txt"));
      await copyFile("node_modules/three/LICENSE", resolve(dir, "THREE-LICENSE.txt"));
    }
  }]
});
