import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { createApp } from './app.js'
import { createAssistant } from './assistant.js'
import { hashPassword, verifyPassword } from './common.js'
import { openDatabase } from './database.js'

// The hosted build has one private workspace and never uses a local configuration file.
export async function presentation(env, transport = fetch) {
  if (!env.GEMINI_API_KEY?.trim()) throw Error('Set GEMINI_API_KEY in Render Environment.')
  const password = env.PRESENTER_PASSWORD
  if (!password || password.trim().length < 12 || password.length > 128 || password !== password.trim())
    throw Error('Choose a PRESENTER_PASSWORD of 12 to 128 characters without leading or trailing spaces.')
  if (env.GEMINI_API_KEY.trim() === password) throw Error('Use a separate PRESENTER_PASSWORD.')
  const ai = createAssistant(env, transport)
  const root = fileURLToPath(new URL('../', import.meta.url))
  const settings = { ...env, COOKIE_SECURE: 'true', DB_DRIVER: env.DB_DRIVER==='postgres' ? 'postgres' : 'sqlite',
    SQLITE_PATH: env.SQLITE_PATH || fileURLToPath(new URL('../data/presentation.sqlite', import.meta.url)) }
  const db = await openDatabase(root, settings)
  try {
    const presenterId = await db.write(async (sql) => {
      const email = 'presenter@askai.invalid'
      const row = await sql.one('SELECT id,password_hash FROM users WHERE email=?', [email])
      if (row && await verifyPassword(password, row.password_hash)) return row.id
      const hash = await hashPassword(password)
      if (row) {
        await sql.run('UPDATE users SET password_hash=? WHERE id=?', [hash, row.id])
        await sql.run('DELETE FROM sessions WHERE user_id=?', [row.id])
        return row.id
      }
      const id = randomUUID()
      await sql.run('INSERT INTO users(id,name,email,password_hash,created_at) VALUES(?,?,?,?,?)',
        [id, 'Presenter', email, hash, Date.now()])
      return id
    })
    return { db, app: createApp({ ai, db, root, env: settings, presenterId }) }
  } catch (error) {
    await db.close()
    throw error
  }
}
