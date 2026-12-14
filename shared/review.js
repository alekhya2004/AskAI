// Spaced repetition (Leitner boxes) shared by the server and the browser.
export const MINUTE = 60_000
export const DAY = 86_400_000
// Box 0 is "just missed". Each correct recall moves an item to a longer wait.
export const INTERVALS = [10 * MINUTE, DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY]
export const MASTERED_BOX = INTERVALS.length - 1
export const GRADES = ['again', 'good', 'easy']

export function schedule(box, grade, now = Date.now()) {
  const current = Number.isInteger(box) ? Math.min(Math.max(box, 0), MASTERED_BOX) : 0
  const next = grade === 'again' ? 0 : Math.min(MASTERED_BOX, current + (grade === 'easy' ? 2 : 1))
  return { box: next, dueAt: now + INTERVALS[next], lapse: grade === 'again' }
}

export function formatInterval(ms) {
  if (ms < 3_600_000) return Math.max(1, Math.round(ms / MINUTE)) + ' min'
  if (ms < DAY) return Math.round(ms / 3_600_000) + ' hr'
  const days = Math.round(ms / DAY)
  if (days === 1) return '1 day'
  if (days < 14) return days + ' days'
  if (days < 60) return Math.round(days / 7) + ' weeks'
  return Math.round(days / 30) + ' months'
}

export function previewIntervals(box) {
  return Object.fromEntries(GRADES.map((grade) => [grade, formatInterval(schedule(box, grade, 0).dueAt)]))
}
