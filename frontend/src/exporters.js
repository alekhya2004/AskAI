// Export helpers for quizzes and flashcards. Everything here is pure except download().
export const LETTERS = 'ABCD'
const BOM = '\uFEFF'

export const clip = (text, max) => {
  const value = String(text ?? '').trim()
  return value.length > max ? value.slice(0, max - 1).trimEnd() + '…' : value
}

// A quiz question becomes a two-sided card: the question with options, then the answer and explanation.
export function quizCard(question) {
  const options = question.options.map((text, index) => LETTERS[index] + '. ' + text)
  return {
    front: clip(question.question + '\n\n' + options.join('\n'), 1200),
    back: clip(
      LETTERS[question.answer] + '. ' + question.options[question.answer] + '\n\n' + question.explanation,
      1500
    ),
  }
}
export const cardsFor = (kind, data) =>
  kind === 'practice'
    ? data.questions.map(quizCard)
    : data.cards.map((card) => ({ front: card.front, back: card.back }))

export const slug = (topic, fallback = 'AskAI-study-set') =>
  String(topic || '')
    .replace(/[^\p{L}\p{N} _-]+/gu, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60) || fallback

const oneLine = (text) =>
  String(text ?? '')
    .replace(/\s*[\r\n]+\s*/g, ' / ')
    .replace(/\t+/g, ' ')
    .trim()
const html = (text) =>
  String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\t+/g, ' ')
    .replace(/\r\n?|\n/g, '<br>')

// Anki imports tab-separated text. The header lines tell Anki the separator and that fields contain HTML.
export const ankiText = (cards) =>
  '#separator:tab\n#html:true\n' + cards.map((card) => html(card.front) + '\t' + html(card.back)).join('\n') + '\n'
// Quizlet's import box takes one card per line with a tab between term and definition.
export const quizletText = (cards) =>
  cards.map((card) => oneLine(card.front) + '\t' + oneLine(card.back)).join('\n') + '\n'

// Spreadsheet apps run cells that start with these characters as formulas, so mark them as plain text.
const guard = (value) => (/^[=+\-@\t\r]/.test(value) ? "'" + value : value)
const cell = (value) => '"' + guard(String(value ?? '').replace(/\r\n?/g, '\n')).replace(/"/g, '""') + '"'
export const csv = (rows) => BOM + rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n'
export const cardsCSV = (cards) => csv([['Front', 'Back'], ...cards.map((card) => [card.front, card.back])])
export const quizCSV = (questions) =>
  csv([
    ['Number', 'Question', 'A', 'B', 'C', 'D', 'Answer', 'Explanation'],
    ...questions.map((q, index) => [index + 1, q.question, ...q.options, LETTERS[q.answer], q.explanation]),
  ])

export function download(filename, text, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
