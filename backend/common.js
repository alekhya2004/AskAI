import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

export const defaults = { style: 'Friendly', answer_length: 'Balanced', occupation: '', interests: '' }
export const styles = ['Friendly', 'Professional', 'Tutor']
export const lengths = ['Brief', 'Balanced', 'Detailed']
export const formats = ['Overview', 'Five key points', 'Plain language', 'Study notes']
export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
export const day = 86_400_000
export const digest = (value) => createHash('sha256').update(value).digest('hex')
export function fail(status, message) {
  throw Object.assign(new Error(message), { status })
}

export function field(value, label, max, min = 1) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    fail(400, label + ' must be ' + min + '–' + max + ' characters.')
  }
  return value.trim()
}
export function choice(value, values, label) {
  if (!values.includes(value)) fail(400, 'Choose a valid ' + label + '.')
  return value
}
export function emailAddress(value) {
  const email = field(value, 'Email', 254, 3).toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)) fail(400, 'Enter a valid email address.')
  return email
}
const derive = promisify(scrypt)
const cost = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 10 || password.length > 128) {
    fail(400, 'Use a password with 10–128 characters.')
  }
  const salt = randomBytes(16).toString('hex')
  const result = await derive(password, salt, 64, cost)
  return 'scrypt1$' + salt + '$' + result.toString('hex')
}
export async function verifyPassword(password, hash) {
  if (typeof password !== 'string' || password.length > 128) return false
  const [, salt, expected] = (hash || '').split('$')
  const actual = await derive(password, salt || '00000000000000000000000000000000', 64, cost)
  return Boolean(expected) && timingSafeEqual(actual, Buffer.from(expected, 'hex'))
}
export function getToken(req) {
  const match = (req.headers.cookie || '').match(/(?:^|;\s*)askai_session=([a-f0-9]{64})(?:;|$)/)
  return match ? digest(match[1]) : ''
}
export function accountView(user, config) {
  if (!user) return null
  const guest = !user.email
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    guest,
    admin: !guest && config.admins.has(user.id),
    plan: !guest && config.pro.has(user.id) ? 'Pro' : 'Free',
  }
}
export function limitConfig(env) {
  const ids = (value) =>
    new Set(
      (value || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    )
  const positive = (v, fallback) => (Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : fallback)
  return {
    admins: ids(env.ADMIN_USER_IDS),
    pro: ids(env.PRO_USER_IDS),
    freeLimit: positive(env.FREE_DAILY_LIMIT, 25),
    proLimit: positive(env.PRO_DAILY_LIMIT, 250),
  }
}
export function throttle(max, duration) {
  const buckets = new Map()
  const cleanup = setInterval(() => {
    for (const [key, value] of buckets) if (value.until <= Date.now()) buckets.delete(key)
  }, duration)
  cleanup.unref()
  return (req, res, next) => {
    const key = req.socket.remoteAddress || 'local'
    const now = Date.now()
    let bucket = buckets.get(key)
    if (!bucket || bucket.until <= now) {
      bucket = { until: now + duration, count: 0 }
      buckets.set(key, bucket)
    }
    if (++bucket.count > max) {
      res.set('Retry-After', String(Math.ceil((bucket.until - now) / 1000)))
      return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' })
    }
    next()
  }
}
