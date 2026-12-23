import { useState } from 'react'
import { Check, CircleHelp, GitCompare, History, RotateCcw, ShieldAlert, X } from 'lucide-react'
import { acceptedCount, applyChanges, canApplyChanges, changeCategoryLabels, compareMessage, decideChange, impactAreaLabels, restoreVersion, versionSummary } from '../domain/changes'
import type { ChangeDecision, ChangeSet } from '../domain/changes'
import { MAX_REQUEST_LENGTH, phaseLabels } from '../domain/model'
import { visibleDecisions } from '../domain/review'
import type { Review } from '../domain/review'
import { checklist } from '../domain/output'
import { EmptyState, Modal } from './common'
import type { Update } from './Findings'

const decisionLabels: Record<ChangeDecision, string> = {
  pending: 'Not reviewed', accepted: 'Accept', rejected: 'Reject', clarify: 'Needs clarification',
}

function formatTime(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.valueOf()) ? value : date.toLocaleString()
}

export function Changes({ state, update, notify }: { state: Review; update: Update; notify: (s: string) => void }) {
  const [raw, setRaw] = useState('')
  const [set, setSet] = useState<ChangeSet | null>(null)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const all = visibleDecisions(state)
  const counts = {
    confirmed: all.filter(d => d.status === 'confirmed').length,
    unclear: all.filter(d => d.status === 'unclear').length,
    missing: all.filter(d => d.status === 'missing').length,
  }
  const accepted = set ? acceptedCount(set) : 0
  const decided = set ? set.changes.filter(change => change.decision !== 'pending').length : 0

  function compare() {
    setError('')
    try {
      setSet(compareMessage(state, raw))
    } catch (e) {
      setSet(null)
      setError(e instanceof Error ? e.message : 'The new message could not be compared.')
    }
  }

  function choose(id: string, decision: ChangeDecision) {
    setSet(current => current ? decideChange(current, id, decision) : current)
  }

  function apply() {
    if (!set || !canApplyChanges(state, set)) return
    const next = applyChanges(state, set)
    if (next === state) {
      setError('The review changed since this comparison. Compare the message again.')
      setConfirm(false)
      return
    }
    update(() => next)
    setConfirm(false)
    setSet(null)
    setRaw('')
    notify('Accepted changes applied. The previous approved brief was saved as a version.')
  }

  function restore(id: string, label: string) {
    update(s => restoreVersion(s, id))
    setSet(null)
    notify(label + ' restored. The earlier current version was saved as a version.')
  }

  return <section className="wide-panel changes-panel" aria-label="Client changes">
    <div className="wide-head"><div><div className="eyebrow accent"><GitCompare size={14}/> ScopeGuard</div><h2>Client change management</h2></div>
      <span className="hint">Compare a new client message with the approved brief. Nothing changes until you approve it.</span></div>
    <div className="changes-grid">
      <div className="card approved-panel">
        <h3>Approved brief</h3>
        <p className="change-version"><strong>Current version {state.versions.length + 1}</strong><span> · {checklist(state).length} launch items</span></p>
        <p className="small">{state.analysis.input.name.trim() || 'Untitled project'} · {counts.confirmed} confirmed · {counts.unclear} unclear · {counts.missing} missing</p>
        <p className="hint">Every accepted update first saves this version, so you can restore it later.</p>
      </div>
      <div className="compare-box">
        <label className="stack-label" htmlFor="change-message">New client message</label>
        <textarea id="change-message" maxLength={MAX_REQUEST_LENGTH} placeholder="Paste the client's follow-up message. For example: “Please add Google login and replace the contact form with a WhatsApp button.”" value={raw}
          onChange={e => { setRaw(e.target.value); setError(''); setSet(null) }}/>
        <div className="field-meta"><span>Quotes stay linked to the new message.</span><span>{raw.length.toLocaleString()} / 20,000</span></div>
        {error && <p role="alert" className="error-text">{error}</p>}
        <div className="actions"><button type="button" className="button primary small" onClick={compare} disabled={!raw.trim()}><GitCompare size={14}/>Compare changes</button>
          {set && <button type="button" className="button secondary small" onClick={() => { setSet(null); setError('') }}><X size={14}/>Clear result</button>}</div>
      </div>
    </div>

    {set && <div className="change-result">
      <div className="change-summary-row"><p role="status"><strong>{set.summary}</strong>{set.unchanged > 0 && <span className="hint"> · {set.unchanged} unchanged</span>}</p>
        <span className="hint">Old brief stays safe until approval.</span></div>
      {!set.changes.length && <EmptyState title="No changes found">This message repeats requirements already in the approved brief.</EmptyState>}
      {set.changes.map(change => <article className={'change-card change-' + change.category} key={change.id}>
        <div className="change-head"><span className={'change-cat ' + change.category}>{changeCategoryLabels[change.category]}</span><h3>{change.label}</h3><span className="hint">{phaseLabels[change.phase]}</span></div>
        <div className="diff"><div><small>Approved brief</small><p>{change.before ?? 'Not in the approved brief'}</p></div><div><small>Proposed</small><p>{change.after ?? 'Removed'}</p></div></div>
        {change.quote && <p className="change-quote">New message: “{change.quote.text}”{change.quote.location && <small>{change.quote.location}</small>}</p>}
        {change.beforeQuote && <p className="change-quote approved">Approved evidence: “{change.beforeQuote}”</p>}
        <p className="small">{change.explanation}</p>
        <ul className="impact-list">{change.impacts.map(impact => <li key={impact.area}><span className={'impact-level ' + impact.level.toLowerCase()}>{impact.level}</span><strong>{impactAreaLabels[impact.area]}</strong> {impact.note}</li>)}</ul>
        <div className="segmented change-decisions" role="group" aria-label={'Review decision for ' + change.label}>
          <button type="button" aria-pressed={change.decision === 'accepted'} aria-label={'Accept ' + change.label} onClick={() => choose(change.id, change.decision === 'accepted' ? 'pending' : 'accepted')}><Check size={13}/>Accept</button>
          <button type="button" aria-pressed={change.decision === 'rejected'} aria-label={'Reject ' + change.label} onClick={() => choose(change.id, change.decision === 'rejected' ? 'pending' : 'rejected')}><X size={13}/>Reject</button>
          <button type="button" aria-pressed={change.decision === 'clarify'} aria-label={'Needs clarification ' + change.label} onClick={() => choose(change.id, change.decision === 'clarify' ? 'pending' : 'clarify')}><CircleHelp size={13}/>Needs clarification</button>
        </div>
        <p className="hint">{change.decision === 'pending' ? 'Not reviewed yet. ' : decisionLabels[change.decision] + '. '}{change.decision === 'clarify' ? 'This change stays out of the brief; ask the client about it.' : change.decision === 'rejected' ? 'This change will be ignored.' : change.decision === 'accepted' ? 'This change applies after you confirm the update.' : ''}</p>
      </article>)}
      {!!set.changes.length && <div className="change-apply">
        <p className="small">{accepted} accepted · {decided} of {set.changes.length} reviewed. Only accepted changes update the approved brief.</p>
        <button type="button" className="button primary" disabled={accepted === 0 || !canApplyChanges(state, set)} onClick={() => setConfirm(true)}><ShieldAlert size={15}/>Review and apply {accepted || ''} accepted {accepted === 1 ? 'change' : 'changes'}</button>
      </div>}
    </div>}

    <div className="change-history">
      <div className="change-history-head"><History size={15}/><h3>Version history</h3><span className="count">{state.versions.length}</span></div>
      {!state.versions.length && <p className="hint">Version 1 is the current brief. When you apply accepted changes, this brief is saved here first.</p>}
      {[...state.versions].reverse().map(version => <div className="version-row" key={version.id}>
        <div><strong>{version.label}</strong><small>{formatTime(version.createdAt)} · {versionSummary(version)}</small></div>
        <button type="button" className="button secondary small" aria-label={'Restore ' + version.label} onClick={() => restore(version.id, version.label)}><RotateCcw size={13}/>Restore</button>
      </div>)}
    </div>

    {confirm && set && <Modal title="Update the approved brief?" close={() => setConfirm(false)}>
      <p>{accepted} accepted {accepted === 1 ? 'change' : 'changes'} will update the approved brief. {set.changes.length - accepted} other {set.changes.length - accepted === 1 ? 'change stays' : 'changes stay'} out of this update.</p>
      <p className="hint">The current approved brief is saved as a version first. You can restore it from Version history.</p>
      <div className="actions"><button type="button" className="button secondary" onClick={() => setConfirm(false)}>Cancel</button>
        <button type="button" className="button primary" onClick={apply}><Check size={15}/>Confirm and update brief</button></div>
    </Modal>}
  </section>
}
