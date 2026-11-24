import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseEnv } from 'node:util'
import { createAssistant } from './assistant.js'

export function savedConfig(filename) {
  try {
    return parseEnv(readFileSync(filename, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return {}
    throw new Error('AskAI could not read backend/.env. Check the file permissions.')
  }
}

// Windows "Extract All" may add a second AskAI folder around the project.
export function configuredProject(project, home) {
  const candidates = [project, join(home, 'Downloads', 'AskAI', 'AskAI'), join(home, 'Downloads', 'AskAI')]
  return candidates.find((directory) =>
    existsSync(join(directory, 'start.mjs')) && savedConfig(join(directory, 'backend', '.env')).GEMINI_API_KEY?.trim()
  ) || project
}

// Resolve one provider per request. A rotation applies to new requests while
// an in-flight conversation keeps its original provider and model selection.
export function assistantForConfig(filename, environment = process.env, transport = fetch) {
  let lastKey, lastModel, assistant
  return () => {
    const saved = savedConfig(filename)
    const key = environment.GEMINI_API_KEY?.trim() || saved.GEMINI_API_KEY?.trim() || ''
    const model = environment.GEMINI_MODEL?.trim() || saved.GEMINI_MODEL?.trim() || 'auto'
    if (key !== lastKey || model !== lastModel) {
      assistant = createAssistant({ GEMINI_API_KEY: key, GEMINI_MODEL: model }, transport)
      lastKey = key
      lastModel = model
    }
    return assistant
  }
}
