import { servePreview } from './preview.js'
import express from 'express'
import { randomBytes, randomUUID } from 'node:crypto'
import { join } from 'node:path'
import {
  accountView,
  choice,
  day,
  defaults,
  digest,
  emailAddress,
  fail,
  field,
  getToken,
  hashPassword,
  lengths,
  limitConfig,
  styles,
  throttle,
  verifyPassword,
} from './common.js'
import { createAssistant } from './assistant.js'
import { handleTurn, midnightUTC, ownedChat, quotaFor, readChat } from './turns.js'
import { reviewRouter } from './review.js'

export function createApp({ db, root, env = process.env, ai, getAssistant, presenterId }) {
  if (!getAssistant) {
    const fixedAssistant = ai || createAssistant(env)
    getAssistant = () => fixedAssistant
  }
  const app = express(),
    config = { ...limitConfig(env), images: env.ENABLE_IMAGE_GENERATION==='true',
      imageModel: env.GEMINI_IMAGE_MODEL?.trim()||'gemini-nano-banana-2.1',
      imageLimit:/^[1-9]\d{0,2}$/.test(env.IMAGE_DAILY_LIMIT)?Number(env.IMAGE_DAILY_LIMIT):3 }
  app.disable('x-powered-by')
  app.get('/api/code-preview',servePreview)
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
    })
    next()
  })
  const api = express.Router()
  app.use('/api', api)
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (!['GET', 'HEAD'].includes(req.method)) {
      if (
        req.get('X-AskAI-Request') !== '1' ||
        !req.is('application/json') ||
        req.get('sec-fetch-site') === 'cross-site'
      ) {
        return res.status(403).json({ error: 'Use the AskAI application for this action.' })
      }
      const origin = req.get('origin')
      if (origin && !['http://' + req.get('host'), 'https://' + req.get('host')].includes(origin)) {
        return res.status(403).json({ error: 'This request came from another origin.' })
      }
    }
    next()
  })

  api.use(async (req, _res, next) => {
    const token = getToken(req)
    const row =
      token &&
      (await db.read((sql) =>
        sql.one(
          'SELECT u.id,u.name,u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?',
          [token, Date.now()]
        )
      ))
    req.account = accountView(presenterId && row?.id !== presenterId ? null : row, config)
    next()
  })
  const small = express.json({limit:'160kb'})
  api.use((req,res,next)=>req.path==='/studio' ? next() : small(req,res,next))
  async function loginSession(sql, req, id) {
    const token = randomBytes(32).toString('hex')
    const old = getToken(req)
    if (old) await sql.run('DELETE FROM sessions WHERE token_hash=?', [old])
    await sql.run('DELETE FROM sessions WHERE expires_at<=?', [Date.now()])
    await sql.run('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)', [
      digest(token),
      id,
      Date.now() + day * 14,
    ])
    return token
  }
  const cookie = { httpOnly: true, sameSite: 'strict', secure: env.COOKIE_SECURE === 'true', path: '/' }
  function setSession(res, token) {
    res.cookie('askai_session', token, { ...cookie, maxAge: day * 14 })
  }
  function state(account) {
    const ai = getAssistant()
    return {
      user: account,
      ...(presenterId ? { presentation: true } : {}),
      connected: ai.configured,
      images: config.images,
      mode: ai.configured && account && !account.guest ? 'gemini' : 'demo',
      model: ai.model,
    }
  }
  api.get('/health', (_req, res) => res.json({ ok: true }))
  api.get('/session', (req, res) => res.json(state(req.account)))
  api.post('/session/guest', throttle(60, 10 * 60_000), async (req, res) => {
    if (presenterId) fail(403, 'Sign in with the presenter password.')
    if (req.account) return res.json(state(req.account))
    const id = randomUUID(),
      u = { id, name: 'Guest', email: null }
    const token = await db.write(async (sql) => {
      await sql.run('INSERT INTO users(id,name,created_at) VALUES(?,?,?)', [id, u.name, Date.now()])
      return loginSession(sql, req, id)
    })
    setSession(res, token)
    res.status(201).json(state(accountView(u, config)))
  })
  const authRate = throttle(15, 10 * 60_000)
  api.post('/register', authRate, async (req, res) => {
    if (presenterId) fail(403, 'Registration is closed for this presentation.')
    if (req.account && !req.account.guest) fail(409, 'Sign out before creating another account.')
    const email = emailAddress(req.body.email),
      name = field(req.body.name, 'Name', 80)
    const hash = await hashPassword(req.body.password)
    const id = req.account?.id || randomUUID()
    const token = await db.write(async (sql) => {
      if (await sql.one('SELECT id FROM users WHERE email=?', [email]))
        fail(409, 'That email is already registered. Sign in to continue.')
      if (req.account) {
        const guest = await sql.one('SELECT email FROM users WHERE id=?' + sql.lock, [id])
        if (!guest || guest.email) fail(409, 'This account has already been registered.')
        await sql.run('UPDATE users SET name=?,email=?,password_hash=? WHERE id=?', [name, email, hash, id])
        await sql.run('DELETE FROM sessions WHERE user_id=?', [id])
      } else
        await sql.run('INSERT INTO users(id,name,email,password_hash,created_at) VALUES(?,?,?,?,?)', [
          id,
          name,
          email,
          hash,
          Date.now(),
        ])
      return loginSession(sql, req, id)
    })
    setSession(res, token)
    res.status(201).json(state(accountView({ id, name, email }, config)))
  })
  api.post('/login', authRate, async (req, res) => {
    const user = await db.read((sql) => presenterId
      ? sql.one('SELECT id,name,email,password_hash FROM users WHERE id=?', [presenterId])
      : sql.one('SELECT id,name,email,password_hash FROM users WHERE email=?', [emailAddress(req.body.email)])
    )
    if (!(await verifyPassword(req.body.password, user?.password_hash)))
      fail(401, presenterId ? 'Incorrect presenter password.' : 'Email or password is incorrect.')
    setSession(res, await db.write((sql) => loginSession(sql, req, user.id)))
    res.json(state(accountView(user, config)))
  })
  api.post('/logout', async (req, res) => {
    await db.write((sql) => sql.run('DELETE FROM sessions WHERE token_hash=?', [getToken(req)]))
    res.clearCookie('askai_session', cookie).json({ ok: true })
  })
  api.use((req, res, next) =>
    req.account ? next() : res.status(401).json({ error: 'Your session has ended. Sign in again.' })
  )
  api.get('/preferences', async (req, res) =>
    res.json(
      (await db.read((sql) =>
        sql.one('SELECT style,answer_length,occupation,interests FROM user_preferences WHERE user_id=?', [
          req.account.id,
        ])
      )) || defaults
    )
  )
  api.put('/preferences', async (req, res) => {
    const { style, answer_length, occupation, interests } = req.body
    const values = [
      choice(style, styles, 'response style'),
      choice(answer_length, lengths, 'answer length'),
      field(occupation, 'Occupation', 100, 0),
      field(interests, 'Interests', 300, 0),
    ]
    await db.write(async (sql) => {
      await sql.one('SELECT id FROM users WHERE id=?' + sql.lock, [req.account.id])
      await sql.run('DELETE FROM user_preferences WHERE user_id=?', [req.account.id])
      await sql.run(
        'INSERT INTO user_preferences(style,answer_length,occupation,interests,user_id) VALUES(?,?,?,?,?)',
        [...values, req.account.id]
      )
    })
    res.json({ ok: true })
  })
  api.get('/chats', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 150) : ''
    let query = 'SELECT c.id,c.title,c.created_at,c.updated_at FROM conversations c WHERE c.user_id=?'
    const args = [req.account.id]
    if (q) {
      query +=
        ' AND (INSTR(LOWER(c.title),LOWER(?))>0 OR EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id=c.id AND INSTR(LOWER(m.content),LOWER(?))>0))'
      args.push(q, q)
    }
    res.json(await db.read((sql) => sql.rows(query + ' ORDER BY c.updated_at DESC,c.id', args)))
  })
  api.get('/chats/:id', async (req, res) =>
    res.json(await db.read((sql) => readChat(sql, req.params.id, req.account.id)))
  )
  api.patch('/chats/:id', async (req, res) => {
    const title = field(req.body.title, 'Title', 100)
    await db.write(async (sql) => {
      await ownedChat(sql, req.params.id, req.account.id, true)
      await sql.run('UPDATE conversations SET title=?,updated_at=? WHERE id=? AND user_id=?', [
        title,
        Date.now(),
        req.params.id,
        req.account.id,
      ])
    })
    res.json({ ok: true })
  })
  api.delete('/chats/:id', async (req, res) => {
    await db.write(async (sql) => {
      await ownedChat(sql, req.params.id, req.account.id, true)
      await sql.run('DELETE FROM conversations WHERE id=? AND user_id=?', [req.params.id, req.account.id])
    })
    res.json({ ok: true })
  })
  const upload = express.json({limit:'9mb'})
  api.post('/studio', throttle(30,60_000), (req,res,next)=>{
    const parse = req.account.guest || !getAssistant().configured ? small : upload
    parse(req,res,next)
  }, async (req,res)=>{
    if(!req.body || typeof req.body!=='object')fail(400,'Missing studio request.')
    res.json(await handleTurn({db,config,ai:getAssistant(),user:req.account,body:req.body,studio:true}))
  })
  api.get('/study', async (req,res)=>{
    const rows=await db.read(sql=>sql.rows('SELECT id,activity,topic,score,total,created_at FROM study_results WHERE user_id=? ORDER BY created_at DESC LIMIT 100',[req.account.id]))
    res.json(rows)
  })
  api.post('/study',throttle(60,60_000),async(req,res)=>{
    const {score,total,activity,topic}=req.body||{}
    choice(activity,['practice','flash','viva'],'activity')
    if(!Number.isInteger(total)||total<1||total>100||!Number.isInteger(score)||score<0||score>total)
      fail(400,'Invalid study score.')
    const name=field(topic,'Activity title',100)
    await db.write(sql=>sql.run('INSERT INTO study_results(id,user_id,activity,topic,score,total,created_at) VALUES(?,?,?,?,?,?,?)',
      [randomUUID(),req.account.id,activity,name,score,total,Date.now()]))
    res.status(201).json({ok:true})
  })
  api.post('/turns', throttle(90, 60_000), async (req, res) =>
    res.json(await handleTurn({ db, config, ai: getAssistant(), user: req.account, body: req.body }))
  )
  // Streams the answer as newline-delimited JSON. Closing the connection stops Gemini and releases the request.
  api.post('/turns/stream', throttle(90, 60_000), async (req, res) => {
    const stop = new AbortController()
    res.on('close', () => {
      if (!res.writableFinished) stop.abort()
    })
    const send = (event) => {
      if (res.destroyed || res.writableEnded) return
      if (!res.headersSent)
        res.status(200).set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'X-Accel-Buffering': 'no' })
      res.write(JSON.stringify(event) + '\n')
    }
    try {
      const result = await handleTurn({
        db,
        config,
        ai: getAssistant(),
        user: req.account,
        body: req.body,
        signal: stop.signal,
        onChunk: (text) => send({ type: 'delta', text }),
      })
      send({ type: 'done', result })
    } catch (error) {
      if (!res.headersSent) throw error
      const status = Number(error.status) || 500
      send({
        type: 'error',
        status,
        error: status === 500 ? 'The server could not complete this request. Please try again.' : error.message,
      })
    }
    res.end()
  })
  api.use('/review', reviewRouter({ db }))
  api.get('/usage', async (req, res) => {
    const start = midnightUTC(Date.now())
    const rows = await db.read((sql) =>
      sql.rows(
        "SELECT request_type,engine,COUNT(*) AS requests,COALESCE(SUM(tokens_used),0) AS tokens FROM usage_logs WHERE user_id=? AND state='done' AND created_at>=? GROUP BY request_type,engine",
        [req.account.id, start]
      )
    )
    res.json({ rows, limit: quotaFor(req.account, config), resetAt: start + day, plan: req.account.plan })
  })
  api.get('/admin', async (req, res) => {
    if (!req.account.admin) fail(403, 'Administrator access is required.')
    res.json(
      await db.read(async (sql) => ({
        accounts: Number((await sql.one('SELECT COUNT(*) AS n FROM users WHERE email IS NOT NULL')).n),
        chats: Number((await sql.one('SELECT COUNT(*) AS n FROM conversations')).n),
        usage: await sql.rows(
          "SELECT engine,request_type,COUNT(*) AS requests,COALESCE(SUM(tokens_used),0) AS tokens FROM usage_logs WHERE state='done' GROUP BY engine,request_type"
        ),
      }))
    )
  })
  api.use((_req, res) => res.status(404).json({ error: 'API route not found.' }))
  app.use(express.static(join(root, presenterId ? 'live' : 'dist', 'web'), { index: 'index.html' }))
  app.use((_req, res) => res.status(404).type('text').send('Page not found.'))
  app.use((error, _req, res, _next) => {
    if (
      error.code === '23505' || error.code === 'ER_DUP_ENTRY' ||
      (error.code === 'ERR_SQLITE_ERROR' && error.message.includes('UNIQUE constraint'))
    ) {
      return res.status(409).json({ error: 'This item already exists. Refresh and try again.' })
    }
    const status = Number(error.status) || 500
    let message =
      status === 500 ? 'The server could not complete this request. Please try again.' : error.message
    if (error.type === 'entity.parse.failed') message = 'The request body contains invalid JSON.'
    if (error.type === 'entity.too.large') message = 'The request is too large.'
    if (status === 500) console.error('AskAI request error:', error.code || error.name)
    res.status(status).json({ error: message })
  })
  return app
}
