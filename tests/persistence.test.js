import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { openDatabase } from '../backend/database.js'
import { createApp } from '../backend/app.js'
import { httpClient } from './http-client.js'

test('Closing and reopening the SQLite database preserves the session, chat order and usage', async () => {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const directory = await mkdtemp(join(tmpdir(), 'askai-restart-'))
  const env = { SQLITE_PATH: join(directory, 'data', 'askai.sqlite') }
  let db
  try {
    db = await openDatabase(root, env)
    let call = httpClient(createApp({ root, db, env }))
    const { cookie } = await call('POST', '/api/session/guest', { body: {} })
    const first = await call('POST', '/api/turns', {
      cookie, body: { kind: 'chat', message: 'Explain binary search.', requestId: randomUUID() }
    })
    assert.equal(first.status, 200)
    await db.close()
    db = undefined
    db = await openDatabase(root, env)
    call = httpClient(createApp({ root, db, env }))
    const reopened = await call('GET', '/api/chats/' + first.json.chat.id, { cookie })
    assert.deepEqual(reopened.json, first.json)
    assert.equal((await call('GET', '/api/usage', { cookie })).json.rows[0].requests, 1)
  } finally {
    await db?.close()
    await rm(directory, { recursive: true, force: true })
  }
})
