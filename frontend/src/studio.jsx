import React,{useRef,useState} from 'react'
import Markdown from 'react-markdown'
import {ArrowLeft,ArrowRight,BookOpen,ChartColumn,Download,Paperclip,Printer,X,Copy,ExternalLink,RotateCcw} from 'lucide-react'
import {studyModes,studio,settings,maxSource,maxFileBytes,binaryTypes} from '../../shared/studio.js'
import {Dashboard,Quiz,Cards,Viva,MindMap} from './activities.jsx'
import {api} from './api.js'
import {readDocument} from './pages.jsx'
import {ExportBar} from './exportbar.jsx'
import {clip} from './exporters.js'

const imageTypes=binaryTypes.slice(1).join(',')
const dataURL=file=>'data:'+file.mimeType+';base64,'+file.data
export async function readSource(file){
  if(/\.(txt|md|markdown)$/i.test(file.name))return readDocument(file)
  if(!binaryTypes.includes(file.type))throw Error('Choose a PDF, TXT, MD, PNG, JPG or WebP file.')
  if(!file.size||file.size>maxFileBytes)throw Error('Choose a non-empty file up to 6 MB.')
  const name=file.name.slice(0,160)
  const data=await new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result.split(',')[1])
    reader.onerror=()=>reject(Error('Cannot read this file.'))
    reader.readAsDataURL(file)
  })
  return {name,attachment:{name,data,mimeType:file.type},text:''}
}
export function withSource(prev,key,source){
  const next={...prev,[key+'Source']:source}
  for(const id of key==='study'?studyModes:[key]){
    next[id]={options:prev[id]?.options,prompt:prev[id]?.prompt}
  }
  return next
}
const tabs=['Chat','Summarize','Quiz','Cards','Viva','Map','Outline']
const actions={ask:'Ask about source',condense:'Summarize',practice:'Create quiz',flash:'Make cards',viva:'Prepare viva',mind:'Build map',assignment:'Create outline',analyze:'Analyze image',draw:'Generate image',resume:'Review resume',sql:'Write query',convert:'Convert code',translate:'Translate',web:'Search the web'}
const hints={
  ask:['Your question','How does the author support their main point?'],
  resume:['Target role (optional)','Junior software developer'],
  translate:['Translate into','e.g. Bengali, Hindi or English'],
  analyze:['Question (optional)','Explain the diagram step by step.'],
  draw:['Image description','A cutaway illustration of the water cycle in a mountain valley'],
  web:['Search question','Which space missions launched this month?']
}
const samples={sql:'List the three highest scoring students per subject from marks(student_id, subject, score).',
  convert:'def square(n):\n    return n * n',translate:'The first rain of the season arrived before sunrise.',
  resume:'Paste your resume here. Remove personal details first.'}
const interactive={practice:Quiz,flash:Cards,viva:Viva,mind:MindMap}
function OutputText({text}){
  return <div className="prose"><Markdown skipHtml components={{img:()=>null,a:({href,children})=><a href={href} target="_blank" rel="noopener noreferrer">{children}</a>}}>{text}</Markdown></div>
}
function Sources({links,html}){
  return <section className="sl-links"><h3>Sources</h3>
    {links.map(({url,title})=><a key={url} href={url} rel="noopener noreferrer" target="_blank">{title} <ExternalLink size={13}/></a>)}
    {html&&<iframe title="Google Search suggestions" sandbox="allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" srcDoc={html}/>}
  </section>
}
export function Studio({id,lab,setLab,open,session,busy,run,signIn}){
  const [error,fail]=useState(''),[copied,copy]=useState(false),[reading,read]=useState(false)
  const input=useRef(),output=useRef()
  const [name,description,category]=studio[id]
  const study=studyModes.includes(id), key=study?'study':id
  const visual=category==='Visual', draw=id==='draw', web=id==='web', pay=draw||web
  const {attachment,text='',name:filename}=lab[key+'Source']||{}
  const {options={},prompt='',confirm=false,result,round={}}=lab[id]||{}
  const content=result?.studio, Activity=interactive[id]
  const blocked=busy||reading
  const change=props=>setLab(old=>({...old,[id]:{...old[id],...props}}))
  const patch=round=>change({round})
  const source=s=>{fail('');copy(false);setLab(old=>withSource(old,key,s))}
  async function pick(file){
    if(!file)return
    read(true)
    try{
      const s=await readSource(file)
      if(visual&&!s.attachment?.mimeType.startsWith('image/'))throw Error('Please choose a PNG, JPG or WebP image.')
      source(s)
    }catch(e){fail(e.message)}finally{read(false)}
  }
  async function submit(e){
    e.preventDefault()
    if(blocked||!ready)return
    fail('');copy(false)
    try{
      const data=await run({action:id,text,attachment,prompt,options,confirm,conversationId:id==='ask'?result?.chat.id:undefined})
      change({result:data,round:{},confirm:false,...(id==='ask'?{prompt:''}:{})})
      requestAnimationFrame(()=>(id==='ask'&&document.getElementById('sl-latest')||output.current)?.scrollIntoView({block:'start'}))
      if(id==='ask')setTimeout(()=>{const box=document.getElementById('sl-prompt');if(box){box.style.height='auto';box.focus({preventScroll:true})}},100)
    }catch(err){fail(err.message)}
  }
  async function grade(question,answer){
    fail('')
    try{
      const data=await run({action:'feedback',text,attachment,prompt:'Question\n'+question.slice(0,950)+'\nStudent answer\n'+answer})
      return data.studio.activity
    }catch(e){fail(e.message)}
  }
  async function finish(score,total,extra={}){
    patch({...round,...extra,done:true,score,total})
    const topic=(filename||text.trim()||name).replace(/\s+/g,' ').slice(0,100)
    try{await api('/study','POST',{activity:id,score,total,topic})}
    catch(e){fail('Your score could not be saved. '+e.message)}
    // Missed quiz questions and flashcards go into the spaced-repetition review queue.
    const review=(extra.review||(extra.missed||[]).map(c=>({activity:'flash',front:clip(c.front,1200),back:clip(c.back,1500)}))).slice(0,50)
    if(review.length)try{
      await api('/review/items','POST',{topic,items:review})
      patch({...round,...extra,done:true,score,total,queued:review.length})
      window.dispatchEvent(new Event('askai:review'))
    }catch(e){fail('Missed items could not be added to your review queue. '+e.message)}
  }
  const ready=(pay||id==='translate'||id==='ask'?prompt.trim():true)&&
    (pay||text.trim()||attachment)&&(!pay||confirm)&&(!draw||session.images)&&session.mode==='gemini'
  const studyFile=attachment?.mimeType.startsWith('image/')
  // In the document chat, Enter sends and Shift+Enter adds a new line, like any chat app.
  const chatKey=e=>{
    if(id==='ask'&&e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){
      e.preventDefault()
      e.currentTarget.form.requestSubmit()
    }
  }
  const grow=el=>{el.style.height='auto';el.style.height=Math.min(el.scrollHeight,160)+'px'}
  const chatting=id==='ask'&&result
  // Ctrl+V or drag-and-drop of a file anywhere on the page works like the Upload button.
  const takeFile=e=>{
    const file=(e.clipboardData||e.dataTransfer)?.files?.[0]
    if(!file)return
    e.preventDefault()
    if(!blocked)pick(file)
  }
  return <section className="page-width tool-page sl-page" onPaste={takeFile} onDrop={takeFile} onDragOver={e=>e.preventDefault()}>
    <div className="sl-row no-print">
      <button className="back-link" disabled={blocked} onClick={()=>open('tools')}><ArrowLeft size={15}/> All tools</button>
      {study&&<button className="soft-button" disabled={blocked} onClick={()=>open('progress')}><ChartColumn size={16}/> Dashboard</button>}
      {id==='progress'&&<button className="soft-button" onClick={()=>open('ask')}><BookOpen size={16}/> Study studio</button>}
    </div>
    <h1>{name.split(' ').slice(0,-1).join(' ')} <em>{name.split(' ').at(-1)}</em></h1>
    <p className="page-lead">{description}</p>
    {id==='progress'?<Dashboard open={open}/>:<>
      {study&&<nav className="sl-tabs no-print" aria-label="Use the same source">
        {studyModes.map((k,i)=><button disabled={blocked} key={k} aria-current={id===k?'page':undefined} onClick={()=>open(k)}>{tabs[i]}</button>)}
      </nav>}
      <form id="sl-form" className="panel form no-print" onSubmit={submit}>
        {!web&&<>
          <div className="sl-row">
            <label htmlFor={visual?'sl-file':'sl-text'}>{visual?draw?'Reference image (optional)':'Image':study?'Shared study material':id==='convert'?'Source code':id==='resume'?'Resume':id==='sql'?'Query requirements':'Original text'}</label>
            <input hidden type="file" id="sl-file" disabled={blocked} ref={input} accept={visual?imageTypes:'.txt,.md,.markdown,'+binaryTypes.join(',')} onChange={e=>{pick(e.target.files[0]);e.target.value=''}}/>
            <button type="button" className="soft-button" disabled={blocked} onClick={()=>input.current.click()}><Paperclip size={15}/>{reading?'Reading...':filename?'Replace':'Upload'}</button>
          </div>
          {filename&&<div className="sl-file">{studyFile&&<img alt="" src={dataURL(attachment)}/>}<b>{filename}</b>
            <button type="button" disabled={blocked} aria-label="Remove file" onClick={()=>source({})}><X size={18}/></button></div>}
          {!visual&&!attachment&&<textarea id="sl-text" rows={id==='convert'?7:4} className={id==='convert'?'code-input':''} maxLength={maxSource} placeholder={samples[id]||'Enter a topic, paste notes or upload a file.'} disabled={blocked} value={text} onChange={e=>source({text:e.target.value})}/>}
          <small className="sl-hint">{visual?'PNG, JPG or WebP up to 6 MB.':'PDF or image up to 6 MB. TXT or MD up to 24,000 characters.'} {study&&'Changing the source clears active study rounds.'}</small>
        </>}
        {hints[id]&&!chatting&&<><label htmlFor="sl-prompt">{hints[id][0]}</label>
          <textarea id="sl-prompt" rows={draw?4:2} maxLength={4000} placeholder={hints[id][1]} value={prompt} disabled={blocked} onChange={e=>change({prompt:e.target.value})}
            onKeyDown={chatKey}/>
          {id==='ask'&&<small className="sl-hint">Press Enter to send, Shift+Enter for a new line.</small>}</>}
        {settings[id]&&<div className="sl-choices">{Object.entries(settings[id]).map(([k,values])=><label key={k}>
          {k==='count'?(id==='flash'?'Cards':'Questions'):k==='ratio'?'Aspect ratio':k==='language'?'Convert to':k[0].toUpperCase()+k.slice(1)}
          <select value={options[k]||values[0]} disabled={blocked} onChange={e=>change({options:{...options,[k]:e.target.value}})}>
            {values.map(v=><option key={v}>{v}</option>)}</select></label>)}</div>}
        {draw&&!session.images?<p className="sl-notice">Image generation is off. The owner can enable it in Render with ENABLE_IMAGE_GENERATION=true after checking Gemini billing and model access.</p>:
          pay&&<label className="sl-confirm"><input type="checkbox" checked={confirm} disabled={blocked} onChange={e=>change({confirm:e.target.checked})}/> I understand this {web?'Google Search':'image'} request may incur API charges.</label>}
        {session.mode!=='gemini'&&<div className="sl-notice">This tool needs a signed-in Gemini session. <button type="button" onClick={()=>session.connected?signIn():open('settings','Connection')}>{session.connected?'Sign in':'Connect Gemini'}</button></div>}
        <small className="sl-hint">Submitting sends your input to Gemini. Text and file names appear in chat history. The app keeps PDF and image uploads in this tab for reuse. Use sample data.</small>
        <div className="sl-row">
          {!chatting&&<button className="primary" disabled={blocked||!ready}>{busy?'Working...':draw&&result?'Regenerate':actions[id]} <ArrowRight size={16}/></button>}
          {id==='ask'&&result&&<button type="button" className="soft-button" disabled={blocked} onClick={()=>change({result:null})}><RotateCcw size={14}/> New discussion</button>}
          {id==='analyze'&&attachment&&<button type="button" className="soft-button" disabled={blocked} onClick={()=>{setLab(old=>withSource(old,'study',{attachment,name:filename}));open('ask')}}>Use in study studio</button>}
        </div>
      </form>
      {error&&<p role="alert" className="error">{error}</p>}
      {content&&<article className="panel sl-output" ref={output} key={result.chat.id}>
        <div className="sl-row no-print">
          <span className="sl-caption">Gemini</span>
          {content.image?<a className="primary" href={dataURL(content.image)} download={'AskAI.'+content.image.mimeType.split('/')[1]}><Download size={15}/> Download</a>:
          (!Activity||round.done||id==='mind')&&<div className="sl-row">
            {id!=='viva'&&<button className="soft-button" onClick={async()=>{try{await navigator.clipboard.writeText(content.text);copy(true)}catch{fail('Clipboard unavailable. Select the text to copy.')}}}><Copy size={15}/>{copied?'Copied':'Copy'}</button>}
            <button className="soft-button" onClick={()=>window.print()}><Printer size={15}/> Save PDF</button></div>}
        </div>
        {content.activity&&(id==='practice'||id==='flash')&&<ExportBar kind={id} data={content.activity} topic={(filename||text.trim()||name).replace(/\s+/g,' ').slice(0,100)}/>}
        {Activity?<Activity data={content.activity} {...{round,patch,finish,grade,open,busy,fail}}/>:
          content.image?<><img className="sl-image" alt="Generated result" src={dataURL(content.image)}/><p className="sl-hint">Download before leaving. Generated images are excluded from history.</p></>:
          id==='ask'?<>{result.messages.filter(m=>m.speaker==='assistant').map((m,i,arr)=><section className="sl-review" key={i} id={i===arr.length-1?'sl-latest':undefined}>
            <b>{result.messages[i*2].content.split('\n\nSource material')[0].replace(/^Attachment: .+?\n\n/,'')}</b>
            <OutputText text={m.content}/></section>)}</>:
          <><OutputText text={web?content.text.split('\n\n### Sources\n')[0]:content.text}/>
            {content.links&&<Sources links={content.links} html={content.suggestions}/>}</>}
      </article>}
      {chatting&&<div className="sl-chatbar no-print">
        <div className="sl-chatbar-row">
          <textarea id="sl-prompt" form="sl-form" rows={1} maxLength={4000} aria-label="Your follow-up question" placeholder="Ask a follow-up..." value={prompt} disabled={blocked}
            onChange={e=>{change({prompt:e.target.value});grow(e.target)}} onKeyDown={chatKey}/>
          <button type="submit" form="sl-form" className="primary" aria-label="Send" disabled={blocked||!ready}><ArrowRight size={18}/></button>
        </div>
        <small className="sl-hint">Enter to send, Shift+Enter for a new line.</small>
      </div>}
    </>}
  </section>
}
