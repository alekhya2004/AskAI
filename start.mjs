if (Number(process.versions.node.split('.')[0]) < 24) {
  console.error('AskAI needs Node.js 24 or later. Install Node.js, then start AskAI again.')
  process.exitCode = 1
} else {
  try {
    await import('./dist/server.mjs')
  } catch (error) {
    console.error('AskAI could not start. ' + error.message)
    process.exitCode = 1
  }
}
