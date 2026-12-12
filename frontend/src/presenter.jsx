import React, { useState } from 'react'
import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import { Mark } from './components.jsx'
import { api } from './api.js'
import './presenter.css'

export function PresenterLogin({ done }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [show, setShow] = useState(false)
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const password = new FormData(event.currentTarget).get('password')
    setBusy(true)
    setError('')
    try {
      const session = await api('/login', 'POST', { password })
      if (session.mode !== 'gemini') throw Error('Check GEMINI_API_KEY in Render.')
      done(session)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return <main className="presenter-page">
    <section className="presenter-card">
      <div className="presenter-brand"><Mark /> AskAI</div>
      <h1>Presenter sign-in</h1>
      <p>Open your private workspace for live questions, quizzes and summaries.</p>
      <form className="form" onSubmit={submit}>
        <div className="password-field">
          <label htmlFor="presenter-key">Presenter password</label>
          <div className="password-control">
            <input id="presenter-key" type={show ? 'text' : 'password'} name="password" required
              autoComplete="current-password" maxLength={128} placeholder="Enter your password" />
            <button type="button" className="password-toggle" aria-controls="presenter-key"
              aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>
              {show ? <EyeOff size={17}/> : <Eye size={17}/>} {show ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>
        {error && <div role="alert" className="error">{error}</div>}
        <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Open AskAI'} <ArrowRight size={17}/></button>
      </form>
      <small>Prompts go to Google Gemini. Use sample data and sign out when finished.</small>
    </section>
  </main>
}
