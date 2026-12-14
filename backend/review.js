import express from 'express'
import { randomUUID } from 'node:crypto'
import { choice, digest, fail, field, throttle, uuidPattern } from './common.js'
import { GRADES, MASTERED_BOX, schedule } from '../shared/review.js'

const MAX_ITEMS = 2000
const MAX_BATCH = 50
const COLUMNS = 'id,activity,topic,front,back,box,due_at,lapses'
const num = (value) => Number(value) || 0
const shape = (row) => ({
  id: row.id,
  activity: row.activity,
  topic: row.topic,
  front: row.front,
  back: row.back,
  box: num(row.box),
  dueAt: num(row.due_at),
  lapses: num(row.lapses),
})

export async function reviewStats(sql, userId, now) {
  const row = await sql.one(
    'SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN due_at<=? THEN 1 ELSE 0 END),0) AS due, ' +
      'COALESCE(SUM(CASE WHEN box>=? THEN 1 ELSE 0 END),0) AS mastered, ' +
      'MIN(CASE WHEN due_at>? THEN due_at END) AS next_due FROM review_items WHERE user_id=?',
    [now, MASTERED_BOX, now, userId]
  )
  return {
    total: num(row.total),
    due: num(row.due),
    mastered: num(row.mastered),
    nextDueAt: row.next_due == null ? null : num(row.next_due),
  }
}

// Missed quiz questions and flashcards become review items that resurface on a schedule.
export function reviewRouter({ db }) {
  const router = express.Router()
  const stats = (userId) => db.read((sql) => reviewStats(sql, userId, Date.now()))

  router.get('/stats', async (req, res) => res.json(await stats(req.account.id)))

  router.get('/queue', async (req, res) => {
    const now = Date.now()
    res.json(
      await db.read(async (sql) => ({
        items: (
          await sql.rows(
            'SELECT ' + COLUMNS + ' FROM review_items WHERE user_id=? AND due_at<=? ORDER BY due_at,id LIMIT 20',
            [req.account.id, now]
          )
        ).map(shape),
        stats: await reviewStats(sql, req.account.id, now),
      }))
    )
  })

  router.post('/items', throttle(30, 60_000), async (req, res) => {
    const topic = field(req.body.topic, 'Topic', 100)
    const list = req.body.items
    if (!Array.isArray(list) || !list.length || list.length > MAX_BATCH) fail(400, 'Send 1-50 review items.')
    const items = list.map((item) => ({
      activity: choice(item?.activity, ['practice', 'flash'], 'activity'),
      front: field(item?.front, 'Question', 1200),
      back: field(item?.back, 'Answer', 1500),
    }))
    const now = Date.now()
    const added = await db.write(async (sql) => {
      await sql.one('SELECT id FROM users WHERE id=?' + sql.lock, [req.account.id])
      let total = num((await sql.one('SELECT COUNT(*) AS n FROM review_items WHERE user_id=?', [req.account.id])).n)
      let added = 0
      for (const item of items) {
        const fingerprint = digest(item.activity + '\n' + item.front)
        const prior = await sql.one('SELECT id FROM review_items WHERE user_id=? AND fingerprint=?' + sql.lock, [
          req.account.id,
          fingerprint,
        ])
        if (prior) {
          // Missing an item again sends it back to the start of the schedule.
          await sql.run('UPDATE review_items SET back=?,topic=?,box=0,due_at=?,lapses=lapses+1 WHERE id=? AND user_id=?', [
            item.back,
            topic,
            now,
            prior.id,
            req.account.id,
          ])
          continue
        }
        if (total >= MAX_ITEMS) fail(409, 'Your review queue is full. Remove some items first.')
        await sql.run(
          'INSERT INTO review_items(id,user_id,activity,topic,front,back,fingerprint,box,due_at,created_at,lapses) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
          [randomUUID(), req.account.id, item.activity, topic, item.front, item.back, fingerprint, 0, now, now, 0]
        )
        total++
        added++
      }
      return added
    })
    res.status(201).json({ added, stats: await stats(req.account.id) })
  })

  router.post('/:id/grade', throttle(240, 60_000), async (req, res) => {
    if (!uuidPattern.test(req.params.id)) fail(404, 'Review item not found.')
    const grade = choice(req.body.grade, GRADES, 'grade')
    const now = Date.now()
    const next = await db.write(async (sql) => {
      const row = await sql.one('SELECT id,box FROM review_items WHERE id=? AND user_id=?' + sql.lock, [
        req.params.id,
        req.account.id,
      ])
      if (!row) fail(404, 'Review item not found.')
      const plan = schedule(num(row.box), grade, now)
      await sql.run('UPDATE review_items SET box=?,due_at=?,lapses=lapses+?,reviewed_at=? WHERE id=? AND user_id=?', [
        plan.box,
        plan.dueAt,
        plan.lapse ? 1 : 0,
        now,
        row.id,
        req.account.id,
      ])
      return plan
    })
    res.json({ box: next.box, dueAt: next.dueAt, stats: await stats(req.account.id) })
  })

  router.delete('/:id', async (req, res) => {
    if (!uuidPattern.test(req.params.id)) fail(404, 'Review item not found.')
    await db.write((sql) => sql.run('DELETE FROM review_items WHERE id=? AND user_id=?', [req.params.id, req.account.id]))
    res.json({ ok: true, stats: await stats(req.account.id) })
  })
  return router
}
