import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, BookOpen, FileSearch, GitBranch, GitCompare, History, Layers, MessageSquareText, RotateCcw, ShieldCheck, Sparkles, TextQuote } from 'lucide-react'
import { categoryLabels } from '../domain/model'
import type { Citation, Decision } from '../domain/model'
import { canUndo, undoReply, visibleDecisions } from '../domain/review'
import type { Review } from '../domain/review'
import { questions } from '../domain/questions'
import { Findings, SourcePanel } from './Findings'
import type { Update } from './Findings'
import { Outputs } from './Outputs'
import { HistoryList, QuestionList, ReplyStudio, Scope } from './Decisions'
import { ReadinessMeter } from './Readiness'
import { Tour } from './Tour'
import { Changes } from './Changes'
import { Trust } from './Trust'
import { readiness } from '../domain/readiness'

const views = [{id:'review', name:'Review', icon:Layers},{id:'scope',name:'Scope intelligence',icon:GitBranch},{id:'questions',name:'Client questions',icon:MessageSquareText},{id:'changes',name:'Client changes',icon:GitCompare},{id:'trust',name:'Trust & evidence',icon:ShieldCheck},{id:'history',name:'History',icon:History}] as const
export function Workspace({ state, update, edit, notify }: { state:Review; update:Update; edit:()=>void; notify:(s:string)=>void }) {
  const [view,setView]=useState<typeof views[number]['id']>('review')
  const [panel,setPanel]=useState('findings')
  const [selectedId,setSelectedId]=useState('')
  const [evidence,setEvidence]=useState<Citation>()
  const [pick,setPick]=useState(0)
  const [replyId,setReplyId]=useState('')
  const holder=useRef<HTMLDivElement>(null)
  const all=visibleDecisions(state), selected=all.find(d=>d.id===selectedId)
  const currentEvidence=selected?.citations.find(c=>c.sourceId===evidence?.sourceId && c.start===evidence.start && c.end===evidence.end) ?? selected?.citations[0]
  const reply=all.find(d=>d.id===replyId)
  const ai=state.analysis.ai
  const score=readiness(state)
  const lastReply=[...state.history].reverse().find(h=>canUndo(state,h))
  const [showUpdate,setShowUpdate]=useState(false)
  const [tour,setTour]=useState(false)
  useEffect(()=>{
    const mark=holder.current?.querySelector('.source-sheet mark')
    const box=holder.current?.querySelector('.source-sheet')
    if (mark instanceof HTMLElement && box instanceof HTMLElement && box.clientHeight) {
      const b=box.getBoundingClientRect(), m=mark.getBoundingClientRect()
      if (m.top < b.top || m.bottom > b.bottom) box.scrollTop += m.top-b.top-box.clientHeight/3
    }
  },[pick,panel,currentEvidence])
  function select(d:Decision,c?:Citation) {
    setSelectedId(d.id);setEvidence(c);setPick(p=>p+1)
    if(view!=='review') {setView('review');setPanel('findings')}
  }
  function notice(message:string) {notify(message);setShowUpdate(true)}
  function preview(d:Decision,c?:Citation) {setSelectedId(d.id);setEvidence(c??d.citations[0]);setPick(p=>p+1)}
  function hoverSync(d:Decision) {if(panel!=='findings') return;preview(d,d.citations[0])}
  return <main id="main" className="workspace shell"><a className="breadcrumb" href="#dashboard"><ArrowLeft size={13}/>Dashboard</a>
    <div className="workspace-head"><div><div className="eyebrow accent"><span className="line"/> Project workspace</div><h1 className="workspace-title">{state.analysis.input.name.trim()||'Untitled project'}</h1></div>
      <div className="workspace-meta"><span className="live-dot"/> In this tab <span className="meta-divider"/> {categoryLabels[state.analysis.category]}</div></div>
    <div className="workspace-status"><div className="telemetry-bar">{ai && ai.state === 'assisted' ? <span className="telemetry ai"><span className="pulse"/>Hybrid Deterministic + Bounded AI Review</span> : <span className="telemetry"><span className="pulse"/>Deterministic Rule Engine Active • Zero-Hallucination Guardrail</span>}</div><ReadinessMeter readiness={score}/><button type="button" className="button secondary small tour-launch" onClick={()=>setTour(true)}><Sparkles size={14}/>Tour</button></div>
    <nav className="workspace-tabs" aria-label="Workspace views">{views.map(v=><button aria-current={view===v.id?'page':undefined} key={v.id} onClick={()=>setView(v.id)}><v.icon size={15}/>{v.name}{v.id==='questions'&&<span>{questions(all).length}</span>}</button>)}</nav>
    {ai && <p className="review-notice" role="status">{ai.state === 'assisted'
      ? (ai.provider === 'gemini' ? 'Google Gemini' : 'Groq') + ' · ' + ai.model + ' · ' + ai.suggestions + (ai.suggestions === 1 ? ' suggestion' : ' suggestions') + ' for review.'
        + (ai.rejected ? ' ' + ai.rejected + ' failed local evidence or classification checks.' : '')
      : ai.reason === 'redaction' ? 'Possible private information was found. The providers received no request. Showing local analysis.'
        : ai.reason === 'capacity' ? 'AI capacity is limited right now. Showing local analysis.'
          : 'AI is temporarily unavailable. Showing local analysis.'}</p>}
    {showUpdate && lastReply && <div className="update-banner"><span>{lastReply.title}</span><button className="text-action" onClick={()=>{update(s=>undoReply(s,lastReply.seq));notify('Client reply undone. Previous wording restored.')}}><RotateCcw size={14}/>Undo</button></div>}
    {view==='review' ? <><nav className="panel-switch" aria-label="Review panels">{[{id:'source',l:'Source',icon:TextQuote},{id:'findings',l:'Findings',icon:FileSearch},{id:'output',l:'Output',icon:BookOpen}].map(v=><button key={v.id} aria-pressed={panel===v.id} onClick={()=>setPanel(v.id)}><v.icon size={14}/>{v.l}</button>)}</nav>
      <div className={'workspace-grid show-'+panel} ref={holder}><SourcePanel key={pick} state={state} selected={selected} citation={currentEvidence} edit={edit} focus={()=>{setPanel('findings')}}/>
        <Findings state={state} update={update} selected={selected} select={select} sync={hoverSync} openReply={d=>setReplyId(d.id)}/>
        <Outputs state={state} update={update} select={(d,c)=>{select(d,c);setPanel('source')}} notify={notify}/></div></>:
      view==='scope'?<Scope state={state} select={select} openReply={d=>setReplyId(d.id)}/>:view==='questions'?<QuestionList state={state} update={update} openReply={d=>setReplyId(d.id)} notify={notify}/>:view==='changes'?<Changes state={state} update={update} notify={notify}/>:view==='trust'?<Trust state={state} notify={notify}/>:<HistoryList state={state} update={update} notify={notify}/>}
    {tour && <Tour close={()=>setTour(false)} go={(v,p)=>{setView(v);if(p)setPanel(p)}}/>}
    {reply && <ReplyStudio state={state} target={reply} update={update} close={()=>setReplyId('')} notify={notice}/>}</main>
}
