export const webPage = 'HTML + CSS + JavaScript'
export const previewLanguages = [webPage,'HTML','CSS','JavaScript']

export function generationInstructions(language) {
  const general = 'Implement the requested behaviour in the selected output language. State any essential assumption briefly. Give a complete, readable implementation in a language-labelled Markdown code block, then a small usage example with its expected output. Handle relevant edge cases.'
  if (!previewLanguages.includes(language)) return general
  const format = {
    [webPage]:'Return one complete HTML5 page in a single html fence, with inline CSS and plain JavaScript. Include a responsive viewport and functional, labelled controls.',
    HTML:'Return a complete page in a single html fence. Include inline styles and JavaScript as needed.',
    CSS:'Provide one css fence and one matching html body fragment in an html fence. The preview combines them.',
    JavaScript:'Return a single javascript fence including a call that demonstrates the result in console.log or renders into document.getElementById("app"). For DOM projects, include a matching html fragment in a separate html fence and optional css fence.'
  }
  return 'Give a complete implementation that runs offline in a browser. '+format[language]+
    ' No remote assets, external libraries, network requests, eval, imports, Node.js or form submissions. Put any explanation outside the fences. Include the full working code. Never claim it has been tested.'
}

// Use a single editable HTML document for the preview and downloaded file.
export function previewDocument(markdown, language) {
  if (language && !previewLanguages.includes(language)) return null
  const blocks = {}
  const source = markdown.replace(/\r\n?/g,'\n')
  const fences = /^ {0,3}(\x60{3,}|~{3,})[ \t]*([^\s\x60~]*)[^\n]*\n([\s\S]*?)^ {0,3}\1[ \t]*$/gm
  for (const match of source.matchAll(fences)) {
    let type=match[2].toLowerCase()
    if (type==='htm') type='html'
    if (type==='js') type='javascript'
    if (!type && language) type=language===webPage?'html':language.toLowerCase()
    if (['html','css','javascript'].includes(type) && !blocks[type]) blocks[type]=match[3].trim()
  }
  if (!blocks.html && /^\s*<(?:!doctype html|html\b)/i.test(source)) blocks.html=source.trim()
  if (!blocks.html && !blocks.css && !blocks.javascript) return null
  const css = blocks.css ? '<style>\n'+blocks.css.replace(/<\/style/gi,'<\\/style')+'\n</style>\n' : ''
  const js = blocks.javascript ? '<script>\n'+blocks.javascript.replace(/<\/script/gi,'<\\/script')+'\n</script>\n' : ''
  let html=blocks.html
  if (!html) html = blocks.css ? '<div id="app" class="box">CSS Preview Box</div>' : '<div id="app"></div>'
  if (!/<(?:!doctype html|html\b|head\b|body\b)/i.test(html)) {
    return '<!doctype html>\n<html>\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n'+css+'</head>\n<body>\n'+html+'\n'+js+'</body>\n</html>'
  }
  if (css) {
    if (/<\/head\s*>/i.test(html)) html=html.replace(/<\/head\s*>/i,end=>css+end)
    else html=css+html
  }
  if (js) {
    if (/<\/body\s*>/i.test(html)) html=html.replace(/<\/body\s*>/i,end=>js+end)
    else html+='\n'+js
  }
  return html
}

export function outputLanguage(request) {
  if (request?.speaker!=='user') return undefined
  return /^Code Generator\n\nOutput language: ([^\n]+)\n/.exec(request.content)?.[1]
}
