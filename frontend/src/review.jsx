import React, { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, Trash2 } from 'lucide-react'
import { api } from './api.js'
import { previewIntervals } from '../../shared/review.js'

const grades = [
  ['again', 'Again', '1'],
  ['good', 'Good', '2'],
  ['easy', 'Easy', '3'],
]

// Spaced-repetition page: missed quiz questions and flashcards return on a schedule.
export function Review({ open, onChange }) {
  const [queue, setQueue] = useState([]),
    [stats, setStats] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [shown, setShown] = useState(false),
    [reviewed, setReviewed] = useState(0),
    [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api('/review/queue')
      setQueue(data.items)
      setStats(data.stats)
      setReviewed(0)
      setShown(false)
      onChange?.()
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [onChange])
  useEffect(() => {
    load()
  }, [load])

  const card = queue[0]
  async function grade(value) {
    if (!card || busy) return
    setBusy(true)
    setError('')
    try {
      const result = await api('/review/' + card.id + '/grade', 'POST', { grade: value })
      setStats(result.stats)
      // A missed card comes back later in this same session as well as on the saved schedule.
      setQueue((old) => (value === 'again' ? [...old.slice(1), { ...card, box: 0 }] : old.slice(1)))
      setReviewed((n) => n + 1)
      setShown(false)
      onChange?.()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function remove() {
    if (!card || busy) return
    setBusy(true)
    setError('')
    try {
      const result = await api('/review/' + card.id, 'DELETE')
      setStats(result.stats)
      setQueue((old) => old.slice(1))
      setShown(false)
      onChange?.()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    function key(e) {
      if (!shown || busy || e.ctrlKey || e.metaKey || e.altKey) return
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return
      const value = { 1: 'again', 2: 'good', 3: 'easy' }[e.key]
      if (value) {
        e.preventDefault()
        grade(value)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const preview = card ? previewIntervals(card.box) : {}
  return (
    <section className="page-width tool-page sl-page">
      <div className="sl-row no-print">
        <button className="back-link" onClick={() => open('tools')}>
          <ArrowLeft size={15} /> All tools
        </button>
        <button className="soft-button" onClick={() => open('ask')}>
          Study studio
        </button>
      </div>
      <h1>
        Review <em>queue</em>
      </h1>
      <p className="page-lead">
        Quiz questions and flashcards you miss come back on a schedule, a little further apart each time you recall them.
      </p>
      {stats && (
        <div className="review-stats">
          <div className="panel">
            <strong>{stats.due}</strong>
            <span>Due now</span>
          </div>
          <div className="panel">
            <strong>{stats.total}</strong>
            <span>In your queue</span>
          </div>
          <div className="panel">
            <strong>{stats.mastered}</strong>
            <span>Mastered</span>
          </div>
        </div>
      )}
      {loading && <p role="status">Loading your review queue…</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!loading && stats && stats.total === 0 && (
        <div className="panel">
          <h2>Nothing to review yet</h2>
          <p className="page-lead">
            Finish a quiz or a flashcard session. Anything you miss is added here automatically.
          </p>
          <button className="primary" onClick={() => open('practice')}>
            Take a quiz
          </button>
        </div>
      )}
      {!loading && stats && stats.total > 0 && !card && (
        <div className="panel">
          <h2>You are all caught up</h2>
          <p className="page-lead">
            {reviewed > 0 && 'You reviewed ' + reviewed + (reviewed === 1 ? ' item' : ' items') + ' this session. '}
            {stats.nextDueAt
              ? 'Your next review is due ' + new Date(stats.nextDueAt).toLocaleString() + '.'
              : 'Nothing else is scheduled.'}
          </p>
          <button className="soft-button" onClick={load}>
            Check again
          </button>
        </div>
      )}
      {card && (
        <div aria-live="polite">
          <div className="sl-row">
            <span className="sl-caption">
              Item {reviewed + 1} of {reviewed + queue.length}
            </span>
            <button className="soft-button" disabled={busy} onClick={remove}>
              <Trash2 size={14} /> Remove
            </button>
          </div>
          <progress value={reviewed} max={reviewed + queue.length} aria-label="Session progress" />
          <div className="sl-card review-card">
            <small>
              {card.activity === 'flash' ? 'Flashcard' : 'Quiz question'} · {card.topic}
            </small>
            <b>{card.front}</b>
            {shown && (
              <>
                <hr />
                <small>Answer</small>
                <b>{card.back}</b>
              </>
            )}
          </div>
          {shown ? (
            <div className="review-grades" role="group" aria-label="How well did you recall it?">
              {grades.map(([value, label, shortcut]) => (
                <button
                  key={value}
                  className={value === 'good' ? 'primary' : 'soft-button'}
                  disabled={busy}
                  onClick={() => grade(value)}
                >
                  <span>{label}</span>
                  <small>
                    Next in {preview[value]} · key {shortcut}
                  </small>
                </button>
              ))}
            </div>
          ) : (
            <button key={card.id} className="primary review-reveal" autoFocus onClick={() => setShown(true)}>
              Show answer
            </button>
          )}
        </div>
      )}
    </section>
  )
}
