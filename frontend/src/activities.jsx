import React,{useEffect,useRef,useState} from 'react'
import {Check, ChevronDown, ChevronRight, RotateCcw, Clock3, ArrowRight, GraduationCap, Layers3, Mic, Printer} from 'lucide-react'
import { VoiceButton } from './components.jsx'
import { api } from './api.js'
import { studio } from '../../shared/studio.js'
import { quizCard } from './exporters.js'

export function Dashboard({open}){
  const [rows,set]=useState(null),[error,fail]=useState('')
  useEffect(()=>{let mounted=true;api('/study').then(v=>{if(mounted)set(v)}).catch(e=>{if(mounted)fail(e.message)})
    return ()=>{mounted=false}},[])
  if(error)return <p role="alert" className="error">{error}</p>
  if(!rows)return <p role="status">Loading results…</p>
  const pct=r=>Math.round(r.score*100/r.total)
  return <>
    <div className="stat-cards">
      {['practice','flash','viva'].map((id,index)=>{
        const data=rows.filter(x=>x.activity===id)
        const Icon=[GraduationCap,Layers3,Mic][index]
        return <button className="panel" key={id} onClick={()=>open(id)}>
          <Icon size={21}/><strong>{data.length?Math.round(data.reduce((n,r)=>n+pct(r),0)/data.length)+'%':'—'}</strong>
          <span>{['Quiz accuracy','Cards recalled','Viva marks'][index]} · {data.length} sessions</span></button>
      })}
    </div>
    {!rows.length?<div className="panel"><h2>Start a study session</h2>
      <p className="page-lead">Finish a quiz, flashcard deck or viva to see your scores here.</p>
      <button className="primary" onClick={()=>open('practice')}>Take a quiz <ArrowRight size={16}/></button></div>:
    <div className="panel"><div className="sl-row"><h2>Recent results</h2>
      <button className="soft-button" onClick={()=>window.print()}><Printer size={15}/> Save PDF</button></div>
      <p className="sl-hint">Averages use your latest 100 sessions. Flashcards are self-rated.</p>
      {rows.map(r=><div key={r.id} className="sl-record">
        <div><strong>{r.topic}</strong><small>{studio[r.activity]?.[0]} · {new Date(Number(r.created_at)).toLocaleDateString()}</small></div>
        <progress value={r.score} max={r.total} aria-label={r.topic}/><b>{r.score}/{r.total} · {pct(r)}%</b>
      </div>)}</div>}
    </>
}

function Finished({round,open,reset}){
  return <div className="sl-score">
    <span className="sl-caption">{round.timeUp?'Time is up':'Session complete'}</span>
    <h2>{round.score} / {round.total} <span> · {Math.round(round.score/round.total*100)}%</span></h2>
    {round.queued>0&&<p className="sl-hint no-print">{round.queued} missed {round.queued===1?'item was':'items were'} added to your <button type="button" className="link-button" onClick={()=>open('review')}>Review queue</button> for spaced repetition.</p>}
    <div className="sl-row no-print"><button className="primary" onClick={reset}><RotateCcw size={15}/> Try again</button>
    <button className="soft-button" onClick={()=>open('progress')}>View dashboard</button></div>
  </div>
}

export function Quiz({data,round,patch,finish,open}){
  const qs=data.questions, ans=round.answers||{},i=round.index||0,q=qs[i]
  const [now,setNow]=useState(Date.now)
  const finished=useRef(false)
  const started=Boolean(round.start)
  const seconds=round.deadline ? Math.max(0,Math.ceil((round.deadline-now)/1000)) : 0
  function submit(timeUp=false){
    if(finished.current || round.done)return
    finished.current=true
    const review=qs.filter((v,n)=>ans[n]!==v.answer).map(v=>({activity:'practice',...quizCard(v)}))
    finish(qs.filter((v,n)=>ans[n]===v.answer).length,qs.length,{timeUp,review})
  }
  useEffect(()=>{
    if(!started||round.done||!round.deadline)return
    const tick=()=>setNow(Date.now())
    tick()
    const timer=setInterval(tick,500)
    return ()=>clearInterval(timer)
  },[started,round.deadline,round.done])
  useEffect(()=>{if(started&&round.deadline&&seconds===0&&!round.done)submit(true)},[started,seconds,round.done])
  if(!started)return <div className="sl-score">
    <h2>{qs.length} questions ready</h2>
    <p>Choose one answer per question. Review the explanations after you finish.</p>
    <div className="sl-row">
      <button className="primary" onClick={()=>patch({start:true,deadline:Date.now()+qs.length*60000})}><Clock3 size={16}/> Start · {qs.length} min</button>
      <button className="soft-button" onClick={()=>patch({start:true})}>Start untimed</button>
    </div></div>
  if(round.done)return <>
    <Finished round={round} open={open} reset={()=>{finished.current=false;patch({})}}/>
    {qs.map((x,j)=><div className="sl-review" key={j}><b>{j+1}. {x.question}</b>
      <p>{ans[j]===x.answer?'Correct':'Your answer — '+(x.options[ans[j]]||'Skipped')}</p>
      <strong>{'ABCD'[x.answer]}. {x.options[x.answer]}</strong><p>{x.explanation}</p></div>)}
    </>
  return <>
    <div className="sl-row"><span className="sl-caption">Question {i+1} of {qs.length}</span>
    {round.deadline?<b><Clock3 size={15}/> {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</b>:<span>Untimed</span>}</div>
    <progress value={Object.keys(ans).length} max={qs.length} aria-label="Answered questions"/>
    <h3>{q.question}</h3>
    <div className="sl-answers">{q.options.map((s,n)=><button className={ans[i]===n?'picked':''} key={n}
      aria-pressed={ans[i]===n} onClick={()=>patch({...round,answers:{...ans,[i]:n}})}>
      <b>{'ABCD'[n]}</b><span>{s}</span>{ans[i]===n&&<Check size={17}/>}</button>)}</div>
    <div className="sl-row"><button className="soft-button" disabled={!i} onClick={()=>patch({...round,index:i-1})}>Previous</button>
      <span className="sl-hint">{Object.keys(ans).length} answered</span>
      {i<qs.length-1?<button className="primary" onClick={()=>patch({...round,index:i+1})}>Next <ChevronRight size={16}/></button>:
      <button className="primary" onClick={()=>submit()}>Finish quiz</button>}</div>
  </>
}

export function Cards({data,round,patch,finish,open}){
  const cards=data.cards,deck=round.deck||cards,i=round.index||0
  if(round.done)return <>
    <Finished round={round} open={open} reset={()=>patch({})}/>
    {!!round.missed?.length&&<button className="soft-button" onClick={()=>patch({deck:round.missed})}>Review {round.missed.length} missed cards</button>}
    {deck.map((x,j)=><div className="sl-review" key={j}><b>{x.front}</b><p>{x.back}</p></div>)}
  </>
  function rate(ok){
    const missed=[...(round.missed||[]),...(ok?[]:[deck[i]])]
    if(i+1===deck.length)return finish(deck.length-missed.length,deck.length,{missed})
    patch({...round,missed,index:i+1,back:false})
  }
  return <>
    <div className="sl-row"><span className="sl-caption">Card {i+1} of {deck.length}</span><span>{i-(round.missed||[]).length} recalled</span></div>
    <button className="sl-card" onClick={()=>patch({...round,back:!round.back})}>
      <small>{round.back?'Answer':'Question'}</small><b>{round.back?deck[i].back:deck[i].front}</b><small>Tap to flip</small>
    </button>
    <div className="sl-row"><button disabled={!round.back} className="soft-button" onClick={()=>rate(false)}>Review later</button>
      <button disabled={!round.back} className="primary" onClick={()=>rate(true)}><Check size={16}/> I knew it</button></div>
  </>
}

export function Viva({data,round,patch,finish,grade,open,busy,fail}){
  const i=round.index||0,qs=data.questions, reviews=round.reviews||[], current=reviews[i]
  if(round.done)return <><Finished round={round} open={open} reset={()=>patch({})}/>
    {reviews.map((r,n)=><div key={n} className="sl-review"><b>{qs[n]} · {r.score}/10</b><p>{r.answer}</p><p>{r.feedback}</p><p>{r.example}</p></div>)}</>
  const check=async()=>{
    const result=await grade(qs[i],round.answer)
    if(result)patch({...round,reviews:[...reviews,{...result,answer:round.answer}]})
  }
  return <div className="form">
    <span className="sl-caption">Viva · Question {i+1} of {qs.length}</span>
    <h3>{qs[i]}</h3>
    {current?<><p>{current.answer}</p><div className="sl-review"><strong>Practice score · {current.score}/10</strong>
      <p>{current.feedback}</p><b>Sample answer</b><p>{current.example}</p></div>
      <button className="primary" onClick={()=>i+1===qs.length?finish(reviews.reduce((n,r)=>n+r.score,0),10*qs.length):patch({...round,index:i+1,answer:''})}>
        {i+1===qs.length?'See results':'Next question'} <ArrowRight size={16}/></button></>:
      <><textarea aria-label="Your viva answer" rows={4} maxLength={3000} disabled={busy} value={round.answer||''}
         placeholder="Type your answer or use the microphone" onChange={e=>patch({...round,answer:e.target.value})}/>
       <div className="sl-row">
         <VoiceButton disabled={busy} onError={fail} onText={s=>patch({...round,answer:((round.answer||'')+' '+s).trim().slice(0,3000)})}/>
         <button className="primary" disabled={busy||!round.answer?.trim()} onClick={check}>{busy?'Reviewing…':'Get feedback'}</button>
       </div><small>Each answer uses one additional Gemini request. Scores are for practice.</small></>}
  </div>
}
export function MindMap({data}){
  const [collapsed,set]=useState([])
  return <div className="sl-map">
    <div className="sl-root">{data.topic}</div>
    <div className="sl-branches">{data.branches.map((b,i)=>
      <div key={i} className="sl-branch">
        <button aria-expanded={!collapsed.includes(i)} onClick={()=>set(old=>old.includes(i)?old.filter(n=>n!==i):[...old,i])}>
          {b.title}<ChevronDown size={16}/></button>
        <ul hidden={collapsed.includes(i)}>{b.ideas.map((s,j)=><li key={j}>{s}</li>)}</ul>
      </div>)}</div>
    <button className="soft-button no-print" onClick={()=>set(collapsed.length?[]:data.branches.map((_,i)=>i))}>
      {collapsed.length?'Expand all':'Collapse all'}</button>
  </div>
}
