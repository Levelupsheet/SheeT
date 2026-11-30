import { defineConfig } from 'vite';
import { cp } from 'node:fs/promises';
import { resolve } from 'node:path';

export default defineConfig({
  publicDir: false,
  build: { outDir: 'dist-guest', rollupOptions: { input: 'SheeTyGame.html' } },
  plugins: [{
    name: 'original-game-assets',
    async writeBundle({ dir }) {
      for (const folder of ['Sprites', 'Levels', 'Sounds']) {
        await cp(resolve('public', folder), resolve(dir, folder), { recursive: true });
      }
    }
  }]
});
