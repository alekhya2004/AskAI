import React from 'react'
import { Download, Printer } from 'lucide-react'
import { LETTERS, ankiText, cardsCSV, cardsFor, download, quizCSV, quizletText, slug } from './exporters.js'

function printSheet() {
  const root = document.documentElement
  const clear = () => {
    delete root.dataset.print
    window.removeEventListener('afterprint', clear)
  }
  root.dataset.print = 'sheet'
  window.addEventListener('afterprint', clear)
  window.print()
}

function PrintSheet({ kind, data, topic }) {
  return (
    <section className="print-sheet" aria-hidden="true">
      <h2>{topic || (kind === 'practice' ? 'Quiz' : 'Flashcards')}</h2>
      {kind === 'practice' ? (
        <>
          <p>Name: ______________________ &nbsp; Date: ______________</p>
          <ol>
            {data.questions.map((q, i) => (
              <li key={i}>
                <b>{q.question}</b>
                <ul>
                  {q.options.map((option, j) => (
                    <li key={j}>
                      {LETTERS[j]}. {option}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          <h2 className="sheet-break">Answer key</h2>
          <ol>
            {data.questions.map((q, i) => (
              <li key={i}>
                <b>{LETTERS[q.answer]}.</b> {q.explanation}
              </li>
            ))}
          </ol>
        </>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Front</th>
              <th>Back</th>
            </tr>
          </thead>
          <tbody>
            {data.cards.map((card, i) => (
              <tr key={i}>
                <td>{card.front}</td>
                <td>{card.back}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

// Export a generated quiz or deck without having to play it first.
export function ExportBar({ kind, data, topic }) {
  const cards = cardsFor(kind, data)
  const base = slug(topic, kind === 'practice' ? 'AskAI-quiz' : 'AskAI-flashcards')
  return (
    <>
      <div className="sl-export no-print" role="group" aria-label="Export this set">
        <span className="sl-caption">Export</span>
        <button type="button" className="soft-button" onClick={() => download(base + '-anki.txt', ankiText(cards))}>
          <Download size={14} /> Anki
        </button>
        <button type="button" className="soft-button" onClick={() => download(base + '-quizlet.txt', quizletText(cards))}>
          <Download size={14} /> Quizlet
        </button>
        <button
          type="button"
          className="soft-button"
          onClick={() =>
            download(
              base + '.csv',
              kind === 'practice' ? quizCSV(data.questions) : cardsCSV(cards),
              'text/csv'
            )
          }
        >
          <Download size={14} /> CSV
        </button>
        <button type="button" className="soft-button" onClick={printSheet}>
          <Printer size={14} /> Printable sheet
        </button>
      </div>
      <PrintSheet kind={kind} data={data} topic={topic} />
    </>
  )
}
