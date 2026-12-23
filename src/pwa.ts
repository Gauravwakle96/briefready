export type ConnectionState = 'checking' | 'online' | 'offline'

export interface CacheStatus {
  ready: boolean
  cached: number
  missing: string[]
  cache: string
}

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let installPrompt: InstallPromptEvent | null = null
const installListeners = new Set<() => void>()

export function initInstallPrompt() {
  if (typeof window === 'undefined') return () => undefined
  const handler = (event: Event) => {
    event.preventDefault()
    installPrompt = event as InstallPromptEvent
    installListeners.forEach(listener => listener())
  }
  const installed = () => {
    installPrompt = null
    installListeners.forEach(listener => listener())
  }
  window.addEventListener('beforeinstallprompt', handler)
  window.addEventListener('appinstalled', installed)
  return () => {
    window.removeEventListener('beforeinstallprompt', handler)
    window.removeEventListener('appinstalled', installed)
  }
}

export function subscribeInstall(listener: () => void) {
  installListeners.add(listener)
  return () => { installListeners.delete(listener) }
}

export function canInstall() {
  return installPrompt !== null
}

export function isStandalone() {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

export async function promptInstall() {
  const prompt = installPrompt
  if (!prompt) return false
  installPrompt = null
  await prompt.prompt()
  const choice = await prompt.userChoice
  installListeners.forEach(listener => listener())
  return choice.outcome === 'accepted'
}

export function connectionState(): ConnectionState {
  if (typeof navigator === 'undefined') return 'online'
  return navigator.onLine ? 'online' : 'offline'
}

export async function registerServiceWorker(): Promise<{ ok: boolean; error?: string }> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return { ok: false, error: 'This browser does not support offline mode. The app still works online.' }
  }
  try {
    await navigator.serviceWorker.register('./sw.js', { scope: './' })
    return { ok: true }
  } catch {
    return { ok: false, error: 'Offline mode could not start. Reload the page or check the browser settings.' }
  }
}

function requiredAssetPaths() {
  const paths = new Set<string>()
  const asset = (relative: string) => new URL(relative, document.baseURI).pathname
  for (const relative of ['./index.html', './manifest.webmanifest', './favicon.svg', './icons/icon-192.png', './icons/icon-512.png']) paths.add(asset(relative))
  for (const element of Array.from(document.querySelectorAll<HTMLScriptElement>('script[src]'))) paths.add(new URL(element.src, document.baseURI).pathname)
  for (const element of Array.from(document.querySelectorAll<HTMLLinkElement>('link[href]'))) {
    const relation = element.rel.toLowerCase()
    if (['stylesheet', 'manifest', 'icon', 'apple-touch-icon'].includes(relation)) paths.add(new URL(element.href, document.baseURI).pathname)
  }
  return [...paths]
}

/**
 * Reports offline readiness only after the essential app files are verified in
 * Cache Storage. A registered service worker alone is not proof.
 */
async function waitForController(timeout = 4000) {
  if (!('serviceWorker' in navigator)) return false
  if (navigator.serviceWorker.controller) return true
  return new Promise<boolean>(resolve => {
    const timer = setTimeout(() => { navigator.serviceWorker.removeEventListener('controllerchange', onChange); resolve(Boolean(navigator.serviceWorker.controller)) }, timeout)
    function onChange() {
      if (!navigator.serviceWorker.controller) return
      clearTimeout(timer)
      navigator.serviceWorker.removeEventListener('controllerchange', onChange)
      resolve(true)
    }
    navigator.serviceWorker.addEventListener('controllerchange', onChange)
  })
}

export async function verifyOfflineReady(): Promise<CacheStatus> {
  const required = requiredAssetPaths()
  const fallback: CacheStatus = { ready: false, cached: 0, missing: required, cache: '' }
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || typeof caches === 'undefined') return fallback
  try {
    // Offline reopening works only when this page is controlled by the worker,
    // so the page waits for that before it reports an offline-ready state.
    const controlled = await waitForController()
    if (!controlled) return fallback
    const registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>(resolve => setTimeout(() => resolve(null), 3000)),
    ])
    const worker = navigator.serviceWorker.controller ?? registration?.active
    if (worker) {
      const status = await new Promise<CacheStatus | null>(resolve => {
        const channel = new MessageChannel()
        const timer = setTimeout(() => resolve(null), 2500)
        channel.port1.onmessage = event => {
          clearTimeout(timer)
          const data = event.data as CacheStatus | undefined
          resolve(data && typeof data.ready === 'boolean' ? data : null)
        }
        worker.postMessage({ type: 'BRIEFREADY_CACHE_STATUS', required }, [channel.port2])
      })
      if (status) return status
    }
    const names = await caches.keys()
    const name = names.find(key => key.startsWith('briefready-shell-'))
    if (!name) return fallback
    const cache = await caches.open(name)
    const entries = (await cache.keys()).map(request => new URL(request.url).pathname)
    const missing = required.filter(path => !entries.some(entry => entry === path || entry.endsWith(path)))
    return { ready: entries.length > 0 && missing.length === 0, cached: entries.length, missing, cache: name }
  } catch {
    return fallback
  }
}
