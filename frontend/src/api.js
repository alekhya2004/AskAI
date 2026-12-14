export async function api(path, method = 'GET', body, signal) {
  let response
  try {
    response = await fetch('/api' + path, {
      method,
      signal,
      credentials: 'same-origin',
      headers: method === 'GET' ? {} : { 'Content-Type': 'application/json', 'X-AskAI-Request': '1' },
      body: method === 'GET' ? undefined : JSON.stringify(body || {}),
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error('Cannot reach AskAI. Check your connection and retry. The server may be waking up.')
  }
  const result = await response.json().catch(() => ({}))
  if (!response.ok)
    throw Object.assign(new Error(result.error || 'AskAI could not complete this request.'), {
      status: response.status,
    })
  return result
}
export function exportText(chat, messages) {
  const body =
    chat.title +
    '\n\n' +
    messages
      .map(
        (m) =>
          (m.speaker === 'user' ? 'You' : m.engine === 'demo' ? 'AskAI (local demo)' : 'AskAI (Gemini)') +
          '\n' +
          m.content
      )
      .join('\n\n')
  const url = URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download =
    (chat.title
      .replace(/[^\p{L}\p{N} _-]+/gu, '')
      .trim()
      .slice(0, 65) || 'AskAI-chat') + '.txt'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
// Reads a newline-delimited JSON stream. Aborting the signal stops the request on the server too.
export async function apiStream(path, body, { signal, onDelta } = {}) {
  let response
  try {
    response = await fetch('/api' + path, {
      method: 'POST',
      signal,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-AskAI-Request': '1' },
      body: JSON.stringify(body || {}),
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error('Cannot reach AskAI. Check your connection and retry. The server may be waking up.')
  }
  if (!response.ok) {
    const result = await response.json().catch(() => ({}))
    throw Object.assign(new Error(result.error || 'AskAI could not complete this request.'), {
      status: response.status,
    })
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = '',
    final = null
  function handle(line) {
    if (!line.trim()) return
    const event = JSON.parse(line)
    if (event.type === 'delta') onDelta?.(event.text)
    else if (event.type === 'done') final = event.result
    else if (event.type === 'error') throw Object.assign(new Error(event.error), { status: event.status })
  }
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let at
    while ((at = buffer.indexOf('\n')) >= 0) {
      handle(buffer.slice(0, at))
      buffer = buffer.slice(at + 1)
    }
  }
  handle(buffer + decoder.decode())
  if (!final) throw new Error('The connection ended before the answer was complete. Please try again.')
  return final
}
