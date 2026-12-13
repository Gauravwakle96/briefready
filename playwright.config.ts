import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/browser',
  testIgnore: '**/ai.spec.ts',
  outputDir: 'test-results/static',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    channel: process.env.BRIEFREADY_BROWSER || 'chrome',
    baseURL: process.env.BRIEFREADY_BASE_URL || 'http://127.0.0.1:4178',
    trace: 'retain-on-first-failure',
  },
  webServer: process.env.BRIEFREADY_BASE_URL ? undefined : {
    command: 'npm run preview -- --host 127.0.0.1 --port 4178 --strictPort',
    url: 'http://127.0.0.1:4178',
    reuseExistingServer: !process.env.CI,
  },
})
