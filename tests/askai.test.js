import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { openDatabase } from '../backend/database.js'
import { createApp } from '../backend/app.js'
import { createAssistant, modelHistory } from '../backend/assistant.js'
import { httpClient } from './http-client.js'
import { tools, toolDraft } from '../shared/tools.js'

const root = fileURLToPath(new URL('../', import.meta.url))
async function fixture(t, options = {}) {
  const env = { SQLITE_PATH: ':memory:', ...options.env }
  const db = await openDatabase(root, env)
  t.after(() => db.close())
  return { db, call: httpClient(createApp({ root, db, env, ai: options.ai })) }
}
const guest = async (call) => (await call('POST', '/api/session/guest', { body: {} })).cookie
const turn = (call, cookie, properties) =>
  call('POST', '/api/turns', {
    cookie,
    body: { kind: 'chat', message: 'Explain binary search.', requestId: randomUUID(), ...properties },
  })
const creds = { name: 'Demo student', email: 'student@example.test', password: 'a private phrase 123' }

test('Guest upgrade preserves chats, rotates sessions, persists preferences and supports sign-in', async (t) => {
  const { call, db } = await fixture(t)
  const old = await guest(call)
  const first = await turn(call, old)
  assert.equal(first.status, 200)
  const reg = await call('POST', '/api/register', { cookie: old, body: creds })
  assert.equal(reg.status, 201)
  assert.equal(reg.json.user.guest, false)
  assert.match(reg.headers['set-cookie'][0], /HttpOnly/)
  assert.match(reg.headers['set-cookie'][0], /SameSite=Strict/)
  const record = await db.read((s) => s.one('SELECT password_hash FROM users WHERE email=?', [creds.email]))
  assert.match(record.password_hash, /^scrypt1\$/)
  assert.ok(!JSON.stringify(reg.json).includes(record.password_hash))
  assert.equal((await call('GET', '/api/chats', { cookie: old })).status, 401)
  const registered = reg.cookie
  const prefs = { style: 'Tutor', answer_length: 'Brief', occupation: 'BCA', interests: 'React' }
  assert.equal((await call('PUT', '/api/preferences', { cookie: registered, body: prefs })).status, 200)
  assert.equal((await call('POST', '/api/logout', { cookie: registered, body: {} })).status, 200)
  assert.equal(
    (await call('POST', '/api/login', { body: { ...creds, password: 'incorrect password' } })).status,
    401
  )
  const login = await call('POST', '/api/login', { body: creds })
  assert.equal(login.status, 200)
  assert.deepEqual((await call('GET', '/api/preferences', { cookie: login.cookie })).json, prefs)
  assert.equal((await call('GET', '/api/chats', { cookie: login.cookie })).json[0].id, first.json.chat.id)
})
test('Private conversations support follow-up, search, rename and delete', async (t) => {
  const { call } = await fixture(t),
    a = await guest(call),
    b = await guest(call)
  const first = await turn(call, a)
  const id = first.json.chat.id
  const follow = await turn(call, a, { conversationId: id, message: 'Show me the JavaScript code.' })
  assert.equal(follow.json.messages.length, 4)
  assert.match(follow.json.messages[3].content, /function binarySearch/)
  assert.equal((await call('GET', '/api/chats?q=JavaScript', { cookie: a })).json.length, 1)
  assert.deepEqual((await call('GET', '/api/chats', { cookie: b })).json, [])
  assert.equal((await call('GET', '/api/chats/' + id, { cookie: b })).status, 404)
  assert.equal((await call('PATCH', '/api/chats/' + id, { cookie: b, body: { title: 'test' } })).status, 404)
  assert.equal((await turn(call, b, { conversationId: id })).status, 404)
  assert.equal((await call('DELETE', '/api/chats/' + id, { cookie: b, body: {} })).status, 404)
  assert.equal(
    (await call('PATCH', '/api/chats/' + id, { cookie: a, body: { title: 'Arrays' } })).status,
    200
  )
  assert.equal((await call('GET', '/api/chats/' + id, { cookie: a })).json.chat.title, 'Arrays')
  assert.equal((await call('DELETE', '/api/chats/' + id, { cookie: a, body: {} })).status, 200)
  assert.equal((await call('GET', '/api/chats/' + id, { cookie: a })).status, 404)
})
test('Retry IDs prevent duplicate turns and usage; daily limits apply', async (t) => {
  const { call } = await fixture(t, { env: { FREE_DAILY_LIMIT: '1' } }),
    cookie = await guest(call),
    requestId = randomUUID()
  const a = await turn(call, cookie, { requestId }),
    b = await turn(call, cookie, { requestId })
  assert.equal(a.status, 200)
  assert.deepEqual(a.json, b.json)
  assert.equal((await turn(call, cookie, { requestId, message: 'Hello' })).status, 409)
  assert.equal((await turn(call, cookie)).status, 429)
  assert.equal((await call('GET', '/api/usage', { cookie })).json.rows[0].requests, 1)
})
test('Document summaries use supplied text; unavailable demo features consume no allowance', async (t) => {
  const { call } = await fixture(t),
    cookie = await guest(call)
  const text =
    'The library opens on Monday. Readers borrow books for fourteen days. Library members may renew books once. The new catalogue lists every book.'
  const summarize = format => call('POST', '/api/studio', {cookie, body: {
    action:'condense', text, options:{format}, filename:'notes.txt',requestId:randomUUID(),
  }})
  for (const format of ['Overview', 'Five key points', 'Study notes']) {
    const r = await summarize(format)
    assert.equal(r.status, 200)
    assert.match(r.json.messages[0].content, /notes\.txt/)
    assert.match(r.json.messages[1].content, /books|library|Library|catalogue/)
    assert.equal(r.json.messages[1].engine, 'demo')
  }
  assert.equal(
    (await summarize('Plain language')).status,
    422
  )
  assert.equal((await turn(call, cookie, { message: 'An unrelated open-ended question' })).status, 422)
  assert.equal((await call('GET', '/api/usage', { cookie })).json.rows[0].requests, 3)
})
test('Gemini transport sends the profile and context server-side, returns text and tracks actual tokens', async (t) => {
  const requests = []
  const ai = createAssistant(
    { GEMINI_API_KEY: 'test-key', GEMINI_MODEL: 'test-model' },
    async (url, options) => {
      requests.push({ url, options, payload: JSON.parse(options.body) })
      return Response.json({
        candidates: [
          { content: { parts: [{ text: 'private thought', thought: true }, { text: 'Model answer' }] } },
        ],
        usageMetadata: { totalTokenCount: 123 },
      })
    }
  )
  const { call } = await fixture(t, { ai }),
    reg = await call('POST', '/api/register', { body: creds }),
    cookie = reg.cookie
  assert.equal(reg.json.mode, 'gemini')
  assert.ok(!JSON.stringify(reg.json).includes('test-key'))
  const prefs = {
    style: 'Professional',
    answer_length: 'Detailed',
    occupation: 'Student',
    interests: 'Databases',
  }
  await call('PUT', '/api/preferences', { cookie, body: prefs })
  const first = await turn(call, cookie, { message: 'Explain tables.' })
  assert.equal(first.json.messages[1].content, 'Model answer')
  await turn(call, cookie, { message: 'Give me one example.', conversationId: first.json.chat.id })
  assert.deepEqual(
    requests[1].payload.contents.map((x) => x.role),
    ['user', 'model', 'user']
  )
  assert.equal(requests[1].options.headers['x-goog-api-key'], 'test-key')
  assert.match(requests[1].url, /test-model:generateContent$/)
  assert.match(requests[1].payload.systemInstruction.parts[0].text, /Professional.*Detailed/s)
  assert.equal((await call('GET', '/api/usage', { cookie })).json.rows[0].tokens, 246)
  const freshGuest = await guest(call)
  assert.equal((await call('GET', '/api/session', { cookie: freshGuest })).json.mode, 'demo')
  assert.equal(requests.length, 2)
})
test('All five tool examples save independent chats, and retries or invalid drafts do not double-count usage', async (t) => {
  const { call } = await fixture(t)
  const cookie = await guest(call)
  const answerMarkers = {
    'code-generator': /function uniqueNumbers/,
    'code-explainer': /prefix sum/,
    'bug-fixer': /i < values\.length/,
    'email-generator': /Dear Professor Sen,/,
    'text-rewriter': /Friday.*2 pm in Lab 3/s,
  }
  assert.deepEqual(tools.map((tool) => tool.id).sort(), Object.keys(answerMarkers).sort())
  const ids = new Set()
  for (const tool of tools) {
    const payload = { kind: 'tool', toolId: tool.id, ...toolDraft(tool, true), requestId: randomUUID() }
    const result = await turn(call, cookie, payload)
    assert.equal(result.status, 200, tool.name)
    assert.ok(result.json.chat.title.startsWith(tool.name))
    assert.ok(result.json.messages[0].content.includes(payload.message))
    assert.match(result.json.messages[1].content, answerMarkers[tool.id])
    assert.equal(result.json.messages[1].engine, 'demo')
    ids.add(result.json.chat.id)
    assert.deepEqual((await turn(call, cookie, payload)).json, result.json)
    assert.equal((await turn(call, cookie, { ...payload, message: 'A different task' })).status, 409)
  }
  assert.equal(ids.size, 5)
  const base = { kind: 'tool', toolId: 'code-generator', message: tools[0].example }
  for (const invalid of [
    { toolId: 'missing-tool' }, { options: { language: 'unknown' } },
    { options: { language: 3 } }, { options: { other: 'value' } }, { options: null },
    { message: '   ' }, { message: 'x'.repeat(24001) },
  ]) assert.equal((await turn(call, cookie, { ...base, ...invalid })).status, 400)
  assert.equal((await turn(call, cookie, { ...base, message: 'Operating systems' })).status, 422)
  assert.equal((await turn(call, cookie, { ...base, options: { language: 'Python' } })).status, 422)
  const { rows } = (await call('GET', '/api/usage', { cookie })).json
  assert.deepEqual(rows.map((r) => [r.request_type, r.requests, r.tokens]), [['tool', 5, 0]])
})

test('Custom tool forms use distinct instructions on the same Gemini model and keep settings for follow-ups', async (t) => {
  const calls = []
  const ai = createAssistant({ GEMINI_API_KEY: 'fixture', GEMINI_MODEL: 'fixture-model' }, async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) })
    return Response.json({ candidates: [{ content: { parts: [{ text: 'Test response' }] } }], usageMetadata: { totalTokenCount: 17 } })
  })
  const { call } = await fixture(t, { ai })
  const { cookie } = await call('POST', '/api/register', { body: creds })
  const variants = [
    ['code-generator', 'Return the longest word in a list.', { language: 'Python' }, /implementation/],
    ['code-explainer', '    return list(reversed(items))', { language: 'Python', level: 'Intermediate' }, /Trace a small/],
    ['bug-fixer', 'const last = xs => xs[xs.length];', { symptom: 'The final item is undefined', language: 'JavaScript' }, /corrected snippet/],
    ['email-generator', 'Request feedback on the updated draft.', { recipient: 'My editor', tone: 'Formal' }, /subject line/],
    ['text-rewriter', 'We can meet at noon on Tuesday.', { goal: 'Make concise' }, /rewritten passage/],
  ]
  let generation
  const generationId = randomUUID()
  for (const [toolId, message, options, marker] of variants) {
    const payload = { kind: 'tool', toolId, message, options }
    if (toolId === 'code-generator') payload.requestId = generationId
    const result = await turn(call, cookie, payload)
    assert.equal(result.status, 200)
    assert.equal(result.json.messages[1].engine, 'gemini')
    const { url, body } = calls.at(-1)
    assert.match(url, /fixture-model:generateContent$/)
    assert.match(body.systemInstruction.parts[0].text, marker)
    assert.equal(body.contents.length, 1)
    const text = body.contents[0].parts[0].text
    assert.ok(text.endsWith(message))
    for (const value of Object.values(options)) assert.ok(text.includes(value))
    assert.equal(result.json.messages[0].content, text)
    if (toolId === 'code-generator') generation = result.json
  }
  assert.equal(new Set(calls.map((c) => c.body.systemInstruction.parts[0].text)).size, 5)
  const [, message, options] = variants[0]
  assert.equal((await turn(call, cookie, {
    kind: 'tool', toolId: 'code-generator', message, options: { ...options, language: 'Java' }, requestId: generationId,
  })).status, 409)
  assert.equal(calls.length, 5)
  assert.equal((await turn(call, cookie, { conversationId: generation.chat.id, message: 'Explain the function.' })).status, 200)
  assert.equal(calls.at(-1).body.contents[0].parts[0].text, generation.messages[0].content)
  const { rows } = (await call('GET', '/api/usage', { cookie })).json
  assert.equal(rows.find((r) => r.request_type === 'tool').tokens, 5 * 17)
})
test('A failed provider call can be retried; parallel sends share the account allowance safely', async (t) => {
  let release, go
  const blocked = new Promise((resolve) => {
    release = resolve
  })
  const started = new Promise((resolve) => {
    go = resolve
  })
  let attempts = 0
  const ai = {
    configured: false,
    model: 'test',
    reply: async () => {
      attempts++
      if (attempts === 1) {
        go()
        await blocked
        throw Object.assign(Error('Unavailable'), { status: 503 })
      }
      return { text: 'Recovered', tokens: 0 }
    },
  }
  const { call } = await fixture(t, { ai }),
    cookie = await guest(call),
    rid = randomUUID()
  const active = turn(call, cookie, { requestId: rid })
  await started
  assert.equal((await turn(call, cookie)).status, 409)
  release()
  assert.equal((await active).status, 503)
  assert.deepEqual((await call('GET', '/api/chats', { cookie })).json, [])
  assert.deepEqual((await call('GET', '/api/usage', { cookie })).json.rows, [])
  assert.equal((await turn(call, cookie, { requestId: rid })).status, 200)
})
test('Admin totals and Pro allocations use server-assigned registered account IDs', async (t) => {
  const { db, call } = await fixture(t),
    reg = await call('POST', '/api/register', { body: creds }),
    cookie = reg.cookie
  assert.equal((await call('GET', '/api/admin', { cookie })).status, 403)
  const id = reg.json.user.id
  const owner = httpClient(createApp({ root, db, env: { ADMIN_USER_IDS: id, PRO_USER_IDS: id } }))
  assert.equal((await owner('GET', '/api/session', { cookie })).json.user.plan, 'Pro')
  assert.equal((await owner('GET', '/api/usage', { cookie })).json.limit, 250)
  assert.equal((await owner('GET', '/api/admin', { cookie })).json.accounts, 1)
})
test('Input boundaries, private configuration and bounded conversation context', async (t) => {
  const { call } = await fixture(t),
    cookie = await guest(call)
  assert.equal((await call('GET', '/api/chats')).status, 401)
  assert.equal(
    (await call('POST', '/api/session/guest', { body: {}, headers: { Origin: 'https://another.example' } }))
      .status,
    403
  )
  assert.equal((await call('GET', '/backend/.env')).status, 404)
  assert.equal((await turn(call, cookie, { message: 'x'.repeat(6001) })).status, 400)
  const history = Array.from({ length: 20 }, (_, i) => ({
    speaker: i % 2 ? 'assistant' : 'user',
    content: 'x'.repeat(2500),
  }))
  const bounded = modelHistory(history)
  assert.equal(bounded[0].role, 'user')
  assert.equal(bounded.at(-1).role, 'model')
  assert.ok(bounded.length <= 12)
  assert.ok(bounded.reduce((n, x) => n + x.parts[0].text.length, 0) <= 24000)
  const longDocument = modelHistory([
    { speaker: 'user', content: 'First. ' + 'word '.repeat(4795) + 'Ending.' },
    { speaker: 'assistant', content: 'The summary. '.repeat(200) },
  ])
  assert.equal(longDocument.length, 2)
  assert.match(longDocument[0].parts[0].text, /^First\./)
  assert.match(longDocument[0].parts[0].text, /Ending\.$/)
  assert.ok(longDocument.reduce((n, x) => n + x.parts[0].text.length, 0) <= 24000)
})

test('Saved conversations from retired tools can still be searched and opened',async t=>{
  const {db,call}=await fixture(t)
  const cookie=await guest(call)
  const {user}= (await call('GET','/api/session',{cookie})).json
  for(const title of ['Quiz Generator','Web search','Notes Summarizer']){
    const id=randomUUID()
    await db.write(async sql=>{
      const stamp=Date.now()
      await sql.run('INSERT INTO conversations(id,user_id,title,created_at,updated_at) VALUES(?,?,?,?,?)',[id,user.id,title,stamp,stamp])
      await sql.run('INSERT INTO messages(conversation_id,seq_no,speaker,content,engine,created_at) VALUES(?,?,?,?,?,?)',[id,1,'assistant','Saved answer','gemini',stamp])
    })
    const search=await call('GET','/api/chats?q='+encodeURIComponent(title),{cookie})
    assert.equal(search.json[0].id,id)
    const saved=await call('GET','/api/chats/'+id,{cookie})
    assert.equal(saved.json.messages[0].content,'Saved answer')
  }
})
