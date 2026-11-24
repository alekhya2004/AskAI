import { join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { createApp } from './app.js'
import { openDatabase } from './database.js'
import { assistantForConfig, configuredProject, savedConfig } from './gemini-config.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const liveLauncher = process.argv.includes('--gemini')
const profile = liveLauncher ? configuredProject(root, homedir()) : root
const configFile = join(profile, 'backend', '.env')
const saved = savedConfig(configFile)
const env = { ...saved, ...process.env }
const getAssistant = assistantForConfig(configFile, liveLauncher && saved.GEMINI_API_KEY?.trim() ? {} : process.env)
const host = liveLauncher ? '127.0.0.1' : env.HOST || '127.0.0.1'
const port = liveLauncher ? 0 : Number(env.PORT || 4173)
if (!liveLauncher && (!Number.isInteger(port) || port < 1 || port > 65535))
  throw Error('Choose a PORT between 1 and 65535 in backend/.env.')
if (liveLauncher) {
  const provider = getAssistant()
  if (!provider.configured) throw Error('No saved Gemini key found. Run Connect-Gemini.cmd in this folder first.')
  if (env.SQLITE_PATH !== ':memory:') env.SQLITE_PATH = resolve(profile, env.SQLITE_PATH || 'data/askai.sqlite')
  console.log('Checking the saved key with Google. No chat text is sent.')
  try {
    console.log('Google accepted the key for ' + await provider.checkConnection() + '.')
  } catch (error) {
    console.log('Connection check: ' + error.message)
  }
}
const db = await openDatabase(root, env)
const server = createApp({ db, root, env, getAssistant }).listen(port, host, () => {
  const localHost = host === '0.0.0.0' ? '127.0.0.1' : host.includes(':') ? '[' + host + ']' : host
  const url = 'http://' + localHost + ':' + server.address().port
  console.log('Settings and saved chats: ' + profile)
  console.log(
    getAssistant().configured
      ? 'Gemini key loaded for signed-in accounts.'
      : 'Local demo. Add a key with Connect-Gemini.cmd to enable Gemini.'
  )
  console.log(
    '\nAskAI is ready at ' + url + '\nKeep this window open while using the app. Press Ctrl+C to stop.\n'
  )
  if (process.platform === 'win32' && process.argv.includes('--open')) {
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url], { windowsHide: true }, (error) => {
      if (error) console.log('Open the address above in your browser.')
    })
  }
})
server.on('error', async (error) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? 'This port is in use. Open the existing AskAI window or change PORT in backend/.env.'
      : 'Server startup failed: ' + error.message
  )
  await db.close()
  process.exitCode = 1
})
let closing = false
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    if (closing) return
    closing = true
    server.close(async () => {
      await db.close()
      process.exitCode = 0
    })
    server.closeIdleConnections()
  })
