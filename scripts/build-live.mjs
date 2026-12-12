import { build } from 'esbuild'
import { build as viteBuild } from 'vite'
await viteBuild({ configFile: 'frontend/vite.config.js', build: { outDir: '../live/web', emptyOutDir: true } })
await build({
  entryPoints: ['backend/live.js'], outfile: 'live/server.mjs', bundle: true,
  platform: 'node', target: 'node24', format: 'esm', legalComments: 'eof',
  banner: { js: "import {createRequire as askaiRequire} from 'node:module'; const require = askaiRequire(import.meta.url);" },
})
