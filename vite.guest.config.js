import { defineConfig } from 'vite';
import { cp, readdir, copyFile } from 'node:fs/promises';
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
        for(const file of await readdir(resolve(orbit,'assets'))){
          if(/^(?:hull-|renderer-|planet-)[\w-]+\.(?:js|css|glb|webp)$/.test(file))await cp(resolve(orbit,'assets',file),resolve(dir,'orbit','assets',file));
        }
        await copyFile(resolve(orbit,'THREE-LICENSE.txt'),resolve(dir,'orbit','THREE-LICENSE.txt'));
      }
      // Home-screen install: manifest and app icons.
      await copyFile(resolve('public','manifest.webmanifest'), resolve(dir,'manifest.webmanifest'));
      await cp(resolve('public','icons'), resolve(dir,'icons'), { recursive: true });
      await copyFile("node_modules/vite/LICENSE.md", resolve(dir, "VITE-LICENSE.txt"));
      await copyFile("node_modules/three/LICENSE", resolve(dir, "THREE-LICENSE.txt"));
    }
  }]
});
