// Serve a fixed runner only. The browser passes source over a private MessageChannel.
// No code from the request, account information or server keys enter this document.
function startRunner() {
  if (parent === window) return
  function receive(event) {
    if (event.source !== parent || !event.ports[0] || typeof event.data !== 'string') return
    window.removeEventListener('message', receive)
    const port = event.ports[0]
    const output = port.postMessage.bind(port)
    let count = 0
    function report(level, args) {
      if (count++ >= 100) return
      const message = args.slice(0, 12).map(arg => {
        try {
          if (arg instanceof Error) return arg.message
          if (typeof arg === 'object') return JSON.stringify(arg)
          return String(arg)
        } catch { return '[Object]' }
      }).join(' ').slice(0, 1600)
      output({level, message})
      if (count === 100) output({level:'warn',message:'Console limit reached. Run again to reset.'})
    }
    document.open()
    for (const method of ['log','info','warn','error','debug']) {
      console[method] = (...args) => report(method,args)
    }
    window.addEventListener('error', e => report('error', [e.message || 'Script error', e.lineno ? 'at line ' + e.lineno : '']))
    window.addEventListener('unhandledrejection', e => report('error', ['Unhandled promise rejection', e.reason]))
    document.addEventListener('securitypolicyviolation', e => report('warn',['Blocked by preview policy',e.effectiveDirective]))
    document.addEventListener('submit', e => e.preventDefault())
    document.addEventListener('click', e => {
      const a = e.target.closest?.('a')
      if (a && !a.getAttribute('href')?.startsWith('#')) e.preventDefault()
    }, true)
    window.addEventListener('load', () => output({level:'ready'}), {once:true})
    document.write(event.data)
    document.close()
  }
  window.addEventListener('message',receive)
  parent.postMessage('askai-preview-ready','*')
}

const runner='<!doctype html><meta charset="utf-8"><title>AskAI preview</title><script>(' + startRunner.toString() + ')()</script>'
export function servePreview(_req,res) {
  res.set({
    'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'no-referrer',
    'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=(), display-capture=(), clipboard-read=(), clipboard-write=()',
    'Content-Security-Policy':[
      "sandbox allow-scripts", "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'",
      "img-src data: blob:", "font-src data:", "media-src data: blob:", "connect-src 'none'",
      "frame-src 'none'", "worker-src 'none'", "object-src 'none'", "form-action 'none'",
      "base-uri 'none'", "frame-ancestors 'self'"
    ].join('; ')
  })
  res.type('html').send(runner)
}
