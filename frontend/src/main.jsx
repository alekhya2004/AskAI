import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChartNoAxesColumn,
  ChevronDown,
  ChevronRight,
  CircleUserRound,
  Clapperboard,
  FileText,
  Layers3,
  LayoutGrid,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PencilLine,
  Plus,
  Printer,
  Search,
  Settings2,
  Sun,
  Trash2,
} from 'lucide-react'
import { api, apiStream, exportText } from './api.js'
import { Composer, Dialog, Mark, Thread } from './components.jsx'
import { Auth, FindChats, Settings, Summariser, Usage } from './pages.jsx'
import { findTool, toolDraft } from '../../shared/tools.js'
import { ToolForm, ToolsDirectory } from './tools.jsx'
import './styles.css'
import './studio.css'
import { Studio, readSource, withSource } from './studio.jsx'
import { studio } from '../../shared/studio.js'
import { PresenterLogin } from './presenter.jsx'
import { Review } from './review.jsx'
import './review.css'

const starters = [
  {
    title: 'Learn a concept',
    detail: 'Walk through binary search',
    icon: BookOpen,
    tone: 'lavender',
    prompt: 'Explain binary search using a small example.',
  },
  {
    title: 'Write a story',
    detail: 'Script a mystery Short',
    icon: Clapperboard,
    tone: 'peach',
    prompt: 'Write a 30-second mystery Short with a twist.',
  },
  {
    title: 'Plan my revision',
    detail: 'Build a three-day study plan',
    icon: CalendarDays,
    tone: 'mint',
    prompt: 'Make a three-day revision plan for my exams.',
  },
]
const names = { chat: 'Chat', summary: 'Summariser', tools: 'AI tools', settings: 'Settings', usage: 'Usage', review: 'Review queue' }
const emptySource = { text: '', name: '' }
function getLast(id) {
  try {
    return sessionStorage.getItem('askai:last:' + id)
  } catch {
    return null
  }
}
function setLast(id, value) {
  try {
    if (value) sessionStorage.setItem('askai:last:' + id, value)
    else sessionStorage.removeItem('askai:last:' + id)
  } catch {}
}
async function enter() {
  const session = await api('/session')
  return session.user || session.presentation ? session : api('/session/guest', 'POST')
}
function App() {
  const [session, setSession] = useState(null),
    [bootError, setBootError] = useState(''),
    [boot, setBoot] = useState(0)
  const [page, setPage] = useState('chat'),
    [section, setSection] = useState('Preferences'),
    [drawer, setDrawer] = useState(false)
  const [items, setItems] = useState([]),
    [chat, setChat] = useState(null),
    [messages, setMessages] = useState([])
  const [draft, setDraft] = useState(''),
    [source, setSource] = useState(emptySource),
    [format, setFormat] = useState('Overview')
  const [toolDrafts, setToolDrafts] = useState({})
  const [lab, setLab] = useState({})
  const activeTool = findTool(page)
  const activeDraft = activeTool && (toolDrafts[page] || toolDraft(activeTool))
  const [dialog, setDialog] = useState(''),
    [actionChat, setActionChat] = useState(null),
    [editTitle, setEditTitle] = useState(''),
    [actions, setActions] = useState(false)
  const [error, setError] = useState(''),
    [dialogError, setDialogError] = useState(''),
    [busy, setBusy] = useState(false),
    [pending, setPending] = useState(''),
    [streamText, setStreamText] = useState(''),
    [reviewDue, setReviewDue] = useState(0)
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem('askai:theme') === 'dark'
    } catch {
      return false
    }
  })
  const lock = useRef(false),
    fileInput = useRef(null),
    menu = useRef(null),
    drawerOpener = useRef(null),
    drawerCloser = useRef(null),
    requestCache = useRef(null),
    stopper = useRef(null)
  const navVersion = useRef(0),
    historyVersion = useRef(0)
  const user = session?.user
  useEffect(() => {
    let active = true
    setBootError('')
    enter()
      .then((s) => {
        if (active) setSession(s)
      })
      .catch((e) => {
        if (active) setBootError(e.message)
      })
    return () => {
      active = false
    }
  }, [boot])
  useEffect(() => {
    if (!user || !user.id) return
    const controller = new AbortController()
    async function refreshConnection() {
      if (document.visibilityState !== 'visible') return
      try {
        const next = await api('/session', 'GET', undefined, controller.signal)
        setSession((current) => {
          if (current?.presentation && !next.user) return next
          if (!current || current.user?.id !== next.user?.id) return current
          if (
            current.connected === next.connected &&
            current.mode === next.mode &&
            current.images === next.images &&
            current.model === next.model
          )
            return current
          return { ...current, connected: next.connected, mode: next.mode, model: next.model, images: next.images }
        })
      } catch {
        // A temporarily stopped server leaves the current conversation intact.
        // Request failures appear in the chat or document form when retried.
      }
    }
    window.addEventListener('focus', refreshConnection)
    document.addEventListener('visibilitychange', refreshConnection)
    return () => {
      controller.abort()
      window.removeEventListener('focus', refreshConnection)
      document.removeEventListener('visibilitychange', refreshConnection)
    }
  }, [user?.id])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#202334' : '#ffffff')
    try {
      localStorage.setItem('askai:theme', dark ? 'dark' : 'light')
    } catch {}
  }, [dark])
  const refreshReview = useCallback(() => {
    api('/review/stats')
      .then((stats) => setReviewDue(stats.due))
      .catch(() => {})
  }, [])
  useEffect(() => {
    if (!user) {
      setReviewDue(0)
      return
    }
    refreshReview()
    window.addEventListener('askai:review', refreshReview)
    return () => window.removeEventListener('askai:review', refreshReview)
  }, [user?.id, refreshReview])
  const loadList = useCallback(async () => {
    const epoch = ++historyVersion.current
    const rows = await api('/chats')
    if (historyVersion.current === epoch) setItems(rows)
  }, [])
  useEffect(() => {
    if (!user) return
    let active = true
    const version = ++navVersion.current
    loadList().catch((e) => {
      if (active) setError(e.message)
    })
    const remembered = getLast(user.id)
    if (remembered)
      api('/chats/' + remembered)
        .then((data) => {
          if (active && version === navVersion.current) {
            setChat(data.chat)
            setMessages(data.messages)
          }
        })
        .catch((e) => {
          if (active && e.status === 404) setLast(user.id, null)
        })
    return () => {
      active = false
      historyVersion.current++
    }
  }, [user?.id, loadList])
  useEffect(() => {
    function key(e) {
      if (dialog) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && user && !lock.current) {
        e.preventDefault()
        setDialog('search')
        setDrawer(false)
      }
      if (e.key === 'Escape') {
        setActions(false)
        setDrawer(false)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [user, dialog])
  useEffect(() => {
    if (!drawer) return
    drawerCloser.current?.focus()
    const mobile = window.matchMedia('(max-width: 820px)')
    function resize() {
      if (!mobile.matches) setDrawer(false)
    }
    mobile.addEventListener('change', resize)
    return () => {
      mobile.removeEventListener('change', resize)
      if (mobile.matches && !document.querySelector('dialog[open]'))
        drawerOpener.current?.focus({ preventScroll: true })
    }
  }, [drawer])
  useEffect(() => {
    if (!actions) return
    function outside(e) {
      if (!menu.current?.contains(e.target)) setActions(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [actions])
  function navigate(next, tab = 'Preferences') {
    if (lock.current) return
    navVersion.current++
    setPage(next)
    setSection(tab)
    setDrawer(false)
    setActions(false)
    setError('')
    window.speechSynthesis?.cancel()
  }
  function newChat() {
    navigate('chat')
    setChat(null)
    setMessages([])
    setDraft('')
    setPending('')
    requestCache.current = null
    if (user) setLast(user.id, null)
  }
  function showDialog(type, target = null) {
    setActionChat(target)
    if (type === 'rename') setEditTitle(target.title)
    setDialogError('')
    setActions(false)
    if (type !== 'delete') setDrawer(false)
    setDialog(type)
  }
  async function openChat(item) {
    if (lock.current) return
    navigate('chat')
    setDialog('')
    lock.current = true
    setBusy(true)
    const epoch = navVersion.current
    try {
      const data = await api('/chats/' + item.id)
      if (epoch !== navVersion.current) return
      setChat(data.chat)
      setMessages(data.messages)
      setDraft('')
      setLast(user.id, item.id)
      requestCache.current = null
    } catch (e) {
      if (epoch === navVersion.current) setError(e.message)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  function sendChat(message = draft) {
    return send({ kind: 'chat', message: message.trim(), conversationId: chat?.id || null })
  }
  async function send(payload) {
    if (lock.current || !payload.message.trim()) return
    const { kind } = payload
    navVersion.current++
    const key = JSON.stringify(payload)
    if (requestCache.current?.key !== key) requestCache.current = { key, id: crypto.randomUUID() }
    lock.current = true
    setBusy(true)
    setError('')
    setDrawer(false)
    setActions(false)
    if (kind === 'chat') {
      setPending(payload.message)
      setDraft(payload.message)
    }
    const stop = new AbortController()
    stopper.current = stop
    setStreamText('')
    try {
      const body = { ...payload, requestId: requestCache.current.id }
      const data =
        kind === 'chat'
          ? await apiStream('/turns/stream', body, {
              signal: stop.signal,
              onDelta: (piece) => setStreamText((text) => text + piece),
            })
          : await api('/turns', 'POST', body)
      setChat(data.chat)
      setMessages(data.messages)
      setPage('chat')
      setDraft('')
      setPending('')
      setLast(user.id, data.chat.id)
      if (session.presentation && data.messages.at(-1)?.engine === 'gemini')
        setSession(current => ({ ...current, answered: true }))
      if (kind === 'summary') setSource(emptySource)
      if (kind === 'tool') setToolDrafts((previous) => {
        const next = { ...previous }
        delete next[payload.toolId]
        return next
      })
      requestCache.current = null
      setItems((old) => [data.chat, ...old.filter((c) => c.id !== data.chat.id)])
      historyVersion.current++
    } catch (e) {
      if (e.name === 'AbortError') {
        // The server released this request when the connection closed, so the next try needs a new ID.
        requestCache.current = null
        setError('Stopped. Your message is still in the box, so you can edit it or send it again.')
      } else setError(e.message)
      if (e.status === 401) {
          if (session.presentation) setSession({ ...session, user: null })
          else showDialog('login')
        }
    } finally {
      lock.current = false
      setBusy(false)
      setPending('')
      setStreamText('')
      stopper.current = null
    }
  }
  async function runStudio(payload) {
    if (lock.current) throw Error('Wait for the current request to finish.')
    lock.current = true
    navVersion.current++
    setBusy(true)
    setError('')
    try {
      const data = await api('/studio', 'POST', {...payload,requestId:crypto.randomUUID()})
      historyVersion.current++
      setItems(old=>[data.chat,...old.filter(c=>c.id!==data.chat.id)])
      setSession(current=>({...current,answered:true}))
      return data
    } catch(e) {
      if(e.status===401){
        setLab({})
        if(session.presentation)setSession({...session,user:null})
        else showDialog('login')
      }
      throw e
    } finally {
      lock.current=false
      setBusy(false)
    }
  }
  async function changeConversation(e) {
    e.preventDefault()
    if (lock.current || !actionChat) return
    const id = actionChat.id
    lock.current = true
    setBusy(true)
    setDialogError('')
    try {
      if (dialog === 'delete') {
        try {
          await api('/chats/' + id, 'DELETE')
        } catch (error) {
          // Another tab may already have deleted the selected conversation.
          if (error.status !== 404) throw error
        }
        historyVersion.current++
        setItems((old) => old.filter((c) => c.id !== id))
        setLab(old=>Object.fromEntries(Object.entries(old).filter(([,v])=>v?.result?.chat.id!==id)))
        if (chat?.id === id || getLast(user.id) === id) {
          navVersion.current++
          setChat(null)
          setMessages([])
          setDraft('')
          setError('')
          setPending('')
          requestCache.current = null
          setLast(user.id, null)
          window.speechSynthesis?.cancel()
        }
      } else {
        await api('/chats/' + id, 'PATCH', { title: editTitle.trim() })
        setChat((current) => current?.id === id ? { ...current, title: editTitle.trim() } : current)
        await loadList()
      }
      setDialog('')
      setActionChat(null)
    } catch (e) {
      setDialogError(e.message)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  function receivedFile(e) {
    const selected = e.target.files?.[0]
    e.target.value = ''
    handleFile(selected)
  }
  async function handleFile(selected) {
    if (!selected) return
    navigate('summary')
    try {
      const material=await readSource(selected)
      if(material.attachment){
        const target=page!=='summary'&&selected.type.startsWith('image/')?'analyze':'condense'
        setLab(old=>withSource(old,target==='analyze'?'analyze':'study',material))
        navigate(target)
      }else setSource(material)
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }
  function signedIn(s) {
    historyVersion.current++
    navVersion.current++
    window.speechSynthesis?.cancel()
    if (user?.id !== s.user?.id) {
      setItems([])
      setMessages([])
      setChat(null)
      setDraft('')
      setSource(emptySource)
      setToolDrafts({})
      setLab({})
    }
    setPending('')
    requestCache.current = null
    setError('')
    setDialog('')
    setPage((current) => findTool(current) || studio[current] || current === 'review' ? current : 'chat')
    setSession(s)
  }
  async function logout() {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    try {
      await api('/logout', 'POST')
      const s = await enter()
      signedIn(s)
    } catch (e) {
      setError(e.message)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  if (session?.presentation && !user) return <PresenterLogin done={signedIn} />
  if (!user)
    return (
      <main className="boot">
        <Mark hero />
        <h1>AskAI</h1>
        {bootError ? (
          <>
            <p className="error" role="alert">
              {bootError}
            </p>
            <button className="primary" onClick={() => setBoot((b) => b + 1)}>
              Retry connection
            </button>
          </>
        ) : (
          <p role="status">Opening your workspace…</p>
        )}
      </main>
    )
  const stopChat = () => stopper.current?.abort()
  const empty = !chat && !pending
  const composer = (
    <Composer
      draft={draft}
      setDraft={setDraft}
      send={() => sendChat()}
      busy={busy}
      error={error}
      setError={setError}
      mode={session.mode}
      onAttach={() => fileInput.current?.click()}
      onConnection={() => navigate('settings', 'Connection')}
      onStop={stopChat}
      onFile={handleFile}
    />
  )
  return (
    <div className="app-shell">
      {drawer && <button className="scrim" tabIndex={-1} onClick={() => setDrawer(false)} aria-label="Dismiss navigation" />}
      <aside id="workspace-sidebar" className={'sidebar ' + (drawer ? 'shown' : '')} aria-label="Workspace sidebar">
        <div className="brand-row">
          <button className="brand" disabled={busy} onClick={newChat} aria-label="AskAI home">
            <Mark />
            <span>
              Ask<span className="brand-ai">AI</span>
            </span>
          </button>
          <button
            className="mobile-only icon-button"
            ref={drawerCloser}
            aria-label="Close navigation"
            onClick={() => setDrawer(false)}
          >
            <PanelLeftClose size={18} />
          </button>
        </div>
        <button className="new-chat" disabled={busy} onClick={newChat}>
          <Plus size={18} />
          New chat
        </button>
        <nav aria-label="Workspace tools">
          <button disabled={busy} onClick={() => showDialog('search')}>
            <Search size={17} />
            Search chats<kbd>Ctrl K</kbd>
          </button>
          <button
            className={page === 'tools' || activeTool || (studio[page] && studio[page][2]!=='Study') ? 'active' : ''}
            disabled={busy}
            onClick={() => navigate('tools')}
          >
            <LayoutGrid size={17} />
            AI tools
          </button>
          <button className={studio[page]?.[2]==='Study'?'active':''} disabled={busy} onClick={()=>navigate('ask')}>
            <BookOpen size={17}/> Study studio
          </button>
          <button className={page === 'review' ? 'active' : ''} disabled={busy} onClick={() => navigate('review')}>
            <Layers3 size={17} /> Review queue
            {reviewDue > 0 && (
              <span className="review-badge" aria-label={reviewDue + ' due'}>
                {reviewDue > 99 ? '99+' : reviewDue}
              </span>
            )}
          </button>
          <button
            className={page === 'summary' ? 'active' : ''}
            disabled={busy}
            onClick={() => navigate('summary')}
          >
            <FileText size={17} />
            Summariser
          </button>
          <button
            className={page === 'usage' ? 'active' : ''}
            disabled={busy}
            onClick={() => navigate('usage')}
          >
            <ChartNoAxesColumn size={17} />
            Usage
          </button>
        </nav>
        <div className="history">
          <h2>Recent chats</h2>
          {items.length ? (
            <ul className="history-items" aria-label="Recent conversations">
              {items.map((c) => (
                <li key={c.id} className={'history-row' + (c.id === chat?.id && page === 'chat' ? ' chosen' : '')}>
                  <button className="history-open" disabled={busy} onClick={() => openChat(c)} title={c.title}
                    aria-current={c.id === chat?.id && page === 'chat' ? 'page' : undefined}>
                    <MessageSquare size={15} />
                    <span>{c.title}</span>
                  </button>
                  <button className="history-delete" disabled={busy} onClick={() => showDialog('delete', c)}
                    aria-label={'Delete chat: ' + c.title} title={'Delete chat: ' + c.title}>
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>Your saved chats will appear here.</p>
          )}
        </div>
        <div className="sidebar-bottom">
          <nav>
            <button
              disabled={busy}
              className={page === 'settings' ? 'active' : ''}
              onClick={() => navigate('settings')}
            >
              <Settings2 size={17} />
              Settings
            </button>
          </nav>
          <div className="account">
            <span className="avatar">{user.guest ? <CircleUserRound size={20} /> : user.name[0]}</span>
            <div>
              <b>{user.guest ? 'Guest workspace' : user.name}</b>
              {user.guest ? (
                <button disabled={busy} onClick={() => showDialog('login')}>
                  Sign in <ArrowRight size={12} />
                </button>
              ) : (
                <span>{user.plan} plan</span>
              )}
            </div>
            {!user.guest && (
              <button
                className="icon-button"
                disabled={busy}
                title="Sign out"
                aria-label="Sign out"
                onClick={logout}
              >
                <LogOut size={16} />
              </button>
            )}
          </div>
        </div>
      </aside>
      <main className={'workspace ' + (page === 'chat' && !empty ? 'in-chat' : '')} inert={drawer ? '' : undefined}>
        <header className="topbar">
          <button
            className="mobile-only icon-button"
            ref={drawerOpener}
            aria-label="Open navigation"
            aria-controls="workspace-sidebar"
            aria-expanded={drawer}
            onClick={() => setDrawer(true)}
          >
            <Menu size={20} />
          </button>
          <div className="crumb">
            <span>Workspace</span>
            <ChevronRight size={13} />
            <b>{activeTool?.name || studio[page]?.[0] || names[page]}</b>
          </div>
          <div className="top-controls">
            <button
              className={'mode ' + session.mode}
              onClick={() => navigate('settings', 'Connection')}
              disabled={busy}
            >
              <i />
              {session.presentation ? (session.answered ? 'Gemini replied' : 'Gemini') :
                session.mode === 'demo' ? 'Local demo' : 'Gemini'}
              <ChevronDown size={12} />
            </button>
            <button
              className="icon-button theme"
              onClick={() => setDark(!dark)}
              aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={dark ? 'Light theme' : 'Dark theme'}
            >
              {dark ? <Sun size={18} /> : <Moon size={17} />}
            </button>
          </div>
        </header>
        {page === 'chat' && empty ? (
          <div className="welcome-scroll">
            <div className="welcome">
              <header className="welcome-heading">
                <h1>
                  What’s on your <em>mind?</em>
                </h1>
                <p>Ask a question, work through an idea, or make sense of your notes.</p>
                <div className="welcome-art" aria-hidden="true"><Mark hero /></div>
              </header>
              {composer}
              <div className="starter-heading">
                <h2>Try a prompt</h2>
                <button className="explore-tools" disabled={busy} onClick={() => navigate('tools')}>
                  <LayoutGrid size={15} /> Explore AI tools <ArrowRight size={14} />
                </button>
              </div>
              <div className="starters">
                {starters.map(({ title, detail, icon: Icon, tone, prompt }) => (
                  <button key={title} disabled={busy} onClick={() => sendChat(prompt)}>
                    <div className="starter-icons">
                      <span className={'starter-icon ' + tone}>
                        <Icon size={20} strokeWidth={1.7} />
                      </span>
                      <ArrowUpRight size={15} />
                    </div>
                    <strong>{title}</strong>
                    <small>{detail}</small>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : page === 'chat' ? (
          <>
            <div className="thread-heading">
              <div>
                <MessageSquare size={16} />
                <h1>{chat?.title || 'New conversation'}</h1>
              </div>
              {chat && (
                <div className="actions-wrap" ref={menu}>
                  <button className="delete-chat" disabled={busy} onClick={() => showDialog('delete', chat)}>
                    <Trash2 size={16} /> Delete chat
                  </button>
                  <button
                    className="icon-button"
                    aria-label="Conversation actions"
                    aria-expanded={actions}
                    disabled={busy}
                    onClick={() => setActions(!actions)}
                  >
                    <MoreHorizontal size={20} />
                  </button>
                  {actions && (
                    <div className="action-list">
                      <button onClick={() => showDialog('rename', chat)}>
                        <PencilLine size={15} />
                        Rename
                      </button>
                      <button
                        onClick={() => {
                          exportText(chat, messages)
                          setActions(false)
                        }}
                      >
                        <ArrowDownToLine size={15} />
                        Download TXT
                      </button>
                      <button
                        onClick={() => {
                          setActions(false)
                          window.print()
                        }}
                      >
                        <Printer size={15} />
                        Print / save PDF
                      </button>
                      <button className="danger-text" onClick={() => showDialog('delete', chat)}>
                        <Trash2 size={15} />
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="thread-scroll">
              <Thread messages={messages} pending={pending} name={user.name} streaming={streamText} />
            </div>
            <div className="sticky-compose">{composer}</div>
          </>
        ) : (
          <div className="tool-scroll" key={page}>
            {page === 'tools' ? (
              <ToolsDirectory open={(id) => id === 'chat' ? newChat() : navigate(id)} />
            ) : page === 'review' ? (
              <Review open={navigate} onChange={refreshReview} />
            ) : studio[page] ? (
              <Studio id={page} lab={lab} setLab={setLab} open={navigate} run={runStudio}
                session={session} busy={busy} signIn={()=>showDialog('login')}/>
            ) : activeTool ? (
              <ToolForm tool={activeTool} draft={activeDraft} busy={busy} error={error} session={session}
                change={(next) => {
                  setToolDrafts((previous) => ({ ...previous, [page]: next }))
                  setError('')
                }}
                run={() => send({ kind: 'tool', toolId: activeTool.id, ...activeDraft })}
                back={() => navigate('tools')}
                connect={() => navigate('settings', 'Connection')}
                signIn={() => showDialog('login')}
              />
            ) : page === 'summary' ? (
              <Summariser
                study={()=>{setLab(old=>withSource(old,'study',source));navigate('condense')}}
                source={source}
                setSource={setSource}
                format={format}
                setFormat={setFormat}
                mode={session.mode}
                onPick={() => fileInput.current?.click()}
                onFile={handleFile}
                run={() => send({ kind: 'summary', message: source.text.trim(), format, filename: source.name })}
                busy={busy}
                error={error}
                setError={setError}
              />
            ) : page === 'settings' ? (
              <Settings
                key={section + user.id}
                session={session}
                initialTab={section}
                authenticate={() => showDialog('register')}
              />
            ) : (
              <Usage user={user} />
            )}
            {error && page !== 'summary' && !activeTool && (
              <p className="error page-width" role="alert">
                {error}
              </p>
            )}
          </div>
        )}
      </main>
      <input
        className="hidden"
        ref={fileInput}
        type="file"
        accept=".txt,.md,.markdown,.pdf,image/jpeg,image/png,image/webp"
        onChange={receivedFile}
        aria-label="Choose a text file"
      />
      {['register', 'login'].includes(dialog) && (
        <Auth initial={dialog} close={() => setDialog('')} done={signedIn} guest={user.guest} />
      )}
      {dialog === 'search' && <FindChats close={() => setDialog('')} open={openChat} />}
      {['rename', 'delete'].includes(dialog) && actionChat && (
        <Dialog
          title={dialog === 'rename' ? 'Rename conversation' : 'Delete conversation?'}
          icon={dialog === 'delete' ? Trash2 : PencilLine}
          destructive={dialog === 'delete'}
          close={() => {
            if (!busy) setDialog('')
          }}
        >
          <form className="form" onSubmit={changeConversation}>
            {dialog === 'rename' ? (
              <label>
                Conversation title
                <input
                  autoFocus
                  value={editTitle}
                  maxLength={100}
                  required
                  onChange={(e) => setEditTitle(e.target.value)}
                />
              </label>
            ) : (
              <div className="delete-summary">
                <p className="delete-name"><MessageSquare size={16} /><strong>{actionChat.title}</strong></p>
                <p>This chat and its messages will be permanently deleted from your history.</p>
              </div>
            )}
            {dialogError && (
              <p role="alert" className="error">
                {dialogError}
              </p>
            )}
            <div className="row dialog-actions">
              <button type="button" className="soft-button" disabled={busy} autoFocus={dialog === 'delete'} onClick={() => setDialog('')}>
                Cancel
              </button>
              <button
                className={dialog === 'delete' ? 'danger' : 'primary'}
                disabled={busy || (dialog === 'rename' && !editTitle.trim())}
              >
                {dialog === 'rename' ? 'Save title' : 'Delete conversation'}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
