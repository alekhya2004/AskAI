import { parseStudio } from './studio.js'
import { randomUUID } from 'node:crypto'
import { fail, field, choice, formats, defaults, digest, day, uuidPattern } from './common.js'
import { parseToolTask } from './tool-tasks.js'

export async function ownedChat(sql, id, userId, lock = false) {
  const chat = await sql.one(
    'SELECT id,title,created_at,updated_at FROM conversations WHERE id=? AND user_id=?' +
      (lock ? sql.lock : ''),
    [id, userId]
  )
  if (!chat) fail(404, 'Conversation not found.')
  return chat
}
export async function readChat(sql, id, userId) {
  const chat = await ownedChat(sql, id, userId)
  const messages = await sql.rows(
    'SELECT m.seq_no,m.speaker,m.content,m.engine,m.created_at FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.id=? AND c.user_id=? ORDER BY m.seq_no',
    [id, userId]
  )
  return { chat, messages }
}
const lease = 100_000
export const midnightUTC = (now) => Math.floor(now / day) * day
export const quotaFor = (user, conf) => (user.plan === 'Pro' ? conf.proLimit : conf.freeLimit)

export async function handleTurn({ db, user, config, ai, body, studio = false }) {
  if(studio && (!ai.configured || user.guest)) fail(403,'Sign in to a Gemini-enabled workspace for this tool.')
  const kind = studio ? 'studio' : choice(body.kind, ['chat', 'summary', 'tool'], 'task')
  const task = studio ? parseStudio(body,config) : kind === 'tool' ? parseToolTask(body) : null
  const message = task ? task.message : field(
    body.message,
    kind === 'summary' ? 'Source text' : 'Message',
    kind === 'summary' ? 24000 : 6000
  )
  const format = kind === 'summary' ? choice(body.format, formats, 'summary format') : ''
  const filename = kind === 'summary' && body.filename ? field(body.filename, 'Filename', 160) : ''
  const existingId = body.conversationId || null
  if (existingId && !uuidPattern.test(existingId)) fail(400, 'Invalid conversation ID.')
  const requestId = body.requestId
  if (typeof requestId !== 'string' || !uuidPattern.test(requestId)) fail(400, 'Invalid request ID.')
  const parts = [kind, message, format, filename, existingId]
  if (task) parts.push(task.tool.id, task.options)
  if (studio) {
    if(existingId && task.tool.id!=='ask')fail(400,'Use document chat for follow-ups.')
    parts.push(task.hash)
  }
  const requestType=studio ? task.tool.id : kind
  const fingerprint = digest(JSON.stringify(parts))
  const engine = ai.configured && !user.guest ? 'gemini' : 'demo'
  const attempt = randomUUID()
  const now = Date.now()
  const reserved = await db.write(async (sql) => {
    await sql.one('SELECT id FROM users WHERE id=?' + sql.lock, [user.id])
    await sql.run("DELETE FROM usage_logs WHERE user_id=? AND state='pending' AND created_at < ?", [
      user.id,
      now - lease,
    ])
    const prior = await sql.one(
      'SELECT fingerprint,state,conversation_id FROM usage_logs WHERE user_id=? AND request_id=?',
      [user.id, requestId]
    )
    if (prior) {
      if (prior.fingerprint !== fingerprint) fail(409, 'That request ID belongs to a different draft.')
      if (prior.state !== 'done') fail(409, 'This answer is still being prepared. Try again shortly.')
      if(studio) fail(409,'Already completed. Open Recent chats for the saved text.')
      return { completed: await readChat(sql, prior.conversation_id, user.id) }
    }
    if (existingId) await ownedChat(sql, existingId, user.id)
    const busy = await sql.one("SELECT request_id FROM usage_logs WHERE user_id=? AND state='pending'", [
      user.id,
    ])
    if (busy) fail(409, 'An answer is already being prepared in this account. Try again when it finishes.')
    const { n } = await sql.one('SELECT COUNT(*) AS n FROM usage_logs WHERE user_id=? AND created_at>=?', [
      user.id,
      midnightUTC(now),
    ])
    if (Number(n) >= quotaFor(user, config))
      fail(429, 'Daily request limit reached. Your allowance resets at midnight UTC.')
    if(requestType==='draw'){
      const row=await sql.one("SELECT COUNT(*) AS n FROM usage_logs WHERE user_id=? AND request_type='draw' AND created_at>=?",[user.id,midnightUTC(now)])
      if(Number(row.n)>=config.imageLimit)fail(429,'Daily image allowance reached.')
    }
    const id = existingId || randomUUID()
    await sql.run(
      'INSERT INTO usage_logs(user_id,request_id,attempt_id,fingerprint,conversation_id,request_type,engine,state,created_at) VALUES(?,?,?,?,?,?,?,?,?)',
      [user.id, requestId, attempt, fingerprint, id, requestType, engine, 'pending', now]
    )
    const prefs =
      (await sql.one(
        'SELECT style,answer_length,occupation,interests FROM user_preferences WHERE user_id=?',
        [user.id]
      )) || defaults
    const history = existingId
      ? (
          await sql.rows(
            'SELECT m.speaker,m.content FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.id=? AND c.user_id=? ORDER BY m.seq_no DESC LIMIT 12',
            [id, user.id]
          )
        ).reverse()
      : []
    return { id, prefs, history }
  })
  if (reserved.completed) return reserved.completed
  try {
    const answer = await ai.reply({
      kind,
      task,
      format,
      message,
      engine,
      imageModel: config.imageModel,
      prefs: reserved.prefs,
      history: reserved.history,
    })
    return await db.write(async (sql) => {
      await sql.one('SELECT id FROM users WHERE id=?' + sql.lock, [user.id])
      const log = await sql.one(
        'SELECT attempt_id,state FROM usage_logs WHERE user_id=? AND request_id=?' + sql.lock,
        [user.id, requestId]
      )
      if (!log || log.attempt_id !== attempt || log.state !== 'pending')
        fail(409, 'This request expired. Send your draft again.')
      const id = reserved.id,
        timestamp = Date.now()
      if (existingId) await ownedChat(sql, id, user.id, true)
      else {
        const label = kind === 'summary' ? filename || 'Summary · ' + message : message
        const flat = (task ? task.tool.name + ' · ' + message : label).replace(/\s+/g, ' ').trim()
        const title = flat.length > 55 ? flat.slice(0, 54).trimEnd() + '…' : flat
        await sql.run('INSERT INTO conversations(id,user_id,title,created_at,updated_at) VALUES(?,?,?,?,?)', [
          id,
          user.id,
          title,
          timestamp,
          timestamp,
        ])
      }
      const { last_seq } = await sql.one(
        'SELECT COALESCE(MAX(seq_no),0) AS last_seq FROM messages WHERE conversation_id=?',
        [id]
      )
      const display =
        kind === 'summary' ? format + (filename ? ' · ' + filename : '') + '\n\n' + message : message
      const insert =
        'INSERT INTO messages(conversation_id,seq_no,speaker,content,engine,created_at) VALUES(?,?,?,?,?,?)'
      await sql.run(insert, [id, Number(last_seq) + 1, 'user', task ? task.content : display, engine, timestamp])
      await sql.run(insert, [id, Number(last_seq) + 2, 'assistant', answer.text, engine, timestamp])
      await sql.run('UPDATE conversations SET updated_at=? WHERE id=? AND user_id=?', [
        timestamp,
        id,
        user.id,
      ])
      await sql.run(
        "UPDATE usage_logs SET state='done',tokens_used=? WHERE user_id=? AND request_id=? AND attempt_id=?",
        [answer.tokens, user.id, requestId, attempt]
      )
      const result=await readChat(sql, id, user.id)
      if(studio) {
        result.studio={text:answer.text,activity:answer.activity,links:answer.links,suggestions:answer.suggestions,image:answer.image}
      }
      return result
    })
  } catch (error) {
    await db.write((sql) =>
      sql.run(
        "DELETE FROM usage_logs WHERE user_id=? AND request_id=? AND attempt_id=? AND state='pending'",
        [user.id, requestId, attempt]
      )
    )
    throw error
  }
}
