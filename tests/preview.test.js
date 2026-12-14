import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {httpClient} from './http-client.js'
import {presentation} from '../backend/presentation.js'
import {outputLanguage, previewDocument,webPage} from '../shared/preview.js'
import {parseToolTask} from '../backend/tool-tasks.js'
import {calculator} from '../shared/calculator.js'

const fence=(language,code)=>'\x60\x60\x60'+language+'\n'+code+'\n\x60\x60\x60'
test('Web projects support a complete page, separate blocks and raw HTML',()=>{
  assert.equal(previewDocument(fence('html',calculator),webPage),calculator)
  assert.equal(previewDocument(calculator,'HTML'),calculator)
  const doc=previewDocument([
    fence('html','<h2>AskAI</h2>'),fence('CSS','h2 { color: purple }'),
    fence('js','console.log(42)'),fence('js','console.log("second example")')
  ].join('\r\n'),webPage)
  assert.match(doc,/<style>\s*h2 { color: purple }/)
  assert.match(doc,/<body>\s*<h2>AskAI<\/h2>\s*<script>\s*console.log\(42\)/)
  assert.doesNotMatch(doc,/second example/)
  assert.match(previewDocument(fence('javascript','console.log(2+2)'),'JavaScript'),/id="app"/)
  assert.match(previewDocument(fence('css','.box{color:red}'),'CSS'),/class="box"/)
  assert.equal(previewDocument(fence('python','print(9)'),'Python'),null)
  assert.equal(previewDocument(fence('html','<p>Unrelated</p>'),'Java'),null)
  assert.equal(previewDocument('No runnable result',webPage),null)
})
test('Only code-generator requests mark presenter replies for preview',()=>{
  const task=parseToolTask({toolId:'code-generator',message:'Build a timer',options:{language:webPage}})
  assert.equal(outputLanguage({speaker:'user',content:task.content}),webPage)
  assert.match(task.instruction,/single html fence/)
  assert.equal(outputLanguage({speaker:'user',content:'Show me an example'}),undefined)
  assert.equal(outputLanguage({speaker:'assistant',content:task.content}),undefined)
  assert.match(parseToolTask({toolId:'code-generator',message:'Print 4',options:{language:'Java'}}).instruction,/selected output language/)
})
test('Only the isolated preview document permits inline code and it never receives a key',async t=>{
  const secret=randomUUID()
  const {app,db}=await presentation({PRESENTER_PASSWORD:randomUUID(),GEMINI_API_KEY:secret,SQLITE_PATH:':memory:'})
  t.after(()=>db.close())
  const call=httpClient(app)
  const response=await call('GET','/api/code-preview?code=TestSentinel')
  assert.equal(response.status,200)
  assert.match(response.headers['content-type'],/text\/html/)
  const csp=response.headers['content-security-policy']
  assert.match(csp,/sandbox allow-scripts/)
  assert.doesNotMatch(csp,/allow-same-origin|unsafe-eval/)
  assert.match(csp,/connect-src 'none'/)
  assert.match(csp,/frame-ancestors 'self'/)
  assert.equal(response.bytes.includes(secret),false)
  assert.equal(response.bytes.includes('TestSentinel'),false)
  const main=await call('GET','/')
  assert.doesNotMatch(main.headers['content-security-policy'],/unsafe-inline/)
  assert.equal(main.headers['x-frame-options'],'DENY')
})

