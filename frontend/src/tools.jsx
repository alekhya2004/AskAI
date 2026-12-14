import { PreviewButton } from './CodeSandbox.jsx'
import { calculator } from '../../shared/calculator.js'
import { previewLanguages, webPage } from '../../shared/preview.js'
import { studio } from '../../shared/studio.js'
import React from 'react'
import {
  ArrowLeft, ArrowRight, ArrowUpRight, BookOpenCheck, Braces, Bug, FileText,
  FileQuestion,Layers,Mic,Network,GraduationCap,ChartColumn,Image,Palette,Languages,Database,ScanText,Mail, MessageSquare, PencilLine, CodeXml,
} from 'lucide-react'
import { tools, toolDraft } from '../../shared/tools.js'

const icons = {
  ask:FileQuestion,condense:FileText,practice:BookOpenCheck,flash:Layers,viva:Mic,mind:Network,assignment:GraduationCap,
  progress:ChartColumn,analyze:Image,draw:Palette,convert:CodeXml,sql:Database,resume:ScanText,translate:Languages,
  chat: MessageSquare, 'code-generator': Braces,
  'code-explainer': CodeXml, 'bug-fixer': Bug, 'email-generator': Mail, 'text-rewriter': PencilLine,
}
const categories = { Study:'lavender',Visual:'peach',Developer: 'mint', Professional: 'peach', General: 'lavender' }
const directory = [
  ...tools,
  ...Object.entries(studio).map(([id,[name,description,category]])=>({id,name,description,category})),
  { id: 'chat', name: 'AI Chat', category: 'General', description: 'Ask a question and work through the answer in a conversation.' },
]

export function ToolsDirectory({ open }) {
  const [search,setSearch]=React.useState('')
  const query = search.trim().toLowerCase()
  const aliases = {condense:'notes summarizer summariser', practice:'quiz generator'}
  const visible = directory.filter(t => [t.name, t.category, t.description, aliases[t.id]].join(' ').toLowerCase().includes(query))
  return (
    <section className="page-width tool-page directory-page">
      <header className="directory-heading">
        <div>
          <h1>AI <em>tools</em></h1>
          <p className="page-lead">One AI. Endless Possibilities.</p>
        </div>
        <img src="/aster.png" alt="" width="80" height="80" />
      </header>
      <div className="form"><input type="search" aria-label="Search tools" placeholder={'Search '+directory.length+' tools by name or task'} value={search} onChange={e=>setSearch(e.target.value)}/></div>
      {!visible.length&&<p className="page-lead">No matching tools. Try a shorter search.</p>}
      {Object.entries(categories).filter(([category])=>visible.some(t=>t.category===category)).map(([category, tone]) => (
        <section key={category} className="tool-group" aria-label={category + ' tools'}>
          <h2>{category} tools</h2>
          <div className="directory-grid">
            {visible.filter((entry) => entry.category === category).map((entry) => {
              const Icon = icons[entry.id]
              return (
                <button key={entry.id} className="directory-card" onClick={() => open(entry.id)}
                  aria-labelledby={'name-' + entry.id} aria-describedby={'desc-' + entry.id}>
                  <span className={'starter-icon ' + tone}><Icon size={18} strokeWidth={1.7} /></span>
                  <span className="directory-copy">
                    <strong id={'name-' + entry.id}>{entry.name}</strong>
                    <small id={'desc-' + entry.id}>{entry.description}</small>
                  </span>
                  <ArrowUpRight className="card-arrow" size={14} aria-hidden="true" />
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </section>
  )
}

export function ToolForm({ tool, draft, change, run, busy, error, session, back, connect, signIn }) {
  const Icon = icons[tool.id]
  const needsSignIn = session.user.guest && session.connected
  function updateOption(key, value) {
    change({ ...draft, options: { ...draft.options, [key]: value } })
  }
  return (
    <section className="page-width tool-page task-page">
      <button type="button" className="back-link" onClick={back} disabled={busy}>
        <ArrowLeft size={15} /> All tools
      </button>
      <div className={'starter-icon task-icon ' + categories[tool.category]}><Icon size={23} strokeWidth={1.7} /></div>
      <h1>{tool.name}</h1>
      <p className="page-lead">{tool.description}</p>
      <form className="panel form" onSubmit={(event) => { event.preventDefault(); run() }}>
        <div className="panel-header">
          <label htmlFor="tool-source">{tool.label}</label>
          <button type="button" className="soft-button" disabled={busy} onClick={() => change(toolDraft(tool, true))}>
            Use example
          </button>
        </div>
        <textarea id="tool-source" rows={tool.code ? 8 : 5} required disabled={busy}
          className={tool.code ? 'code-input' : undefined} spellCheck={!tool.code}
          maxLength={tool.maxLength} value={draft.message} placeholder={draft.options.language === webPage ? 'Build a responsive to-do list with filters and a count of remaining tasks.' : tool.placeholder}
          onChange={(event) => change({ ...draft, message: event.target.value })} />
        <div className="source-count">{draft.message.length.toLocaleString()} / {tool.maxLength.toLocaleString()} characters</div>
        <div className="form-grid tool-options">
          {tool.fields.map((field) => (
            <div key={field.key} className={'tool-option' + (field.multiline ? ' wide-field' : '')}>
              <label htmlFor={'tool-' + field.key}>{field.label}{field.choices ? '' : ' (optional)'}</label>
              {field.choices ? (
                <select id={'tool-' + field.key} value={draft.options[field.key]} disabled={busy} onChange={(event) => updateOption(field.key, event.target.value)}>
                  {field.choices.map((value) => <option key={value}>{value}</option>)}
                </select>
              ) : field.multiline ? (
                <textarea id={'tool-' + field.key} rows={2} maxLength={field.maxLength} placeholder={field.placeholder}
                  value={draft.options[field.key]} disabled={busy} onChange={(event) => updateOption(field.key, event.target.value)} />
              ) : (
                <input id={'tool-' + field.key} maxLength={field.maxLength} placeholder={field.placeholder}
                  value={draft.options[field.key]} disabled={busy} onChange={(event) => updateOption(field.key, event.target.value)} />
              )}
            </div>
          ))}
        </div>
        {tool.id === 'code-generator' && previewLanguages.includes(draft.options.language) && (
          <div className="preview-field">
            <div><strong>Live Preview</strong>
              <p>Generate code, then open Live Preview in the reply to edit and run it. Try the calculator without an AI request.</p>
            </div>
            <PreviewButton source={calculator} demo/>
          </div>
        )}
        {session.mode === 'demo' && (
          <p className="field-help tool-help">
            Local demo runs the built-in example.{' '}
            <button type="button" disabled={busy} onClick={needsSignIn ? signIn : connect}>
              {needsSignIn ? 'Sign in' : 'Connect Gemini'}
            </button>{' '}to use your own input and settings.
          </p>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary fit" disabled={busy || !draft.message.trim()}>
          {busy ? 'Preparing answer…' : tool.action}<ArrowRight size={16} />
        </button>
      </form>
    </section>
  )
}
