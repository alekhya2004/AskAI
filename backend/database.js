import { postgresStore } from './postgres.js'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { createRequire } from 'node:module'

function sqliteStore(filename) {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true })
  const connection = new DatabaseSync(filename)
  connection.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000')
  const sql = {
    lock: '',
    rows: (query, args = []) => connection.prepare(query).all(...args),
    one: (query, args = []) => connection.prepare(query).get(...args),
    run: (query, args = []) => connection.prepare(query).run(...args),
  }
  // A single SQLite connection cannot interleave asynchronous transactions.
  let queue = Promise.resolve()
  function schedule(fn) {
    const result = queue.then(fn)
    queue = result.catch(() => {})
    return result
  }
  return {
    read: (fn) => schedule(() => fn(sql)),
    write: (fn) =>
      schedule(async () => {
        connection.exec('BEGIN IMMEDIATE')
        try {
          const result = await fn(sql)
          connection.exec('COMMIT')
          return result
        } catch (error) {
          connection.exec('ROLLBACK')
          throw error
        }
      }),
    init: (ddl) => connection.exec(ddl),
    close: () => schedule(() => connection.close()),
  }
}

async function mysqlStore(root, env) {
  const localRequire = createRequire(join(root, 'backend', 'mysql', 'package.json'))
  let mysql
  try {
    mysql = localRequire('mysql2/promise')
  } catch {
    throw new Error('Install the MySQL driver with npm run setup:mysql, then restart AskAI.')
  }
  const pool = mysql.createPool({
    host: env.MYSQL_HOST || '127.0.0.1',
    port: Number(env.MYSQL_PORT || 3306),
    user: env.MYSQL_USER || 'askai',
    password: env.MYSQL_PASSWORD || '',
    database: env.MYSQL_DATABASE || 'askai',
    charset: 'utf8mb4',
    connectionLimit: 6,
    supportBigNumbers: true,
    bigNumberStrings: false,
  })
  function sql(connection) {
    async function rows(query, args = []) {
      return (await connection.execute(query, args))[0]
    }
    return { lock: ' FOR UPDATE', rows, run: rows, one: async (q, a) => (await rows(q, a))[0] }
  }
  return {
    read: (fn) => fn(sql(pool)),
    write: async (fn) => {
      const connection = await pool.getConnection()
      try {
        await connection.beginTransaction()
        const result = await fn(sql(connection))
        await connection.commit()
        return result
      } catch (error) {
        await connection.rollback()
        throw error
      } finally {
        connection.release()
      }
    },
    init: async (ddl) => {
      for (const statement of ddl
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean)) {
        await pool.query(statement + ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4')
      }
    },
    close: () => pool.end(),
  }
}

export async function openDatabase(root, env = process.env) {
  const driver = env.DB_DRIVER || 'sqlite'
  if (!['sqlite', 'mysql', 'postgres'].includes(driver)) throw new Error('DB_DRIVER must be sqlite, postgres or mysql.')
  const db =
    driver === 'postgres' ? postgresStore(root,env) : driver === 'mysql'
      ? await mysqlStore(root, env)
      : sqliteStore(env.SQLITE_PATH || join(root, 'data', 'askai.sqlite'))
  await db.init(readFileSync(join(root, 'backend', 'schema.sql'), 'utf8'))
  return db
}
