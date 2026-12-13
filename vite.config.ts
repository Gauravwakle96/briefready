import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => ({
  base: './',
  define: { __BRIEFREADY_AI__: mode === 'ai' },
  build: { outDir: mode === 'ai' ? 'dist-ai' : 'dist' },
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
  ],
  test: { include: ['tests/**/*.test.ts'] },
}))
