import React, { useEffect, useState } from 'react'
import { ArrowRight, Check, Eye, EyeOff, FileText, KeyRound, Search, SlidersHorizontal, Upload, X } from 'lucide-react'
import { api } from './api.js'
import { Dialog } from './components.jsx'

export function Auth({ initial, close, done, guest }) {
  const [mode, setMode] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [showPassword, setShowPassword] = useState(false)
  const register = mode === 'register'
  async function submit(e) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      done(await api(register ? '/register' : '/login', 'POST', Object.fromEntries(form)))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      title={register ? 'Create an account' : 'Welcome back'}
      icon={KeyRound}
      close={() => {
        if (!busy) close()
      }}
    >
      <p className="dialog-description">
        {register && guest
          ? 'Keep your current chats and reopen them from any browser that connects to this AskAI server.'
          : 'Sign in to open your personal chat history on this server.'}
      </p>
      <form className="form" onSubmit={submit}>
        {register && (
          <label>
            Name
            <input name="name" required maxLength={80} autoComplete="name" placeholder="Your name" />
          </label>
        )}
        <label>
          Email
          <input
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
            maxLength={254}
          />
        </label>
        <div className="password-field">
          <label htmlFor="auth-password">Password</label>
          <div className="password-control">
            <input
              id="auth-password"
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete={register ? 'new-password' : 'current-password'}
              autoCapitalize="none"
              spellCheck={false}
              minLength={register ? 10 : 1}
              maxLength={128}
              required
              placeholder={register ? 'At least 10 characters' : 'Enter your password'}
            />
            <button type="button" className="password-toggle" aria-controls="auth-password"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((shown) => !shown)}>
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
          <ArrowRight size={16} />
        </button>
      </form>
      <button
        className="link-switch"
        disabled={busy}
        onClick={() => {
          setMode(register ? 'login' : 'register')
          setShowPassword(false)
          setError('')
        }}
      >
        {register ? 'Already registered? Sign in' : 'New to AskAI? Create an account'}
      </button>
    </Dialog>
  )
}

export function FindChats({ close, open }) {
  const [q, setQ] = useState(''),
    [items, setItems] = useState([]),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true)
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    const timer = setTimeout(() => {
      api('/chats?q=' + encodeURIComponent(q), 'GET', null, controller.signal)
        .then(setItems)
        .catch((e) => {
          if (!controller.signal.aborted) setError(e.message)
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    }, 100)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [q])
  return (
    <Dialog title="Search conversations" close={close}>
      <label className="search-box">
        <Search size={17} />
        <input
          autoFocus
          value={q}
          maxLength={150}
          placeholder="Search titles and messages…"
          aria-label="Search titles and messages"
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      <div className="search-results">
        {error ? (
          <p className="error">{error}</p>
        ) : loading ? (
          <p>Searching…</p>
        ) : !items.length ? (
          <p>{q ? 'No matching conversations.' : 'Your conversations will appear here.'}</p>
        ) : (
          items.map((item) => (
            <button key={item.id} onClick={() => open(item)}>
              <span>{item.title}</span>
              <ArrowRight size={15} />
            </button>
          ))
        )}
      </div>
    </Dialog>
  )
}

export async function readDocument(file) {
  if (!file || !/\.(txt|md|markdown)$/i.test(file.name))
    throw Error('Choose a plain text (.txt) or Markdown (.md) file.')
  if (file.size > 100 * 1024) throw Error('Choose a text file under 100 KB.')
  const content = await file.text()
  if (content.includes('\u0000') || content.includes('\uFFFD'))
    throw Error('Save the file as UTF-8 text, then upload it again.')
  if (!content.trim() || content.trim().length > 24000)
    throw Error('Choose a document with 1–24,000 characters.')
  return { text: content.trim(), name: file.name.slice(0, 160) }
}
export function Summariser({
  study,
  source,
  setSource,
  format,
  setFormat,
  mode,
  onPick,
  run,
  busy,
  error,
  setError,
}) {
  return (
    <section className="page-width tool-page">
      <div className="page-symbol">
        <FileText size={25} />
      </div>
      <h1>
        Text <em>summariser</em>
      </h1>
      <p className="page-lead">Turn a passage or document into a summary you can revisit in your chats.</p>
      {source.text.trim()&&<button type="button" className="soft-button" disabled={busy} onClick={study}>Use in study studio</button>}
      <form
        className="panel form"
        onSubmit={(e) => {
          e.preventDefault()
          run()
        }}
      >
        <div className="panel-header">
          <label htmlFor="source">Source text</label>
          <button type="button" className="soft-button" disabled={busy} onClick={onPick}>
            <Upload size={15} />
            Upload text, PDF or image
          </button>
        </div>
        {source.name && (
          <div className="file-chip">
            <FileText size={14} />
            {source.name}
            <button
              type="button"
              aria-label="Remove document"
              disabled={busy}
              onClick={() => setSource({ text: '', name: '' })}
            >
              <X size={14} />
            </button>
          </div>
        )}
        <textarea
          id="source"
          required
          maxLength={24000}
          rows={9}
          disabled={busy}
          placeholder="Paste lecture notes, an article, or a paragraph here…"
          value={source.text}
          onChange={(e) => {
            setSource({ text: e.target.value, name: '' })
            setError('')
          }}
        />
        <div className="source-count">{source.text.length.toLocaleString()} / 24,000 characters</div>
        <label htmlFor="format">Summary format</label>
        <select id="format" disabled={busy} value={format} onChange={(e) => setFormat(e.target.value)}>
          {['Overview', 'Five key points', 'Plain language', 'Study notes'].map((f) => (
            <option key={f} disabled={f === 'Plain language' && mode === 'demo'}>
              {f}
            </option>
          ))}
        </select>
        <p className="field-help">
          {mode === 'demo'
            ? 'The local demo selects important sentences from your text. Connect Gemini for rewriting in plain language.'
            : 'Gemini receives this text when you generate the summary.'}
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary fit" disabled={busy || !source.text.trim()}>
          {busy ? 'Summarising…' : 'Generate summary'}
          <ArrowRight size={16} />
        </button>
      </form>
    </section>
  )
}
export function Settings({ session, initialTab = 'Preferences', authenticate }) {
  const [tab, setTab] = useState(initialTab),
    [prefs, setPrefs] = useState(null),
    [error, setError] = useState(''),
    [saved, setSaved] = useState(false),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    api('/preferences')
      .then((data) => {
        if (active) setPrefs(data)
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
    }
  }, [session.user.id])
  const update = (key, value) => {
    setSaved(false)
    setPrefs({ ...prefs, [key]: value })
  }
  async function save(e) {
    e.preventDefault()
    setSaved(false)
    setBusy(true)
    setError('')
    try {
      await api('/preferences', 'PUT', prefs)
      setSaved(true)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="page-width tool-page">
      <div className="page-symbol">
        <SlidersHorizontal size={24} />
      </div>
      <h1>
        Workspace <em>settings</em>
      </h1>
      <div className="segmented" aria-label="Settings section">
        {['Preferences', 'Connection'].map((t) => (
          <button className={t === tab ? 'selected' : ''} key={t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {tab === 'Connection' ? (
        <div className="panel info">
          <KeyRound size={21} />
          <h2>Gemini connection</h2>
          <p>
            {session.presentation
              ? (session.answered
                ? 'Gemini answered a request in this session. Open Usage for token counts.'
                : 'A server key is configured. Send a new question to verify that Gemini can answer.')
              : session.connected
              ? session.user.guest
                ? 'The server has a Gemini key. Sign in to use the tools with your own input.'
                : 'The server has a Gemini key and will use it for new requests.'
              : 'This server is running the local demo. Configure Gemini on the computer running AskAI to use your own prompts across the workspace.'}
          </p>
          {!session.connected && (
            <ol>
              <li>
                Create a key in{' '}
                <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                  Google AI Studio
                </a>
                .
              </li>
              <li>
                On Windows, open <code>Connect-Gemini.cmd</code> in the project folder and paste the key at
                its hidden prompt.
              </li>
              <li>
                Return to this tab and sign in. Refresh the page to recheck the connection. For manual setup,
                set <code>GEMINI_API_KEY</code> in <code>backend/.env</code>.
              </li>
            </ol>
          )}
          <p className="meta">
            Configured model <code>{session.model}</code>
          </p>
          {session.user.guest && (
            <button className="primary fit" onClick={authenticate}>
              Create an account
              <ArrowRight size={15} />
            </button>
          )}
        </div>
      ) : prefs ? (
        <form className="panel form" onSubmit={save}>
          <h2>Response preferences</h2>
          <div className="form-grid">
            <label>
              Personality
              <select value={prefs.style} onChange={(e) => update('style', e.target.value)}>
                {['Friendly', 'Professional', 'Tutor'].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Answer length
              <select value={prefs.answer_length} onChange={(e) => update('answer_length', e.target.value)}>
                {['Brief', 'Balanced', 'Detailed'].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Occupation or course
            <input
              maxLength={100}
              value={prefs.occupation}
              placeholder="e.g. BCA student"
              onChange={(e) => update('occupation', e.target.value)}
            />
          </label>
          <label>
            Interests
            <textarea
              rows={2}
              maxLength={300}
              value={prefs.interests}
              placeholder="e.g. React, creative writing, football"
              onChange={(e) => update('interests', e.target.value)}
            />
          </label>
          <p className="field-help">
            These preferences guide your Gemini replies. The local examples also support brief answers.
          </p>
          <div className="row">
            <button className="primary fit" disabled={busy}>
              {busy ? 'Saving…' : 'Save preferences'}
              <Check size={15} />
            </button>
            {saved && <small role="status">Saved</small>}
          </div>
          {!session.user.guest && (
            <p className="account-id">
              Account ID <code>{session.user.id}</code>
            </p>
          )}
        </form>
      ) : (
        !error && <p>Loading preferences…</p>
      )}
    </section>
  )
}
export function Usage({ user }) {
  const [data, setData] = useState(null),
    [admin, setAdmin] = useState(null),
    [error, setError] = useState('')
  useEffect(() => {
    let active = true
    const run = async () => {
      try {
        const info = await api('/usage')
        if (active) setData(info)
        if (user.admin) {
          const a = await api('/admin')
          if (active) setAdmin(a)
        }
      } catch (e) {
        if (active) setError(e.message)
      }
    }
    run()
    return () => {
      active = false
    }
  }, [user.id, user.admin])
  const count = (key) =>
    data.rows.filter((x) => !key || x.request_type === key).reduce((n, x) => n + Number(x.requests), 0)
  return (
    <section className="page-width tool-page">
      <h1>
        Your <em>usage</em>
      </h1>
      <p className="page-lead">Requests and model tokens for this account.</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p>Loading usage…</p>}
      {data && (
        <>
          <div className="panel info">
            <div className="panel-header">
              <h2>Daily allowance</h2>
              <span className="pill">{data.plan} plan</span>
            </div>
            <strong className="big-stat">
              {count()} <small>/ {data.limit}</small>
            </strong>
            <progress value={count()} max={data.limit} aria-label="Daily requests used" />
            <p className="field-help">
              Resets{' '}
              {new Date(data.resetAt).toLocaleString(undefined, {
                hour: 'numeric',
                minute: '2-digit',
                timeZoneName: 'short',
              })}{' '}
              · midnight UTC.
            </p>
          </div>
          <div className="metric-grid">
            {[
              ['Chat replies', count('chat')+count('ask')],
              ['Summaries', count('summary')+count('condense')],
              ['Tool runs', count()-count('chat')-count('ask')-count('summary')-count('condense')],
              ['Gemini tokens', data.rows.reduce((n, x) => n + Number(x.tokens), 0)],
            ].map(([k, v]) => (
              <div className="panel metric" key={k}>
                <span>{k}</span>
                <strong>{v.toLocaleString()}</strong>
              </div>
            ))}
          </div>
        </>
      )}
      {admin && (
        <div className="panel info">
          <h2>Administrator overview</h2>
          <p>
            {admin.accounts} registered accounts · {admin.chats} saved conversations
          </p>
          <p>
            {admin.usage.reduce((n, x) => n + Number(x.requests), 0)} completed requests across all accounts.
          </p>
        </div>
      )}
    </section>
  )
}
