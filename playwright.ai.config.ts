import { defineConfig } from '@playwright/test'
import base from './playwright.config'

export default defineConfig({
  ...base,
  testIgnore: [],
  testMatch: '**/ai.spec.ts',
  outputDir: 'test-results/ai',
  workers: 1,
  use: { ...base.use, baseURL: 'http://127.0.0.1:4181' },
  webServer: { command: 'node tests/fixtures/ai-server.ts', url: 'http://127.0.0.1:4181', reuseExistingServer: false },
})
