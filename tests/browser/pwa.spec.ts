import { test, expect } from '@playwright/test'

test('first online visit caches the app shell and reopens offline with a clear status', async ({ page, context }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('.pwa-status')).toContainText(/Online|Checking/, { timeout: 5000 })

  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(manifestHref).toBeTruthy()
  const manifest = await page.request.get(new URL(manifestHref!, page.url()).toString())
  expect(manifest.status()).toBe(200)
  const manifestJson = await manifest.json()
  expect(manifestJson.name).toContain('BriefReady')
  expect(manifestJson.display).toBe('standalone')
  expect(manifestJson.icons.length).toBeGreaterThanOrEqual(2)

  await page.waitForFunction(async () => {
    const registration = await navigator.serviceWorker.ready
    return Boolean(registration.active)
  })
  await expect(page.locator('.pwa-status')).toContainText('Offline ready', { timeout: 10000 })

  const cacheState = await page.evaluate(async () => {
    const names = await caches.keys()
    const cache = await caches.open(names[0])
    const keys = await cache.keys()
    return { names, urls: keys.map(request => new URL(request.url).pathname), hasSw: 'serviceWorker' in navigator }
  })
  expect(cacheState.hasSw).toBe(true)
  expect(cacheState.names).toHaveLength(1)
  expect(cacheState.names[0]).toMatch(/^briefready-shell-/)
  expect(cacheState.urls.some(url => url.endsWith('/index.html') || url === '/')).toBe(true)
  expect(cacheState.urls.some(url => url.includes('/assets/') && url.endsWith('.js'))).toBe(true)
  expect(cacheState.urls.some(url => url.includes('/assets/') && url.endsWith('.css'))).toBe(true)

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('.pwa-status')).toContainText('Offline', { timeout: 5000 })
  await expect(page.locator('.pwa-status')).toContainText('Offline ready')

  // Local analysis works while offline from the cached app shell.
  await page.getByRole('button', { name: 'Try the example' }).click()
  await expect(page.getByRole('heading', { name: 'Pottery workshop', level: 1 })).toBeVisible()
  await page.getByRole('navigation', { name: 'Workspace views' }).getByRole('button', { name: /Trust & evidence/ }).click()
  await page.getByRole('button', { name: 'Run 20-case evaluation' }).click()
  await expect(page.locator('.eval-result')).toContainText('20 of 20 cases passed')

  // A direct navigation while offline still gets the cached app shell.
  await page.goto('./index.html')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  await context.setOffline(false)
  await expect(page.locator('.pwa-status')).toContainText('Online', { timeout: 5000 })
})

test('service worker registration keeps one clean app cache across reloads', async ({ page }) => {
  await page.goto('./')
  await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.ready).active))
  await expect(page.locator('.pwa-status')).toContainText('Offline ready', { timeout: 10000 })
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const result = await page.evaluate(async () => {
    const names = await caches.keys()
    const controlled = Boolean(navigator.serviceWorker.controller)
    return { names, controlled }
  })
  expect(result.controlled).toBe(true)
  expect(result.names.filter(name => name.startsWith('briefready-shell-'))).toHaveLength(1)
})
