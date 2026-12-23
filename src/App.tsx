import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight, BookOpen, ChevronRight, CircleCheck, ClipboardList, Download, FileText, FlaskConical, LayoutDashboard, LockKeyhole, Monitor, Plus, Settings2, ShieldCheck, Trash2, Wifi, WifiOff } from 'lucide-react'
import { analyse } from './domain/analyse'
import type { Analysis, ProjectInput } from './domain/model'
import { emptyProject, pottery } from './domain/sample'
import { startReview, visibleDecisions } from './domain/review'
import type { Review } from './domain/review'
import { checklist } from './domain/output'
import { Brand, Modal } from './ui/common'
import { Landing } from './ui/Landing'
import { Intake } from './ui/Intake'
import { Workspace } from './ui/Workspace'
import { canInstall, connectionState, initInstallPrompt, isStandalone, promptInstall, registerServiceWorker, subscribeInstall, verifyOfflineReady } from './pwa'
import type { CacheStatus, ConnectionState } from './pwa'

declare const __BRIEFREADY_AI__: boolean

const routes = ['home', 'dashboard', 'new', 'review', 'privacy'] as const
type Route = typeof routes[number]
function currentRoute(): Route {
  const value = location.hash.slice(1)
  return routes.find(route => route === value) ?? 'home'
}

function Dashboard({ state, example }: { state: Review | null; example: () => void }) {
  return <main id="main" className="shell single-page"><div className="eyebrow accent"><span className="line" /> Your workspace</div><div className="dash-heading"><h1 className="page-title">Brief dashboard.</h1><a className="button primary" href="#new"><Plus size={15} />New brief</a></div><p className="page-intro">Open the project you’re reviewing in this browser tab.</p>
    {state ? <a href="#review" className="project-card"><span className="paper-icon"><FileText size={22} /></span><div><small>Current project</small><h2>{state.analysis.input.name.trim() || 'Untitled project'}</h2><p>{checklist(state).length} launch items · {visibleDecisions(state).filter(d => d.status !== 'confirmed').length} open decisions</p></div><ChevronRight size={18} /></a> :
      <div className="dashboard-empty"><span className="paper-icon"><ClipboardList size={22} /></span><h2>Your first brief starts here.</h2><p>Bring a client message, or explore a worked pottery workshop request.</p><div className="actions"><a className="button primary" href="#new">Create a brief <ArrowRight size={15} /></a><button className="button secondary" onClick={example}><FlaskConical size={15} />Open pottery example</button></div></div>}</main>
}

interface PwaInfo {
  connection: ConnectionState
  offlineReady: CacheStatus
  swError: string
  standalone: boolean
  canInstallApp: boolean
  installNote: string
  onInstall: () => void
}

function Privacy({ clear, reduce, setReduce, pwa }: { clear: () => void; reduce: boolean; setReduce: (s: boolean) => void; pwa: PwaInfo }) {
  const connectionText = pwa.connection === 'checking' ? 'Checking connection…' : pwa.connection === 'offline' ? 'Offline' : 'Online'
  return <main id="main" className="shell single-page"><div className="eyebrow accent"><span className="line" /> Settings</div><h1 className="page-title">Privacy &amp; preferences.</h1><div className="privacy-settings">
    <section><ShieldCheck /><div><h2>Local analysis and session privacy</h2><p>Local analysis happens in your browser. Requests, replies and edits live in memory in this tab. Reloading or clearing the session removes them. Copy anything you want to keep first.</p></div></section>
    {__BRIEFREADY_AI__ && <section><LockKeyhole /><div><h2>Optional AI assistance</h2><p>If you choose AI and approve a redacted request, its text is sent to this server and the disclosed providers. Client replies and subsequent edits stay in your tab. Clearing a session removes the local copy. The providers handle transmitted text under their own terms. AI assistance needs an internet connection; local analysis works offline.</p></div></section>}
    <section><LockKeyhole /><div><h2>Data and permissions</h2><p>The app loads its own static files and fonts. It has no account, analytics or project database. Copy sends the selected output to your device clipboard only when you choose it.</p></div></section>
    <section><Download /><div><h2>Offline use and installation</h2>
      <p>Connection: <strong>{connectionText}</strong>. {pwa.offlineReady.ready ? 'Offline ready: ' + pwa.offlineReady.cached + ' app files are verified in the on-device cache. The app shell and local analysis reopen without internet.' : pwa.connection === 'offline' ? 'Offline mode is not ready yet. Reconnect once so the app files can be cached.' : 'Offline mode is being checked. The app files must be verified in the cache before offline use is offered.'}</p>
      <p className="hint">Only static app files are cached. Client requests, replies and edits are never stored in the cache or in any database. AI assistance needs an internet connection and is never available offline.</p>
      {pwa.swError && <p role="alert" className="error-text">{pwa.swError}</p>}
      {pwa.standalone ? <p className="hint">BriefReady is running as an installed app.</p>
        : pwa.canInstallApp ? <button className="button secondary small" onClick={pwa.onInstall}><Download size={14} />Install app</button>
          : <p className="hint">To install, open the browser menu and choose “Install app” or “Add to Home Screen”. Installation is optional.</p>}
      {pwa.installNote && <p role="status" className="hint">{pwa.installNote}</p>}
    </div></section>
    <section><Monitor /><div><h2>Motion</h2><p>System reduced-motion preferences are always respected. You can also reduce motion for this tab.</p><label className="inline-check"><input type="checkbox" checked={reduce} onChange={e => setReduce(e.target.checked)} />Reduce motion in this tab</label></div></section>
    <section><Trash2 /><div><h2>Clear session</h2><p>Remove the current input, project review and reply history from this tab.</p><button className="button secondary small" onClick={clear}>Clear session</button></div></section></div></main>
}

export default function App() {
  const [route, setRoute] = useState<Route>(currentRoute)
  const [draft, setDraft] = useState<ProjectInput>({ ...emptyProject })
  const [state, setState] = useState<Review | null>(null)
  const [confirm, setConfirm] = useState<'example' | 'clear' | null>(null)
  const [reduce, setReduce] = useState(false)
  const [toast, setToast] = useState('')
  const [instance, setInstance] = useState(0)
  const [connection, setConnection] = useState<ConnectionState>('checking')
  const [offlineReady, setOfflineReady] = useState<CacheStatus>({ ready: false, cached: 0, missing: [], cache: '' })
  const [swError, setSwError] = useState('')
  const [canInstallApp, setCanInstallApp] = useState(false)
  const [standalone, setStandalone] = useState(false)
  const [installNote, setInstallNote] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const navigate = () => { setRoute(currentRoute()); window.scrollTo({ top: 0, behavior: 'instant' }) }
    window.addEventListener('hashchange', navigate)
    return () => {
      window.removeEventListener('hashchange', navigate)
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])
  useEffect(() => { document.documentElement.dataset.motion = reduce ? 'reduce' : 'system' }, [reduce])
  useEffect(() => {
    const names = { home: 'Project briefs with evidence', dashboard: 'Dashboard', new: 'New brief', review: 'Review workspace', privacy: 'Privacy & settings' }
    document.title = 'BriefReady · ' + names[route]
    const main = document.getElementById('main')
    if (main) { main.tabIndex = -1; main.focus({ preventScroll: true }) }
  }, [route])
  useEffect(() => {
    let active = true
    const updateConnection = () => setConnection(connectionState())
    window.addEventListener('online', updateConnection)
    window.addEventListener('offline', updateConnection)
    // Start in the explicit "Checking connection" state, then report the real state.
    const initial = setTimeout(updateConnection, 200)
    setStandalone(isStandalone())
    const stopPrompt = initInstallPrompt()
    const unsubscribe = subscribeInstall(() => { if (active) setCanInstallApp(canInstall()) })
    setCanInstallApp(canInstall())
    async function setupOffline() {
      if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
      const result = await registerServiceWorker()
      if (!active) return
      if (!result.ok) { setSwError(result.error ?? 'Offline mode is unavailable in this browser.'); return }
      setSwError('')
      const status = await verifyOfflineReady()
      if (active) setOfflineReady(status)
    }
    void setupOffline()
    return () => {
      active = false
      clearTimeout(initial)
      stopPrompt()
      unsubscribe()
      window.removeEventListener('online', updateConnection)
      window.removeEventListener('offline', updateConnection)
    }
  }, [])
  const notify = useCallback((s: string) => { setToast(s); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setToast(''), 4000) }, [])
  const update = useCallback((change: (s: Review) => Review) => setState(s => s ? change(s) : s), [])
  function completed(a: Analysis) { setState(startReview(a)); setDraft({ ...a.input }); setInstance(i => i + 1); location.hash = 'review'; notify('Review ready.') }
  function loadExample() { setConfirm(null); completed(analyse({ ...pottery })) }
  function example() { if (state || draft.text || draft.name) setConfirm('example'); else loadExample() }
  async function install() {
    const accepted = await promptInstall()
    setCanInstallApp(canInstall())
    setStandalone(isStandalone())
    setInstallNote(accepted ? 'BriefReady was installed.' : 'Installation was cancelled. You can install later from the browser menu.')
  }
  const connectionLabel = connection === 'checking' ? 'Checking' : connection === 'offline' ? 'Offline' : 'Online'
  const statusTitle = offlineReady.ready
    ? 'App shell verified in cache (' + offlineReady.cached + ' files). AI assistance needs an internet connection.'
    : connection === 'offline' ? 'Offline mode is not ready yet. Reconnect once to cache the app.' : 'Offline cache is being checked.'
  const nav = [{ route: 'dashboard', name: 'Dashboard', icon: LayoutDashboard }, ...(state ? [{ route: 'review', name: 'Current brief', icon: BookOpen }] : []), { route: 'privacy', name: 'Settings', icon: Settings2 }]
  return <><a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main')?.focus() }}>Skip to content</a>
    <header className="topbar"><div className="shell topbar-inner"><Brand /><nav aria-label="Main navigation">{nav.map(item => <a key={item.route} className="nav-link" aria-label={item.name} aria-current={route === item.route ? 'page' : undefined} href={'#' + item.route}><item.icon size={15} /><span>{item.name}</span></a>)}
      <span className={'pwa-status ' + connection + (offlineReady.ready ? ' ready' : '')} role="status" aria-live="polite" title={statusTitle}>
        {connection === 'offline' ? <WifiOff size={13} aria-hidden="true" /> : <Wifi size={13} aria-hidden="true" />}
        <span className="pwa-status-text">{connectionLabel}</span>{offlineReady.ready && <span className="pwa-ready-label"> · Offline ready</span>}
      </span>
      <a className="button nav-cta" href="#new">New brief <ArrowUpRight size={14} /></a></nav></div></header>
    {route === 'home' ? <Landing openExample={example} /> : route === 'new' ? <Intake input={draft} setInput={setDraft} onDone={completed} hasReview={!!state} /> : route === 'privacy' ? <Privacy clear={() => setConfirm('clear')} reduce={reduce} setReduce={setReduce} pwa={{ connection, offlineReady, swError, standalone, canInstallApp, installNote, onInstall: install }} /> : route === 'review' && state ? <Workspace key={instance} state={state} update={update} notify={notify} edit={() => { setDraft({ ...state.analysis.input }); location.hash = 'new' }} /> : <Dashboard state={state} example={example} />}
    {confirm && <Modal title={confirm === 'clear' ? 'Clear this session?' : 'Open the pottery example?'} close={() => setConfirm(null)}><p>This will replace the current input, review and edits in this tab. Copy any work you want to keep.</p><div className="actions"><button className="button secondary" onClick={() => setConfirm(null)}>Cancel</button><button className="button primary" onClick={() => { if (confirm === 'example') loadExample(); else { setState(null); setDraft({ ...emptyProject }); setConfirm(null); location.hash = 'dashboard'; notify('Session cleared.') } }}>{confirm === 'clear' ? 'Clear session' : 'Open example'}</button></div></Modal>}
    <div className={'toast ' + (toast ? 'visible' : '')} role="status" aria-live="polite" aria-atomic="true">{toast && <><CircleCheck size={16} />{toast}</>}</div>
  </>
}
