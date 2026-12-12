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
