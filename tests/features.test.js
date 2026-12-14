import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { openDatabase } from '../backend/database.js'
import { createApp } from '../backend/app.js'
import { createAssistant } from '../backend/assistant.js'
import { handleTurn } from '../backend/turns.js'
import { httpClient } from './http-client.js'
import { DAY, INTERVALS, MASTERED_BOX, formatInterval, previewIntervals, schedule } from '../shared/review.js'
import {
  ankiText, cardsCSV, cardsFor, clip, csv, quizCSV, quizCard, quizletText, slug,
} from '../frontend/src/exporters.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const creds = { name: 'Review student', email: 'review@example.test', password: 'a private phrase 123' }
const encoder = new TextEncoder()

async function fixture(t, options = {}) {
  const env = { SQLITE_PATH: ':memory:', ...options.env }
  const db = await openDatabase(root, env)
  t.after(() => db.close())
  const app = createApp({ root, db, env, ai: options.ai })
  return { db, app, call: httpClient(app) }
}
const guest = async (call) => (await call('POST', '/api/session/guest', { body: {} })).cookie
const quizSet = [
  { question: 'Which input suits binary search?', options: ['Unsorted', 'Sorted', 'Empty only', 'Random'], answer: 1, explanation: 'Order lets you discard half.' },
  { question: 'Worst-case time?', options: ['O(log n)', 'O(n)', 'O(n^2)', 'O(1)'], answer: 0, explanation: 'Halving each step.' },
]

// ---------- spaced repetition ----------
test('Leitner schedule: again resets, good advances one box, easy advances two, mastery is capped', () => {
  const now = 1_000_000
  assert.deepEqual(schedule(3, 'again', now), { box: 0, dueAt: now + INTERVALS[0], lapse: true })
  assert.deepEqual(schedule(0, 'good', now), { box: 1, dueAt: now + DAY, lapse: false })
  assert.equal(schedule(1, 'easy', now).box, 3)
  assert.equal(schedule(MASTERED_BOX, 'easy', now).box, MASTERED_BOX)
  assert.equal(schedule(undefined, 'good', now).box, 1)
  assert.equal(schedule(99, 'good', now).box, MASTERED_BOX)
  const waits = INTERVALS.slice(1)
  assert.deepEqual(waits, [...waits].sort((a, b) => a - b), 'waits never shrink as items improve')
  assert.deepEqual(previewIntervals(0), { again: '10 min', good: '1 day', easy: '3 days' })
  assert.equal(formatInterval(16 * DAY), '2 weeks')
  assert.equal(formatInterval(35 * DAY), '5 weeks')
  assert.equal(formatInterval(90 * DAY), '3 months')
})

test('Review queue API: add, dedupe, due list, grading, scoping and validation', async (t) => {
  const { call } = await fixture(t)
  const a = await guest(call), b = await guest(call)
  const cards = quizSet.map((q) => ({ activity: 'practice', ...quizCard(q) }))
  const added = await call('POST', '/api/review/items', { cookie: a, body: { topic: 'Binary search', items: cards } })
  assert.equal(added.status, 201)
  assert.equal(added.json.added, 2)
  assert.deepEqual([added.json.stats.total, added.json.stats.due, added.json.stats.mastered], [2, 2, 0])

  const again = await call('POST', '/api/review/items', { cookie: a, body: { topic: 'Binary search', items: [cards[0]] } })
  assert.equal(again.json.added, 0, 'the same question is not duplicated')
  assert.equal(again.json.stats.total, 2)

  const queue = (await call('GET', '/api/review/queue', { cookie: a })).json
  assert.equal(queue.items.length, 2)
  const first = queue.items.find((item) => /Which input suits binary search\?/.test(item.front))
  const second = queue.items.find((item) => item !== first)
  assert.ok(first && second)
  assert.equal((await call('GET', '/api/review/queue', { cookie: b })).json.items.length, 0, 'other accounts see nothing')
  assert.equal((await call('POST', `/api/review/${first.id}/grade`, { cookie: b, body: { grade: 'good' } })).status, 404)

  const good = await call('POST', `/api/review/${first.id}/grade`, { cookie: a, body: { grade: 'good' } })
  assert.equal(good.json.box, 1)
  assert.ok(good.json.dueAt > Date.now() + DAY - 5000)
  assert.equal(good.json.stats.due, 1)
  const easy = await call('POST', `/api/review/${second.id}/grade`, { cookie: a, body: { grade: 'easy' } })
  assert.equal(easy.json.box, 2)
  assert.equal(easy.json.stats.due, 0)
  assert.ok(easy.json.stats.nextDueAt > Date.now())
  assert.equal((await call('GET', '/api/review/queue', { cookie: a })).json.items.length, 0)

  // Missing a scheduled item again sends it straight back to the queue.
  await call('POST', '/api/review/items', { cookie: a, body: { topic: 'Binary search', items: [cards[0]] } })
  const back = (await call('GET', '/api/review/queue', { cookie: a })).json
  assert.equal(back.items.length, 1)
  assert.equal(back.items[0].box, 0)
  assert.equal(back.items[0].lapses, 2, "each re-miss counts as a lapse")

  assert.equal((await call('POST', `/api/review/${first.id}/grade`, { cookie: a, body: { grade: 'perfect' } })).status, 400)
  assert.equal((await call('POST', '/api/review/not-a-uuid/grade', { cookie: a, body: { grade: 'good' } })).status, 404)
  assert.equal((await call('POST', '/api/review/items', { cookie: a, body: { topic: 'x', items: [] } })).status, 400)
  assert.equal((await call('POST', '/api/review/items', { cookie: a, body: { topic: 'x', items: [{ activity: 'viva', front: 'q', back: 'a' }] } })).status, 400)
  assert.equal((await call('POST', '/api/review/items', { cookie: a, body: { topic: 'x', items: Array.from({ length: 51 }, () => cards[0]) } })).status, 400)
  assert.equal((await call('GET', '/api/review/stats')).status, 401)

  const removed = await call('DELETE', `/api/review/${first.id}`, { cookie: a, body: {} })
  assert.equal(removed.json.stats.total, 1)
})

// ---------- exports ----------
test('Exports escape quotes, newlines and spreadsheet formulas, and keep one line per card', () => {
  const cards = [{ front: 'Define "stack"\nin one line', back: '=HYPERLINK("http://x")' }, { front: 'Tab\there', back: '<b>LIFO</b> & more' }]
  const sheet = cardsCSV(cards)
  assert.ok(sheet.startsWith('\uFEFF"Front","Back"\r\n'))
  assert.ok(sheet.includes('"Define ""stack""\nin one line"'))
  assert.ok(sheet.includes(`"'=HYPERLINK(""http://x"")"`), 'formula cells are neutralised')
  assert.equal(csv([['-5', '+1', '@x', 'plain']]), '\uFEFF"\'-5","\'+1","\'@x","plain"\r\n')

  const quizlet = quizletText(cards).trim().split('\n')
  assert.equal(quizlet.length, 2)
  assert.equal(quizlet[0].split('\t').length, 2)
  assert.equal(quizlet[0], 'Define "stack" / in one line\t=HYPERLINK("http://x")')
  assert.equal(quizlet[1].split('\t').length, 2, 'tabs inside a field never add a column')

  const anki = ankiText(cards).split('\n')
  assert.deepEqual(anki.slice(0, 2), ['#separator:tab', '#html:true'])
  assert.equal(anki[2], 'Define "stack"<br>in one line\t=HYPERLINK("http://x")')
  assert.ok(anki[3].endsWith('&lt;b&gt;LIFO&lt;/b&gt; &amp; more'))
})

test('Quiz questions export as cards and as a column-per-option sheet', () => {
  const [card] = cardsFor('practice', { questions: quizSet })
  assert.equal(card.front, 'Which input suits binary search?\n\nA. Unsorted\nB. Sorted\nC. Empty only\nD. Random')
  assert.equal(card.back, 'B. Sorted\n\nOrder lets you discard half.')
  const rows = quizCSV(quizSet).split('\r\n')
  assert.equal(rows[0], '\uFEFF"Number","Question","A","B","C","D","Answer","Explanation"')
  assert.equal(rows[2], '"2","Worst-case time?","O(log n)","O(n)","O(n^2)","O(1)","A","Halving each step."')
  assert.deepEqual(cardsFor('flash', { cards: [{ front: 'F', back: 'B', extra: 1 }] }), [{ front: 'F', back: 'B' }])
  assert.equal(clip('x'.repeat(2000), 1200).length, 1200)
  assert.equal(slug('Binary search: notes!/\\'), 'Binary-search-notes')
  assert.equal(slug('???'), 'AskAI-study-set')
})

// ---------- streaming ----------
const sse = (text, total) =>
  'data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }], ...(total ? { usageMetadata: { totalTokenCount: total } } : {}) }) + '\n\n'
const modelList = () => Response.json({ models: [{ name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] }] })
function streamingTransport(events, { hold = false, seen = {} } = {}) {
  return async (url, options) => {
    if (options.method !== 'POST') return modelList()
    seen.url = url
    seen.body = JSON.parse(options.body)
    const bytes = encoder.encode(events.join(''))
    let sent = 0
    return new Response(new ReadableStream({
      start(controller) {
        options.signal.addEventListener('abort', () => {
          seen.aborted = true
          controller.error(new DOMException('aborted', 'AbortError'))
        })
      },
      async pull(controller) {
        if (sent >= bytes.length) {
          if (!hold) controller.close()
          else await new Promise(() => {})
          return
        }
        const piece = bytes.slice(sent, sent + 19) // split SSE lines across chunks
        sent += piece.length
        controller.enqueue(piece)
        await new Promise((resolve) => setTimeout(resolve, 2))
      },
    }), { headers: { 'Content-Type': 'text/event-stream' } })
  }
}
const prefs = { style: 'Friendly', answer_length: 'Balanced', occupation: '', interests: '' }

test('Gemini streaming delivers text in order, survives split chunks and reports tokens', async () => {
  const seen = {}
  const ai = createAssistant({ GEMINI_API_KEY: 'k', GEMINI_MODEL: 'auto' },
    streamingTransport([sse('Binary '), sse('search ', 0), sse('halves the list.', 31)], { seen }))
  const chunks = []
  const answer = await ai.reply({ kind: 'chat', engine: 'gemini', message: 'Explain', prefs, history: [], onChunk: (c) => chunks.push(c) })
  assert.deepEqual(chunks, ['Binary ', 'search ', 'halves the list.'])
  assert.equal(answer.text, 'Binary search halves the list.')
  assert.equal(answer.tokens, 31)
  assert.match(seen.url, /:streamGenerateContent\?alt=sse$/)
  assert.equal(seen.body.contents.at(-1).parts[0].text, 'Explain')
})

test('Without a stream callback the normal one-shot request is still used', async () => {
  let url
  const ai = createAssistant({ GEMINI_API_KEY: 'k' }, async (u, o) => {
    if (o.method !== 'POST') return modelList()
    url = u
    return Response.json({ candidates: [{ content: { parts: [{ text: 'whole answer' }] } }], usageMetadata: { totalTokenCount: 9 } })
  })
  const answer = await ai.reply({ kind: 'chat', engine: 'gemini', message: 'Hi', prefs, history: [] })
  assert.equal(answer.text, 'whole answer')
  assert.match(url, /:generateContent$/)
})

test('An empty stream is reported instead of saving a blank answer', async () => {
  const ai = createAssistant({ GEMINI_API_KEY: 'k' }, streamingTransport([sse('   ')]))
  await assert.rejects(ai.reply({ kind: 'chat', engine: 'gemini', message: 'Hi', prefs, history: [], onChunk() {} }), { status: 422 })
})

async function register(call) {
  const reg = await call('POST', '/api/register', { body: creds })
  assert.equal(reg.status, 201)
  return reg.cookie
}
const ndjson = (bytes) => Buffer.from(bytes).toString().trim().split('\n').map((line) => JSON.parse(line))

test('POST /api/turns/stream streams events, saves the chat and counts one request', async (t) => {
  const ai = createAssistant({ GEMINI_API_KEY: 'k' }, streamingTransport([sse('Hello '), sse('there', 12)]))
  const { call } = await fixture(t, { ai })
  const cookie = await register(call)
  const requestId = randomUUID()
  const res = await call('POST', '/api/turns/stream', { cookie, body: { kind: 'chat', message: 'Say hello', requestId } })
  assert.equal(res.status, 200)
  assert.match(res.headers['content-type'], /application\/x-ndjson/)
  const events = ndjson(res.bytes)
  assert.deepEqual(events.slice(0, -1).map((e) => e.type), events.slice(0, -1).map(() => 'delta'))
  assert.equal(events.filter((e) => e.type === 'delta').map((e) => e.text).join(''), 'Hello there')
  const done = events.at(-1)
  assert.equal(done.type, 'done')
  assert.equal(done.result.messages.at(-1).content, 'Hello there')
  assert.equal(done.result.messages.at(-1).engine, 'gemini')
  assert.equal((await call('GET', '/api/chats', { cookie })).json.length, 1)
  assert.equal((await call('GET', '/api/usage', { cookie })).json.rows[0].requests, 1)
  // Retrying the same request ID returns the saved chat rather than charging again.
  const retry = await call('POST', '/api/turns/stream', { cookie, body: { kind: 'chat', message: 'Say hello', requestId } })
  assert.equal(ndjson(retry.bytes).at(-1).result.chat.id, done.result.chat.id)
  assert.equal((await call('GET', '/api/usage', { cookie })).json.rows[0].requests, 1)
})

test('Stream endpoint keeps normal HTTP errors for bad requests and signed-out users', async (t) => {
  const ai = createAssistant({ GEMINI_API_KEY: 'k' }, streamingTransport([sse('x')]))
  const { call } = await fixture(t, { ai })
  assert.equal((await call('POST', '/api/turns/stream', { body: { kind: 'chat', message: 'x', requestId: randomUUID() } })).status, 401)
  const cookie = await register(call)
  const bad = await call('POST', '/api/turns/stream', { cookie, body: { kind: 'chat', message: '', requestId: randomUUID() } })
  assert.equal(bad.status, 400)
  assert.match(bad.json.error, /Message must be/)
  const noCsrf = await call('POST', '/api/turns/stream', { cookie, body: { kind: 'chat', message: 'x', requestId: randomUUID() }, headers: { 'X-AskAI-Request': '0' } })
  assert.equal(noCsrf.status, 403)
})

test('A model failure during streaming arrives as an error event and releases the request', async (t) => {
  const ai = createAssistant({ GEMINI_API_KEY: 'k' }, async (url, options) =>
    options.method !== 'POST' ? modelList() : Response.json({}, { status: 503 }))
  const { call } = await fixture(t, { ai })
  const cookie = await register(call)
  const res = await call('POST', '/api/turns/stream', { cookie, body: { kind: 'chat', message: 'Hi', requestId: randomUUID() } })
  assert.equal(res.status, 503)
  assert.match(res.json.error, /temporarily unavailable/)
  assert.deepEqual((await call('GET', '/api/usage', { cookie })).json.rows, [])
})

test('Stopping a stream aborts Gemini, saves nothing and frees the request ID', async (t) => {
  const seen = {}
  const ai = createAssistant({ GEMINI_API_KEY: 'k' }, streamingTransport([sse('Partial ')], { hold: true, seen }))
  const { db, app, call } = await fixture(t, { ai })
  const cookie = await register(call)
  const server = app.listen(0, '127.0.0.1')
  t.after(() => server.close())
  await new Promise((resolve) => server.once('listening', resolve))
  const base = 'http://127.0.0.1:' + server.address().port
  const requestId = randomUUID()
  const body = { kind: 'chat', message: 'Write a long essay', requestId }
  const stop = new AbortController()
  const response = await fetch(base + '/api/turns/stream', {
    method: 'POST', signal: stop.signal,
    headers: { 'Content-Type': 'application/json', 'X-AskAI-Request': '1', Cookie: cookie },
    body: JSON.stringify(body),
  })
  const reader = response.body.getReader()
  const first = JSON.parse(Buffer.from((await reader.read()).value).toString().trim().split('\n')[0])
  assert.deepEqual(first, { type: 'delta', text: 'Partial ' })
  stop.abort()
  await assert.rejects(reader.read(), { name: 'AbortError' })
  for (let i = 0; i < 100 && !seen.aborted; i++) await new Promise((r) => setTimeout(r, 20))
  assert.ok(seen.aborted, 'the request to Gemini was cancelled')
  let pending = 1
  for (let i = 0; i < 100 && pending; i++) {
    await new Promise((r) => setTimeout(r, 20))
    pending = (await db.read((s) => s.one("SELECT COUNT(*) AS n FROM usage_logs WHERE state='pending'"))).n
  }
  assert.equal(pending, 0, 'the pending request was released')
  assert.deepEqual((await call('GET', '/api/chats', { cookie })).json, [], 'no partial chat is stored')
  assert.deepEqual((await call('GET', '/api/usage', { cookie })).json.rows, [], 'a stopped answer is not counted')
})

test('handleTurn passes the abort signal through and can be retried with the same ID', async (t) => {
  const { db } = await fixture(t)
  const id = randomUUID()
  await db.write((s) => s.run('INSERT INTO users(id,name,email,created_at) VALUES(?,?,?,?)', [id, 'T', 't@example.test', Date.now()]))
  const user = { id, guest: false, plan: 'Free' }
  const config = { freeLimit: 25, proLimit: 250 }
  const stop = new AbortController()
  const requestId = randomUUID()
  const body = { kind: 'chat', message: 'Hello', requestId }
  const waiting = handleTurn({
    db, user, config, body, signal: stop.signal,
    ai: { configured: true, reply: ({ signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('gone'), { status: 499 })))) },
  })
  setTimeout(() => stop.abort(), 20)
  await assert.rejects(waiting, { status: 499 })
  const result = await handleTurn({ db, user, config, body, ai: { configured: true, reply: async () => ({ text: 'ok', tokens: 3 }) } })
  assert.equal(result.messages.at(-1).content, 'ok')
})
