import { useState } from 'react'
import { ChevronDown, Download, Play, ShieldCheck } from 'lucide-react'
import { auditFindings, buildAuditExport, evidenceLabels, runBrowserEvaluation } from '../domain/audit'
import type { AuditSummary, EvaluationSummary, FindingVerification } from '../domain/audit'
import type { Review } from '../domain/review'
import { statusLabels } from '../domain/model'

function EvidencePill({ status }: { status: FindingVerification['evidence'] }) {
  return <span className={'evidence-pill ' + status}>{evidenceLabels[status]}</span>
}

function SummaryCard({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return <div className={'trust-card ' + (tone ?? '')}><strong>{value}</strong><span>{label}</span></div>
}

export function Trust({ state, notify }: { state: Review; notify: (s: string) => void }) {
  const [open, setOpen] = useState('')
  const [evaluation, setEvaluation] = useState<EvaluationSummary | null>(null)
  const [evalError, setEvalError] = useState('')
  const [exportError, setExportError] = useState('')
  const report = auditFindings(state)
  const summary: AuditSummary = report.summary

  function runEvaluation() {
    setEvalError('')
    try {
      setEvaluation(runBrowserEvaluation())
    } catch (e) {
      setEvaluation(null)
      setEvalError(e instanceof Error ? e.message : 'The evaluation could not run in this browser.')
    }
  }

  function downloadJson() {
    setExportError('')
    try {
      const payload = JSON.stringify(buildAuditExport(state, evaluation ?? undefined), null, 2)
      const blob = new Blob([payload], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      const slug = (state.analysis.input.name.trim() || 'project').toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-|-$/gu, '')
      link.download = 'briefready-audit-' + (slug || 'project') + '.json'
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      notify('Audit JSON downloaded.')
    } catch {
      setExportError('The audit file could not be created in this browser.')
    }
  }

  return <section className="wide-panel trust-panel" aria-label="Trust and evidence">
    <div className="wide-head"><div><div className="eyebrow accent"><ShieldCheck size={14}/> TrustGuard</div><h2>Evidence and verification</h2></div>
      <div className="trust-actions"><button type="button" className="button secondary small" onClick={downloadJson}><Download size={14}/>Download audit JSON</button></div></div>
    <p className="hint">Every number below is calculated from this review. A quote that exists is checked, but it is not treated as proof of the interpretation. Unclear wording stays flagged.</p>
    {exportError && <p role="alert" className="error-text">{exportError}</p>}

    <div className="trust-summary" aria-label="Evidence summary">
      <SummaryCard label="Findings" value={summary.total} />
      <SummaryCard label="Supported" value={summary.supported} tone="supported" />
      <SummaryCard label="Partially supported" value={summary.partial} tone="partial" />
      <SummaryCard label="Unsupported" value={summary.unsupported} tone="unsupported" />
      <SummaryCard label="Conflicting" value={summary.conflicting} tone="conflicting" />
      <SummaryCard label="Missing evidence" value={summary.missing} tone="missing" />
      <SummaryCard label="Open blockers" value={summary.openBlockers} />
    </div>

    <h3 className="trust-heading">Finding verification <span className="count">{report.items.length}</span></h3>
    <div className="trust-list">
      {!report.items.length && <p className="hint">No findings yet. Analyse a request first.</p>}
      {report.items.map(item => {
        const expanded = open === item.id
        return <article className={'trust-row ' + (expanded ? 'open' : '')} key={item.id}>
          <button type="button" className="trust-toggle" aria-expanded={expanded} aria-label={'Inspect evidence for ' + item.label} onClick={() => setOpen(expanded ? '' : item.id)}>
            <span className="trust-row-main"><span className="trust-label">{item.label}</span>
              <EvidencePill status={item.evidence}/><span className="hint">{statusLabels[item.status]} · {item.origin}</span></span>
            <ChevronDown size={15}/>
          </button>
          {expanded && <div className="trust-detail">
            <p className="trust-value">{item.value}</p>
            <ul className="trust-reasons">{item.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
            {item.checks.length > 0 && <ul className="trust-checks">{item.checks.map(check => <li key={check}>{check}</li>)}</ul>}
            {item.citations.length > 0 ? item.citations.map((citation, index) => <div className={'trust-citation ' + (citation.valid ? 'valid' : 'invalid')} key={citation.sourceId + ':' + citation.start + ':' + citation.end}>
              <small>Quote {index + 1} · {citation.valid ? 'valid citation' : 'invalid citation'} · offset {citation.start}–{citation.end}{citation.location ? ' · ' + citation.location : ''}</small>
              <p>{citation.quote ? '“' + citation.quote + '”' : 'No quote could be read for this citation.'}</p>
              <p className="hint">{citation.reason}</p>
            </div>) : <p className="hint">No source quote is attached to this finding.</p>}
          </div>}
        </article>
      })}
    </div>

    <div className="trust-eval">
      <div className="trust-eval-head"><div><h3 className="trust-heading">Evaluation runner <span className="count">20 cases</span></h3>
        <p className="hint">Runs the same 20 regression cases as <code>npm run evaluate</code> in this browser. These are engineering labels from the project dataset, not an independent or universal accuracy measure.</p></div>
        <button type="button" className="button primary small" onClick={runEvaluation}><Play size={14}/>Run 20-case evaluation</button></div>
      {evalError && <p role="alert" className="error-text">{evalError}</p>}
      {evaluation && <div className="eval-result" role="status">
        <div className="trust-summary">
          <SummaryCard label="Cases executed" value={evaluation.cases} />
          <SummaryCard label="Passed" value={evaluation.passed} tone="supported" />
          <SummaryCard label="Failed" value={evaluation.failed} tone={evaluation.failed ? 'unsupported' : undefined} />
          <SummaryCard label="Invalid citations" value={evaluation.invalidCitations} tone={evaluation.invalidCitations ? 'unsupported' : undefined} />
          <SummaryCard label="Unsupported launch items" value={evaluation.unsupportedLaunch} tone={evaluation.unsupportedLaunch ? 'unsupported' : undefined} />
          <SummaryCard label="Blockers in top three" value={evaluation.blockersInTopThree} tone="supported" />
        </div>
        <table className="trust-table">
          <thead><tr><th>Case</th><th>Result</th><th>Expected launch items</th><th>Actual launch items</th><th>Citations</th><th>Detail</th></tr></thead>
          <tbody>{evaluation.results.map(result => <tr key={result.id}>
            <td><b>{result.id}</b></td>
            <td><span className={'evidence-pill ' + (result.pass ? 'supported' : 'unsupported')}>{result.pass ? 'Pass' : 'Fail'}</span></td>
            <td>{result.expected.launch.join(', ') || 'None'}</td>
            <td>{result.actual.launch.join(', ') || 'None'}</td>
            <td>{result.citations.exact} / {result.citations.total}{result.citations.invalid ? ' · ' + result.citations.invalid + ' invalid' : ''}</td>
            <td>{result.explanation}</td>
          </tr>)}</tbody>
        </table>
        <p className="hint">Executed {new Date(evaluation.executedAt).toLocaleString()} · {evaluation.passed} of {evaluation.cases} cases passed.</p>
      </div>}
    </div>
  </section>
}
