import type { Plugin } from 'vite'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/** Вписывает в sw.js список файлов сборки и версию кэша. */
function swManifest(): Plugin {
  let files: string[] = []
  return {
    name: 'sw-manifest',
    apply: 'build',
    generateBundle(_, bundle) {
      files = Object.keys(bundle).filter(f => f.startsWith('assets/')).sort()
    },
    writeBundle({ dir = 'dist' }) {
      const path = join(dir, 'sw.js')
      const version = createHash('sha1').update(files.join()).digest('hex').slice(0, 10)
      const src = readFileSync(path, 'utf8')
        .replace("const VERSION = 'dev'", `const VERSION = '${version}'`)
        .replace('const ASSETS = []', `const ASSETS = ${JSON.stringify(files)}`)
      writeFileSync(path, src)
    },
  }
}

// base './' — сборка работает из любой подпапки (GitHub Pages: /<repo>/)
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), swManifest()],
  build: { target: ['es2020', 'safari14'], cssMinify: true },
})
