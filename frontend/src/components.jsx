import React, { useEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import { CodeResult } from './CodeSandbox.jsx'
import { outputLanguage } from '../../shared/preview.js'
import { ArrowUp, AudioLines, Check, Copy, Mic, Paperclip, Square, Volume2, X } from 'lucide-react'

export function Mark({ hero = false }) {
  return (
    <img
      className={hero ? 'hero-mark' : 'mark'}
      src={hero ? '/aster.png' : '/mark.png'}
      width={hero ? 144 : 36}
      height={hero ? 144 : 36}
      alt=""
      draggable="false"
    />
  )
}
export function Dialog({ title, close, children, icon: Icon, destructive = false }) {
  const ref = useRef(null),
    previous = useRef(document.activeElement)
  useEffect(() => {
    const node = ref.current
    node.showModal()
    return () => {
      node.close()
      previous.current?.focus?.()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={'dialog' + (destructive ? ' dialog-danger' : '')}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const r = ref.current.getBoundingClientRect()
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
        }
      }}
    >
      <div className="dialog-heading">
        <div className="dialog-title">
          {Icon && <span className="dialog-symbol"><Icon size={20} /></span>}
          <h2>{title}</h2>
        </div>
        <button aria-label="Close dialog" className="icon-button" onClick={close}>
          <X size={18} />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function VoiceButton({ onText, disabled, onError }) {
  const recognition = useRef(null),
    deliver = useRef(onText)
  deliver.current = onText
  const [listening, setListening] = useState(false)
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition
  useEffect(
    () => () => {
      if (recognition.current) {
        recognition.current.onend = null
        recognition.current.onresult = null
        recognition.current.onerror = null
        recognition.current.abort()
      }
    },
    []
  )
  function record() {
    if (listening) {
      recognition.current?.stop()
      return
    }
    if (!Speech) {
      onError(
        'Voice input is unavailable in this browser. Type your message or open AskAI in a browser with speech recognition.'
      )
      return
    }
    const item = new Speech()
    recognition.current = item
    item.lang = navigator.language || 'en-IN'
    item.interimResults = false
    item.onresult = (e) => {
      const text = Array.from(e.results)
        .map((row) => row[0].transcript)
        .join(' ')
      deliver.current(text)
    }
    item.onstart = () => {
      setListening(true)
      onError('')
    }
    item.onend = () => setListening(false)
    item.onerror = (e) => {
      setListening(false)
      if (e.error !== 'aborted')
        onError(
          e.error === 'not-allowed'
            ? 'Microphone access was denied. Allow it in your browser or type your message.'
            : 'Dictation ended (' + e.error + '). You can try again or type.'
        )
    }
    try {
      item.start()
    } catch {
      onError('Microphone could not start. Check browser permissions.')
    }
  }
  return (
    <button
      type="button"
      className={'icon-button ' + (listening ? 'listening' : '')}
      disabled={disabled}
      onClick={record}
      title={listening ? 'Stop dictation' : 'Dictate a message'}
      aria-label={listening ? 'Stop dictation' : 'Dictate a message'}
      aria-pressed={listening}
    >
      {listening ? <AudioLines size={19} /> : <Mic size={18} />}
    </button>
  )
}
export function Composer({ draft, setDraft, send, busy, onAttach, error, setError, mode, onConnection, onStop, onFile }) {
  const field = useRef(null)
  return (
    <div className="compose-area">
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <textarea
          ref={field}
          rows="2"
          maxLength="6000"
          aria-label="Message AskAI"
          placeholder="Ask a question or share an idea…"
          value={draft}
          disabled={busy}
          onChange={(e) => {
            setDraft(e.target.value)
            setError('')
          }}
          onPaste={(e) => {
            const file = e.clipboardData?.files?.[0]
            if (file && onFile) {
              e.preventDefault()
              onFile(file)
            }
          }}
          onDrop={(e) => {
            const file = e.dataTransfer?.files?.[0]
            if (file && onFile) {
              e.preventDefault()
              onFile(file)
            }
          }}
          onDragOver={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              if (!busy && draft.trim()) send()
            }
          }}
        />
        <div className="compose-controls">
          <div className="row">
            <button
              type="button"
              className="icon-button"
              disabled={busy}
              title="Attach a PDF, image or text document"
              aria-label="Attach a PDF, image or text document"
              onClick={onAttach}
            >
              <Paperclip size={18} />
            </button>
            <VoiceButton
              disabled={busy}
              onError={setError}
              onText={(text) => {
                setDraft((current) => (current.trimEnd() + ' ' + text).trimStart().slice(0, 6000))
                field.current?.focus()
              }}
            />
          </div>
          <div className="row">
            <span className="send-hint">Shift + Enter for a new line</span>
            {busy && onStop ? (
              <button
                type="button"
                className="send-button stop-button"
                aria-label="Stop generating"
                title="Stop generating"
                onClick={onStop}
              >
                <Square size={15} />
              </button>
            ) : (
              <button
                className="send-button"
                aria-label="Send message"
                title="Send message"
                disabled={busy || !draft.trim()}
              >
                <ArrowUp size={20} />
              </button>
            )}
          </div>
        </div>
      </form>
      {error ? (
        <div className="error inline-error" role="alert">
          {error}
        </div>
      ) : null}
      <div className="composer-foot">
        {mode === 'demo' ? (
          <>
            Local demo uses example replies. <button onClick={onConnection}>Connect Gemini</button>
          </>
        ) : (
          'Replies are generated by Gemini. Check important details.'
        )}
      </div>
    </div>
  )
}
export function Thread({ messages, pending, name, localPreview, streaming = '' }) {
  const bottom = useRef(null)
  const [copied, setCopied] = useState(null),
    [speaking, setSpeaking] = useState(null),
    [error, setError] = useState('')
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' })
  }, [messages.length, pending, streaming.length])
  useEffect(() => () => window.speechSynthesis?.cancel(), [])
  async function copy(m) {
    try {
      await navigator.clipboard.writeText(m.content)
      setCopied(m.seq_no)
      setTimeout(() => setCopied(null), 1800)
    } catch {
      setError('Clipboard access is unavailable. Select the reply text and copy it.')
    }
  }
  function speak(m) {
    const synth = window.speechSynthesis
    if (!synth) {
      setError('Read-aloud is unavailable in this browser.')
      return
    }
    synth.cancel()
    if (speaking === m.seq_no) {
      setSpeaking(null)
      return
    }
    const utter = new SpeechSynthesisUtterance(m.content.replace(/[*#\u0060]/g, ''))
    utter.onend = () => setSpeaking((current) => (current === m.seq_no ? null : current))
    utter.onerror = utter.onend
    setSpeaking(m.seq_no)
    synth.speak(utter)
  }
  return (
    <div className="transcript" role="log" aria-label="Conversation" aria-live="polite">
      {messages.map((m,index) => (
        <article key={m.seq_no} className={'message ' + m.speaker}>
          <div className="message-by">
            {m.speaker === 'user' ? <span className="tiny-avatar">{(name || 'Y')[0]}</span> : <Mark />}
            <b>{m.speaker === 'user' ? 'You' : 'AskAI'}</b>
            {m.speaker === 'assistant' && <small>{m.engine === 'demo' ? 'Local demo' : 'Gemini'}</small>}
          </div>
          {m.speaker === 'user' ? (
            <div className="user-text">{m.content}</div>
          ) : (
            <>
              <div className="prose">
                <Markdown skipHtml>{m.content}</Markdown>
              </div>
              <CodeResult markdown={m.content} language={outputLanguage(messages[index-1])} local={localPreview}/>
              <div className="message-tools">
                <button onClick={() => copy(m)} title="Copy reply" aria-label="Copy reply">
                  {copied === m.seq_no ? <Check size={15} /> : <Copy size={15} />}
                </button>
                <button
                  onClick={() => speak(m)}
                  title="Read reply aloud"
                  aria-label={speaking === m.seq_no ? 'Stop reading' : 'Read reply aloud'}
                >
                  {speaking === m.seq_no ? <Square size={14} /> : <Volume2 size={15} />}
                </button>
              </div>
            </>
          )}
        </article>
      ))}
      {pending && (
        <>
          <article className="message user">
            <div className="message-by">
              <span className="tiny-avatar">{(name || 'Y')[0]}</span>
              <b>You</b>
            </div>
            <div className="user-text">{pending}</div>
          </article>
          {streaming ? (
            <article className="message assistant streaming">
              <div className="message-by">
                <Mark />
                <b>AskAI</b>
                <small>Gemini</small>
              </div>
              <div className="prose">
                <Markdown skipHtml>{streaming}</Markdown>
              </div>
            </article>
          ) : (
            <p className="thinking" role="status">
              Preparing your answer…
            </p>
          )}
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div ref={bottom} />
    </div>
  )
}
