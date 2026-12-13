import { useState } from 'react'
import { ArrowRight, Check, ChevronRight, Clock3, GitBranch, History, MessageSquareText, Pencil, RotateCcw, ScanLine } from 'lucide-react'
import { canEnterLaunch, citationLocation, citationText, MAX_REPLY_LENGTH, phaseLabels, statusLabels } from '../domain/model'
import type { Decision } from '../domain/model'
import { applyReply, previewReply } from '../domain/replies'
import type { ReplyPreview } from '../domain/replies'
import { canUndo, checkedValue, editQuestion, undoReply, visibleDecisions } from '../domain/review'
import type { Review } from '../domain/review'
import { exportQuestions, reviewedQuestions } from '../domain/output'
import type { QuestionFormat } from '../domain/output'
import { questionFor } from '../domain/questions'
import type { SelectEvidence, Update } from './Findings'
import { Badge, CopyButton, EmptyState, Modal } from './common'

export function ReplyStudio({ state, target, update, close, notify }: {state:Review; target:Decision; update:Update; close:()=>void; notify:(s:string)=>void}) {
  const [raw,setRaw]=useState('')
  const [preview,setPreview]=useState<ReplyPreview|null>(null)
  const [choice,setChoice]=useState<'keep'|'replace'>()
  const [agree,setAgree]=useState(false)
  const [error,setError]=useState('')
  const stale=preview && preview.revision!==state.history.length
  function build(){
    setError('');setAgree(false);setChoice(undefined)
    try {setPreview(previewReply(state,target.id,raw))}catch(e){setError(e instanceof Error?e.message:'The reply could not be reviewed.')}
  }
  function apply(){
    if (!preview) return
    if (applyReply(state,preview,choice,agree)===state) { setError('This review changed. Preview the reply again.');return }
    update(s=>applyReply(s,preview,choice,agree));notify('Client reply applied. Brief, checklist and questions updated.');close()
  }
  return <Modal title="Client reply studio" close={close}><div className="reply-topic"><MessageSquareText size={15}/>{target.label}</div>
    <label className="stack-label">Client reply<textarea autoFocus placeholder="Paste the client’s exact words…" value={raw} onChange={e=>{setRaw(e.target.value);setPreview(null);setError('')}}/></label>
    <div className="field-meta"><span>Linked to this decision</span><span>{raw.length} / {MAX_REPLY_LENGTH.toLocaleString()}</span></div>
    <button className="button secondary small" onClick={build}><ScanLine size={14}/>Preview change</button>
    {error && <p role="alert" className="error-text">{error}</p>}
    {preview && <div className="reply-preview"><div className="preview-head"><GitBranch size={16}/><h3>{preview.patches.length?'Proposed change':preview.unchanged?'Already recorded':'Decision stays open'}</h3></div><p>{preview.reason}</p>
      {!!preview.patches.length && <div className="diff"><div><small>Before</small><p>{preview.before}</p></div><div><small>After</small><p>{preview.after}</p></div></div>}
      <div className="reply-quote"><small>Client reply</small><q>{raw}</q></div>
      {!!preview.gaps.length && <div className="reply-gaps"><small>Still to confirm</small>{preview.gaps.map(g=><p key={g}>{g}</p>)}</div>}
      {preview.manualIds.length>0 && <fieldset className="choice-box"><legend>Reviewer wording on affected lines</legend>{preview.manualIds.map(id=><p key={id}>{state.wording[id]}</p>)}
        <label><input type="radio" name="wording" checked={choice==='keep'} onChange={()=>setChoice('keep')}/> Keep my wording</label><label><input type="radio" name="wording" checked={choice==='replace'} onChange={()=>setChoice('replace')}/> Use the client update</label></fieldset>}
      {preview.conflict && !!preview.patches.length && <div className="choice-box"><small>Previous evidence</small>{target.citations.map(c=><p key={c.sourceId+c.start}>“{citationText(c,state.sources)}”</p>)}<label><input type="checkbox" checked={agree} onChange={e=>setAgree(e.target.checked)}/> Use this reply to resolve the previous instructions</label></div>}
      {stale && <p className="error-text">The review changed. Preview again before applying.</p>}
      {!!preview.patches.length && <button className="button primary" disabled={!!stale||!!preview.manualIds.length&&!choice||preview.conflict&&!agree} onClick={apply}><Check size={15}/>Apply change</button>}</div>}
    </Modal>
}
export function QuestionList({state,update,openReply,notify}: {state:Review;update:Update;openReply:(d:Decision)=>void;notify:(s:string)=>void}) {
  const ds=visibleDecisions(state), qs=reviewedQuestions(state)
  const [draft,setDraft]=useState<{id:string;original:string;text:string}|null>(null)
  const [format,setFormat]=useState<QuestionFormat>('plain')
  const duplicate=draft && qs.some(q=>q.id!==draft.id && q.text.trim().toLowerCase()===draft.text.trim().toLowerCase())
  return <section className="wide-panel"><div className="wide-head"><div><div className="eyebrow accent"><MessageSquareText size={14}/> Client follow-up</div><h2>Questions for the client</h2></div><div className="question-actions"><div className="segmented" role="group" aria-label="Question format"><button type="button" aria-pressed={format==='plain'} onClick={()=>setFormat('plain')}>Plain list</button><button type="button" aria-pressed={format==='email'} onClick={()=>setFormat('email')}>Formal email</button><button type="button" aria-pressed={format==='chat'} onClick={()=>setFormat('chat')}>WhatsApp / Slack</button></div><CopyButton label="Copy questions" value={exportQuestions(state,format)} notify={notify}/></div></div>
    {!qs.length && <EmptyState title="All reviewed decisions are settled"/>}
    {!!qs.length && <pre className="question-preview" aria-label="Question message preview">{exportQuestions(state,format)}</pre>}
    {qs.map((q,i)=>{
      const target=ds.find(d=>d.id===q.decisionId)
      return <article className="question-row" key={q.id}><span className="rank">{String(i+1).padStart(2,'0')}</span><div><small>{q.impact}{q.edited?' · Reviewer wording':''}</small><h3>{q.text}</h3><p>{q.reason}</p><div className="actions">
        {target && !(target.derived && target.kind === 'conflict') && <button className="text-action" onClick={()=>openReply(target)}>Record client reply <ArrowRight size={14}/></button>}
        <button className="text-action muted" onClick={()=>setDraft({id:q.id,original:q.original,text:q.text})}><Pencil size={12}/>Edit question</button>
      </div></div></article>
    })}
    {draft && <Modal title="Edit client question" close={()=>setDraft(null)}><form className="stack-form" onSubmit={e=>{
      e.preventDefault()
      if (!draft.text.trim() || duplicate) return
      update(s=>editQuestion(s,draft.id,draft.original,draft.text));setDraft(null);notify('Client question saved.')
    }}><label>Question for the client<textarea required value={draft.text} onChange={e=>setDraft({...draft,text:e.target.value})}/></label>
    {duplicate && <p role="alert" className="error-text">Another open question already uses this wording.</p>}
    <div className="actions"><button type="button" className="button secondary" onClick={()=>setDraft({...draft,text:draft.original})}>Use suggested wording</button><button className="button primary" disabled={!draft.text.trim()||!!duplicate}>Save question</button></div></form></Modal>}</section>
}
export function Scope({state,select,openReply}: {state:Review;select:SelectEvidence;openReply:(d:Decision)=>void}) {
  const ds=visibleDecisions(state)
  const groups: [string,Decision[]][] = [
    ['Confirmed launch work',ds.filter(canEnterLaunch)],
    ['Conflicting instructions',ds.filter(d=>d.kind==='conflict')],['Conditional work',ds.filter(d=>d.kind==='conditional')],
    ['Explicit exclusions',ds.filter(d=>d.kind==='exclusion')],['Future phases',ds.filter(d=>d.phase!=='launch')],
    ['Responsibilities',ds.filter(d=>['client','developer'].includes(d.kind))],
    ['Dependencies',ds.filter(d=>d.kind==='dependency' || d.relatedTopics?.length && d.kind !== 'conflict')],
    ['Open decisions',ds.filter(d=>d.status!=='confirmed')],
  ]
  return <section className="wide-panel"><div className="wide-head"><div><div className="eyebrow accent"><GitBranch size={14}/> Scope intelligence</div><h2>Scope boundaries</h2></div></div>
    <div className="scope-summary">{Object.entries(statusLabels).map(([s,l])=><div key={s}><span className={'signal '+s}/><strong>{ds.filter(d=>d.status===s).length}</strong><span>{l}</span></div>)}</div>
    {groups.map(([label,items])=><details className="scope-group" key={label} open={label==='Conflicting instructions' && !!items.length || undefined}><summary>{label}<span className="count">{items.length}</span></summary>{items.length ? items.map(d => {
      const clarification = label === 'Conflicting instructions' ? questionFor(d) : undefined
      return <div key={d.id}>
        <button className="scope-row" onClick={()=>select(d,d.citations[0])}><span><strong>{d.label}</strong><small>{phaseLabels[d.phase]} · {checkedValue(state,d)}</small></span><Badge status={d.status}/><ChevronRight size={15}/></button>
        {clarification && <div className="scope-evidence"><p>{clarification.reason}</p><p><strong>{clarification.text}</strong></p>
          {d.citations.map(c=><button className="quote-link" key={c.sourceId+c.start+':'+c.end} onClick={()=>select(d,c)}><span>“{citationText(c,state.sources)}”<small>{citationLocation(c,state.sources)}</small></span><ChevronRight size={14}/></button>)}
          {d.derived
            ? <button className="text-action" onClick={()=>select(d,d.citations[0])}><ArrowRight size={14}/>Review the milestones</button>
            : <button className="text-action" onClick={()=>openReply(d)}><MessageSquareText size={14}/>Record a resolution</button>}
        </div>}
      </div>
    }) : <p className="hint">No matching findings in this request.</p>}</details>)}</section>
}
export function HistoryList({state,update,notify}: {state:Review;update:Update;notify:(s:string)=>void}) {
  return <section className="wide-panel"><div className="wide-head"><div><div className="eyebrow accent"><History size={14}/> Session record</div><h2>Change history</h2></div></div>
    {[...state.history].reverse().map(e=><article className="history-row" key={e.seq}><Clock3 size={16}/><div><small>Change {e.seq} · {e.type}</small><h3>{e.title}</h3>{e.sourceId&&<blockquote>{state.sources.find(s=>s.id===e.sourceId)?.text}</blockquote>}
      {e.change && <div className="diff"><div><small>Before</small><p>{e.change.before || 'Empty'}</p></div><div><small>After</small><p>{e.change.after || 'Empty'}</p></div></div>}
      {e.patches?.filter(p=>p.after).map(p=><p key={p.id}>{p.before?.value??'New decision'} → {p.after?.value}</p>)}
      {canUndo(state,e)&&<button className="text-action" onClick={()=>{update(s=>undoReply(s,e.seq));notify('Client reply undone. The previous decision is restored.')}}><RotateCcw size={14}/>Undo this reply</button>}
    </div></article>)}</section>
}
