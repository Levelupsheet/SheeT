import { defineConfig } from 'vite';
import { copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { writeReleaseMedia } from './tools/release-media.mjs';

export default defineConfig({
  publicDir: false,
  build: { outDir: 'dist-guest', rollupOptions: { input: 'SheeTyGame.html' } },
  plugins: [{
    name: 'original-release-media',
    async writeBundle({ dir }) {
      await writeReleaseMedia(dir);
      await copyFile('node_modules/vite/LICENSE.md', join(dir, 'VITE-LICENSE.txt'));
    }
  }]
});
