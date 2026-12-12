import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { readFile, writeFile, rename, rm } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

function cleanKey(value) {
  const key = value.trim()
  if (!key || /[\s#"'\\\x00]/u.test(key) || /^(?:export\s+)?(?:GEMINI|GOOGLE)_API_KEY=/i.test(key))
    throw Error('Paste only the key from Google AI Studio, without quotes or GEMINI_API_KEY=.')
  return key
}

async function readSettings(directory) {
  // A GitHub download may omit the hidden template. Server defaults are enough.
  for (const name of ['.env', '.env.example']) {
    try {
      return await readFile(join(directory, name), 'utf8')
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
  return 'GEMINI_API_KEY=\nGEMINI_MODEL=auto\n'
}

export async function saveKey(directory, value) {
  const key = cleanKey(value)
  const filename = join(directory, '.env')
  const config = await readSettings(directory)
  const newline = config.includes('\r\n') ? '\r\n' : '\n'
  const line = 'GEMINI_API_KEY=' + key
  const variable = /^(?:[ \t]*export[ \t]+)?[ \t]*GEMINI_API_KEY[ \t]*=[^\r\n]*/gm
  const updated = variable.test(config)
    ? config.replace(variable, () => line)
    : config.trimEnd() + newline + line + newline
  const temporary = join(directory, '.env.' + randomUUID() + '.tmp')
  try {
    await writeFile(temporary, updated, { flag: 'wx', mode: 0o600 })
    await rename(temporary, filename)
  } finally {
    await rm(temporary, { force: true })
  }
}
async function configure() {
  if (Number(process.versions.node.split('.')[0]) < 24)
    throw Error('Install Node.js 24 or later from https://nodejs.org before running AskAI.')
  if (!process.stdin.isTTY)
    throw Error('Open Connect-Gemini.cmd or run this command in an interactive terminal.')
  const sessionOnly = process.argv.includes('--session')
  console.log(
    'AskAI · Connect Gemini\nCreate or copy your key in Google AI Studio: https://aistudio.google.com/apikey'
  )
  console.log(sessionOnly
    ? 'This run keeps the key in memory. Accounts and chats use the local database.'
    : 'This saves the key privately in backend/.env on this computer.')
  console.log('Leave the field empty to cancel.')
  // Readline sends all echoes to this sink. The key never reaches the console.
  const silent = new Writable({
    write(_chunk, _encoding, done) {
      done()
    },
  })
  const input = createInterface({ input: process.stdin, output: silent, terminal: true, historySize: 0 })
  const abort = new AbortController()
  input.on('SIGINT', () => abort.abort())
  let value
  try {
    process.stdout.write('Paste your API key (input is hidden), then press Enter: ')
    value = await input.question('', { signal: abort.signal })
  } catch (error) {
    if (error.name !== 'AbortError') throw error
  } finally {
    input.close()
    process.stdout.write('\n')
  }
  if (!value?.trim()) {
    console.log('Setup cancelled.')
    return
  }
  const key = cleanKey(value)
  const backend = fileURLToPath(new URL('../backend/', import.meta.url))
  if (sessionOnly) {
    // Start in this process so the key never appears in command arguments or a file.
    process.env.GEMINI_API_KEY = key
    process.env.HOST = '127.0.0.1'
  } else {
    await saveKey(backend, key)
    console.log('Key saved in this copy of AskAI. Keep backend/.env off GitHub.')
    if (process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== key) {
      console.log('A different GEMINI_API_KEY is set in your terminal. Clear it before running node start.mjs, or use node start.mjs --gemini.')
      return
    }
  }
  const { assistantForConfig } = await import('../backend/gemini-config.js')
  const provider = assistantForConfig(join(backend, '.env'))()
  console.log('Checking model access with Google. No chat messages are sent.')
  try {
    console.log('Google confirmed model access for ' + await provider.checkConnection() + '.')
  } catch (error) {
    console.error('Model check failed. ' + (error.status ? error.message : 'Check your connection and try again.'))
    if (sessionOnly) {
      console.error('Run this command again to retry, or use node start.mjs for the local demo.')
      process.exitCode = 1
      return
    }
    console.log('The key is saved. You can retry the check with node start.mjs --gemini.')
    process.exitCode = 1
    return
  }
  console.log(
    'Create an AskAI account on this computer or sign in to an existing local account. Guests use the demo.'
  )
  if (sessionOnly) {
    await import('../start.mjs')
  } else {
    console.log('Open Start-AskAI.cmd on Windows or run node start.mjs. Refresh AskAI if already open.')
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  configure().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
