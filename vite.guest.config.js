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
      // Home-screen install: manifest and app icons.
      await copyFile(resolve('public','manifest.webmanifest'), resolve(dir,'manifest.webmanifest'));
      await cp(resolve('public','icons'), resolve(dir,'icons'), { recursive: true });
      await copyFile("node_modules/vite/LICENSE.md", resolve(dir, "VITE-LICENSE.txt"));
      await copyFile("node_modules/three/LICENSE", resolve(dir, "THREE-LICENSE.txt"));
    }
  }]
});
