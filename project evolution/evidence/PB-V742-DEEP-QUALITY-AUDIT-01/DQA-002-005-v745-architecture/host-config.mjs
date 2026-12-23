import {defineConfig} from '../repo/server/Frontend/node_modules/vite/dist/node/index.js';
import {resolve} from 'node:path';import {fileURLToPath} from 'node:url';
const base=fileURLToPath(new URL('.',import.meta.url));
export default defineConfig({root:resolve(base,'host-src'),base:'/dqa-host-assets/',build:{outDir:resolve(base,'host-out'),emptyOutDir:true,target:'esnext',minify:false,chunkSizeWarningLimit:20000}});
