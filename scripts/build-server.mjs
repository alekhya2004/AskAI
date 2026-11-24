import { build } from 'esbuild'

await build({
  entryPoints: ['backend/server.js'],
  outfile: 'dist/server.mjs',
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  banner: {
    js: "import {createRequire as askaiRequire} from 'node:module'; const require = askaiRequire(import.meta.url);",
  },
  legalComments: 'eof',
})
