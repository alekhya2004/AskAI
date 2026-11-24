import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { readFile, writeFile, rename, rm } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export async function saveKey(directory, value) {
  const key = value.trim()
  if (!key || /[\s#"'\\]/u.test(key)) throw Error('Paste the API key itself as a single line.')
  const filename = join(directory, '.env')
  let config
  try {
    config = await readFile(filename, 'utf8')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    config = await readFile(join(directory, '.env.example'), 'utf8')
  }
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
  if (!process.stdin.isTTY)
    throw Error('Open Connect-Gemini.cmd or run this command in an interactive terminal.')
  console.log(
    'AskAI · Connect Gemini\nCreate or copy your key in Google AI Studio: https://aistudio.google.com/apikey'
  )
  console.log('The key is stored in backend/.env on this computer. Leave the field empty to cancel.')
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
  const backend = fileURLToPath(new URL('../backend/', import.meta.url))
  await saveKey(backend, value)
  console.log(
    'Key saved. Return to the AskAI tab in this project and sign in. Refresh the page if it is already open.'
  )
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  configure().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
