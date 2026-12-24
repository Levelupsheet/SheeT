// Builds only the effect kit's demo page (fx-demo.html). It is separate from vite.config.js and
// vite.guest.config.js so the game's own builds and their entry lists are left alone:
//   npx vite build --config fx-demo.vite.config.js --outDir <scratch folder outside the repository>
import {defineConfig} from 'vite';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const here=dirname(fileURLToPath(import.meta.url));
export default defineConfig({root:here,base:'./',publicDir:false,
 build:{target:'es2022',assetsInlineLimit:0,emptyOutDir:true,rollupOptions:{input:resolve(here,'fx-demo.html')}}});
