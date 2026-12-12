import { presentation } from './presentation.js'

const port = Number(process.env.PORT || 10000)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid PORT.')
const { db, app } = await presentation(process.env)
const server = app.listen(port, '0.0.0.0', () => {
  console.log('AskAI presenter workspace ready. Send a new question to verify Gemini.')
})
let closing = false
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
  if (closing) return
  closing = true
  server.close(() => db.close())
  server.closeIdleConnections()
})
