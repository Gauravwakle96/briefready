import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { buildServiceWorker } from './src/pwa-sw'

export default defineConfig(({ mode }) => {
  const outDir = mode === 'ai' ? 'dist-ai' : 'dist'
  return {
    base: './',
    define: { __BRIEFREADY_AI__: mode === 'ai' },
    build: { outDir },
    plugins: [
      react(),
      {
        name: 'static-page-privacy',
        apply: 'build',
        transformIndexHtml: () => [{
          tag: 'meta',
          attrs: {
            'http-equiv': 'Content-Security-Policy',
            content: "default-src 'self'; script-src 'self'; worker-src 'self'; connect-src " + (mode === 'ai' ? "'self'" : "'none'") + "; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'",
          },
          injectTo: 'head-prepend',
        }],
      },
      {
        // Writes dist/sw.js from the actual build output so every hashed asset
        // is precached and the cache version changes with the files.
        name: 'briefready-service-worker',
        apply: 'build',
        closeBundle() {
          const files: string[] = []
          const walk = (directory: string) => {
            for (const entry of readdirSync(directory)) {
              const full = join(directory, entry)
              if (statSync(full).isDirectory()) walk(full)
              else {
                const path = relative(outDir, full).replace(/\\/gu, '/')
                // Cache only the app shell and its assets. Demo videos, PDFs and
                // evidence images stay out of the offline cache.
                const appFile = path === 'index.html' || path === 'manifest.webmanifest' || path === 'favicon.svg'
                  || path.startsWith('assets/') || path.startsWith('icons/')
                if (!appFile || path.endsWith('.map')) continue
                files.push('./' + path)
              }
            }
          }
          walk(outDir)
          writeFileSync(join(outDir, 'sw.js'), buildServiceWorker(files))
        },
      },
    ],
    test: { include: ['tests/**/*.test.ts'] },
  }
})
