import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Play, X, Copy, Download, Monitor, Tablet, Smartphone, Maximize2, Minimize2,
  Code2, Terminal, ChevronDown, RotateCcw, Check, Eye, Square, AlertCircle
} from 'lucide-react'
import { previewDocument } from '../../shared/preview.js'
import './preview.css'

const devices = [
  { width: 1200, label: 'Desktop', icon: Monitor },
  { width: 768, label: 'Tablet', icon: Tablet },
  { width: 390, label: 'Mobile', icon: Smartphone },
]

function Runner({ html, report, width, height, scale }) {
  const frame = useRef(null)
  const callback = useRef(report)
  callback.current = report
  useLayoutEffect(() => {
    let port, joined = false, lines = 0
    const timeout = setTimeout(() => callback.current('error','Preview took too long. Stop it and check your code.'),10000)
    function connect(event) {
      if (joined || event.source !== frame.current?.contentWindow ||
          event.origin !== 'null' || event.data !== 'askai-preview-ready') return
      joined = true
      const channel = new MessageChannel()
      port = channel.port1
      port.onmessage = ({ data }) => {
        if (data?.level === 'ready') {
          clearTimeout(timeout)
          callback.current('ready')
        } else if (++lines <= 101 && typeof data?.message === 'string' &&
              ['log','info','warn','error','debug'].includes(data.level)) {
          callback.current(data.level, data.message.slice(0, 1600))
        }
      }
      // Sandboxed frames have an opaque origin. Only the matching child receives this port.
      event.source.postMessage(html, '*', [channel.port2])
    }
    window.addEventListener('message',connect)
    return () => {
      clearTimeout(timeout)
      window.removeEventListener('message',connect)
      port?.close()
    }
  },[html])
  return <iframe title="Code Sandbox Output" ref={frame} src="/api/code-preview"
    referrerPolicy="no-referrer" sandbox="allow-scripts"
    style={{width, height, transform:scale===1?'none':'scale('+scale+')'}} />
}

function PreviewWindow({source, code, change, close, demo}) {
  const dialog = useRef(null), viewport = useRef(null), editor = useRef(null)
  const [run,setRun] = useState({id:1,html:code})
  const [mode,setMode] = useState('result')
  const [deviceWidth,setWidth] = useState(0)
  const [size,setSize] = useState({width:0,height:0})
  const [full,setFull] = useState(false)
  const [lines,setLines] = useState([])
  const [showConsole,toggleConsole] = useState(false)
  const [copied,setCopied] = useState(false)
  const [state,setState] = useState('Loading')
  const dirty = run.html !== code
  const width = deviceWidth || size.width || 390
  const scale = Math.min(1, size.width/width) || 1
  const height = Math.max(100,Math.floor(size.height/scale))
  const errors = lines.filter(line=>line.level==='error').length
  useLayoutEffect(()=>{
    const el = dialog.current
    el.showModal()
    const observer = new ResizeObserver(([entry]) => {
      const {width,height} = entry.contentRect
      if(width && height) setSize({width:Math.floor(width),height:Math.floor(height)})
    })
    observer.observe(viewport.current)
    return ()=>{observer.disconnect();el.close()}
  },[])
  useEffect(()=>{
    if(!copied)return
    const timer=setTimeout(()=>setCopied(false),1800)
    return ()=>clearTimeout(timer)
  },[copied])
  function report(level,message){
    if(level==='ready'){setState('Ready');return}
    setLines(old=>[...old,{level,message}].slice(-101))
    if(level==='error' || level==='warn' || (level==='log' && run.html.includes('<div id="app"></div>'))) toggleConsole(true)
  }
  function start(){
    if(!code.trim())return
    setLines([]);toggleConsole(false);setMode('result');setState('Loading')
    setRun(old=>({id:old.id+1,html:code}))
  }
  async function copy(){
    try{await navigator.clipboard.writeText(code);setCopied(true)}
    catch{
      setMode('edit')
      requestAnimationFrame(()=>{editor.current.focus();editor.current.select()})
      report('warn','Clipboard unavailable. Press Ctrl+C or Cmd+C to copy the selected code.')
    }
  }
  function download(){
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([code],{type:'text/html;charset=utf-8'}))
    link.download = 'AskAI-preview.html'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1500)
  }
  function shortcut(e){
    if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();start()}
  }
  return createPortal(<dialog className={'preview-window'+(full?' preview-full':'')}
    aria-label="Live Code Preview" ref={dialog} onKeyDown={shortcut}
    onCancel={e=>{e.preventDefault();close()}}>
    <header className="preview-head">
      <h2><Code2 size={19}/> Live Preview</h2>
      <span className="preview-status" role="status">{run.html===null?'Stopped':dirty?'Edited':errors?'Check console':state}</span>
      <div className="preview-actions">
        {run.html!==null&&<button title="Stop preview" aria-label="Stop preview" onClick={()=>setRun({...run,html:null})}><Square size={15}/></button>}
        <button className="preview-run" onClick={start} disabled={!code.trim()} title="Ctrl or Cmd + Enter"><Play size={14}/> Run</button>
        <button onClick={()=>setFull(!full)} aria-label={full?'Exit full screen':'Full screen'} title={full?'Exit full screen':'Full screen'}>
          {full?<Minimize2 size={17}/>:<Maximize2 size={17}/>}</button>
        <button onClick={close} title="Close preview" aria-label="Close preview"><X size={20}/></button>
      </div>
    </header>
    <div className="preview-tabs">
      <button aria-pressed={mode==='edit'} onClick={()=>setMode('edit')}><Code2 size={16}/> Editor</button>
      <button aria-pressed={mode==='result'} onClick={()=>setMode('result')}><Eye size={16}/> Output</button>
    </div>
    <div className="preview-panes" data-tab={mode}>
      <section className="preview-source">
        <div className="preview-tools">
          <strong>index.html</strong>
          <button disabled={code===source} title="Reset to original" aria-label="Reset to original" onClick={()=>change(source)}><RotateCcw size={15}/></button>
          <button onClick={copy} aria-label="Copy code" title="Copy code">{copied?<Check size={16}/>:<Copy size={16}/>} {copied?'Copied':'Copy'}</button>
          <button onClick={download} aria-label="Download HTML" title="Download HTML"><Download size={16}/> HTML</button>
        </div>
        <textarea ref={editor} spellCheck={false} autoComplete="off" autoCapitalize="off" aria-label="Edit preview code"
          value={code} onChange={e=>{change(e.target.value);setCopied(false)}}/>
        <small>{code.split('\n').length} lines &nbsp; / &nbsp; Edits stay in this view. Download to keep them.</small>
      </section>
      <section className="preview-result">
        <div className="preview-tools">
          <strong>{width} px</strong>
          <button aria-pressed={!deviceWidth} title="Fit to panel" onClick={()=>setWidth(0)}>Fit</button>
          {devices.map(({label,icon:Icon,width:w})=><button key={w} aria-label={label} title={label+' '+w+'px'}
            aria-pressed={deviceWidth===w} onClick={()=>setWidth(w)}><Icon size={16}/></button>)}
        </div>
        <div className="preview-viewport" ref={viewport}>
          {run.html===null?<button className="preview-resume" onClick={start}>Run preview</button>:
            <div className="preview-frame" style={{width:width*scale,height:height*scale}}>
              <Runner key={run.id} html={run.html} report={report} width={width} height={height} scale={scale}/>
            </div>}
        </div>
        <div className="preview-console">
          <button aria-expanded={showConsole} onClick={()=>toggleConsole(!showConsole)}>
            <Terminal size={15}/> Console ({lines.length})
            {errors>0&&<span><AlertCircle size={13}/>{errors}</span>}
            <ChevronDown size={15}/>
          </button>
          {showConsole&&<div role="log" aria-label="Console output">
            {lines.length===0?'Logs and errors appear here.':lines.map((line,i)=>
              <div key={i} data-level={line.level}><b>{line.level}</b> {line.message}</div>)}
          </div>}
        </div>
      </section>
    </div>
    <footer>{demo?'Built-in example. ':''}Use sample data only. External resources are restricted. Downloaded HTML runs outside the preview.</footer>
  </dialog>,document.body)
}

export function PreviewButton({source,demo=false}){
  const [open,setOpen]=useState(false)
  const [code,change]=useState(source)
  return <>
    <button className={'preview-launch'+(demo?' preview-example':'')} type="button"
      onClick={()=>setOpen(true)}><Play size={15}/>{demo?'Try calculator':'Live Preview'}</button>
    {open&&<PreviewWindow source={source} code={code} change={change} demo={demo} close={()=>setOpen(false)}/>}
  </>
}

export function CodeResult({markdown,language,local}){
  const source=useMemo(()=>language||local?previewDocument(markdown,language):null,[markdown,language,local])
  return source ? <div className="preview-entry"><PreviewButton key={source} source={source}/>
    <span>Run and edit this page in your browser. Use sample data only.</span></div> : null
}
