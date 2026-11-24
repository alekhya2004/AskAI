import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { parseEnv } from 'node:util'
import { createAssistant } from '../backend/assistant.js'
import { assistantForConfig } from '../backend/gemini-config.js'
import { createApp } from '../backend/app.js'
import { openDatabase } from '../backend/database.js'
import { httpClient } from './http-client.js'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { saveKey } from '../scripts/connect-gemini.mjs'

test('Automatic model selection uses an advertised text model, follows pages and reuses the choice', async () => {
  const seen = []
  const ai = createAssistant({ GEMINI_API_KEY: 'test-config' }, async (url, options) => {
    seen.push(url)
    if (options.method === 'POST')
      return Response.json({ candidates: [{ content: { parts: [{ text: 'Ready' }] } }] })
    if (!url.includes('pageToken'))
      return Response.json({
        models: [{ name: 'models/gemini-8-flash', supportedGenerationMethods: ['embedContent'] }],
        nextPageToken: 'p2',
      })
    return Response.json({
      models: [
        { name: 'models/gemini-2.5-flash-lite', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-5-flash-preview', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'] },
      ],
    })
  })
  const input = { engine: 'gemini', message: 'Hello', kind: 'chat', prefs: {}, history: [] }
  await ai.reply(input)
  await ai.reply(input)
  assert.equal(ai.model, 'gemini-3.5-flash-lite')
  assert.equal(seen.length, 4)
  assert.match(seen.at(-1), /3.5-flash-lite:generateContent$/)
})
test('Provider quota and empty responses give actionable errors', async () => {
  const input = { engine: 'gemini', message: 'Hello', kind: 'chat', prefs: {}, history: [] }
  for (const [response, status] of [
    [new Response(null, { status: 429 }), 429],
    [Response.json({ candidates: [] }), 422],
  ]) {
    const ai = createAssistant(
      { GEMINI_API_KEY: 'test-config', GEMINI_MODEL: 'test-model' },
      async () => response
    )
    await assert.rejects(ai.reply(input), (error) => error.status === status)
  }
})
test('Key setup creates the backend configuration and preserves other settings on replacement', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'askai-config-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await writeFile(join(directory, '.env.example'), '# local settings\r\nGEMINI_API_KEY=\r\nPORT=4300\r\n')
  await saveKey(directory, 'test-placeholder-A')
  await saveKey(directory, 'test-placeholder-B')
  const config = await readFile(join(directory, '.env'), 'utf8')
  assert.equal(parseEnv(config).GEMINI_API_KEY, 'test-placeholder-B')
  assert.equal(parseEnv(config).PORT, '4300')
  assert.equal(config.split('GEMINI_API_KEY=').length, 2)
  await assert.rejects(saveKey(directory, 'one\ntwo'))
  assert.equal(await readFile(join(directory, '.env'), 'utf8'), config)
})

test('Saving a key while AskAI is open switches the same signed-in session and its next turn to Gemini', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'askai-key-change-'))
  const filename = join(directory, '.env')
  const root = fileURLToPath(new URL('../', import.meta.url))
  const db = await openDatabase(root, { SQLITE_PATH: ':memory:' })
  t.after(async () => {
    await db.close()
    await rm(directory, { recursive: true, force: true })
  })
  await writeFile(join(directory, '.env.example'), 'GEMINI_API_KEY=\nGEMINI_MODEL=test-model\n')
  const observed = []
  const getAssistant = assistantForConfig(filename, {}, async (_url, options) => {
    observed.push(options.headers['x-goog-api-key'])
    return Response.json({ candidates: [{ content: { parts: [{ text: 'Connected' }] } }] })
  })
  const call = httpClient(createApp({ db, root, env: {}, getAssistant }))
  const { cookie } = await call('POST', '/api/register', {
    body: { name: 'Test', email: 'config@example.test', password: 'ephemeral test account' },
  })
  const session = async () => (await call('GET', '/api/session', { cookie })).json
  const turn = async () =>
    (
      await call('POST', '/api/turns', {
        cookie,
        body: { kind: 'chat', message: 'Test the connection.', requestId: randomUUID() },
      })
    ).json
  assert.equal((await session()).mode, 'demo')
  await saveKey(directory, 'first-test-placeholder')
  assert.equal((await session()).mode, 'gemini')
  assert.equal((await turn()).messages[1].content, 'Connected')
  await saveKey(directory, 'second-test-placeholder')
  assert.equal((await turn()).messages[1].engine, 'gemini')
  assert.deepEqual(observed, ['first-test-placeholder', 'second-test-placeholder'])
  const guest = await call('POST', '/api/session/guest', { body: {} })
  assert.equal(guest.json.connected, true)
  assert.equal(guest.json.mode, 'demo')
  await rm(filename)
  assert.equal((await session()).connected, false)
  assert.equal((await session()).mode, 'demo')
})
