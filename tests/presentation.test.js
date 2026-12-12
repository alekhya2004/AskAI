import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { presentation } from '../backend/presentation.js'
import { httpClient } from './http-client.js'
import { tools } from '../shared/tools.js'

const env = { PRESENTER_PASSWORD: randomUUID(), GEMINI_API_KEY: randomUUID(), SQLITE_PATH: ':memory:' }
test('Presentation cannot silently start as a demo', async () => {
  await assert.rejects(presentation({}), /GEMINI_API_KEY/)
  await assert.rejects(presentation({...env, PRESENTER_PASSWORD:''}), /PRESENTER_PASSWORD/)
  await assert.rejects(presentation({...env, PRESENTER_PASSWORD:env.GEMINI_API_KEY}), /separate/)
})

test('Private presentation sends fresh prompts from every tool to Gemini and reports failures', async t => {
  const posts = []
  let status = 200
  const { app, db } = await presentation(env, async (url, options) => {
    assert.equal(options.headers['x-goog-api-key'], env.GEMINI_API_KEY)
    assert.ok(!url.includes(env.GEMINI_API_KEY))
    if (options.method !== 'POST') return Response.json({models:[
      {name:'models/gemini-2.5-flash',supportedGenerationMethods:['generateContent']}]})
    posts.push(JSON.parse(options.body))
    if (status !== 200) return Response.json({}, { status })
    return Response.json({candidates:[{content:{parts:[{text:'Test generation ' + posts.length}]}}],
      usageMetadata:{totalTokenCount:27}})
  })
  t.after(() => db.close())
  const call = httpClient(app)
  const post = (path,body,cookie) => call('POST', '/api/'+path, {body,cookie,
    headers:{Host:'test.onrender.com',Origin:'https://test.onrender.com'}})
  const session = (await call('GET','/api/session')).json
  assert.equal(session.presentation,true)
  assert.equal(session.user,null)
  assert.equal((await post('session/guest',{})).status,403)
  assert.equal((await post('register',{})).status,403)
  assert.equal((await post('turns',{})).status,401)
  assert.equal((await post('login',{password:'wrong'})).status,401)
  const signed = await post('login',{password:env.PRESENTER_PASSWORD})
  assert.equal(signed.json.mode,'gemini')
  assert.match(signed.headers['set-cookie'][0],/Secure/)
  assert.match(signed.headers['set-cookie'][0],/HttpOnly/)
  const {cookie} = signed
  const ask = body => post('turns',{requestId:randomUUID(), ...body},cookie)
  const first = await ask({kind:'chat',message:'What is a B-tree?'})
  assert.equal(first.json.messages[1].engine,'gemini')
  await ask({kind:'chat',conversationId:first.json.chat.id,message:'Give a database example.'})
  assert.equal(posts[1].contents[0].parts[0].text,'What is a B-tree?')
  const summary = await ask({kind:'summary',format:'Plain language',message:'A primary key uniquely identifies each row.'})
  assert.equal(summary.json.messages[1].engine,'gemini')
  assert.match(posts[2].systemInstruction.parts[0].text,/plain language/)
  for (const tool of tools) {
    const message = 'Custom ' + randomUUID()
    const options = tool.id === 'quiz-generator' ? {count:'5',difficulty:'Intermediate'} :
      tool.id === 'code-generator' ? {language:'Java'} : {}
    const reply = await ask({kind:'tool',toolId:tool.id, message,options})
    assert.equal(reply.status,200,tool.id)
    const sent = posts.at(-1).contents.at(-1).parts[0].text
    assert.ok(sent.includes(message))
    for (const option of Object.values(options)) assert.ok(sent.includes(option))
    assert.equal(reply.json.messages[1].content,'Test generation '+posts.length)
    assert.equal(reply.json.messages[1].engine,'gemini')
  }
  for (status of [429,503,403]) {
    const failure = await ask({kind:'chat',message:'Explain binary search'})
    assert.equal(failure.status,status === 403 ? 502 : status)
    assert.match(failure.json.error,new RegExp(String(status)))
  }
  const usage = (await call('GET','/api/usage',{cookie})).json
  assert.equal(usage.rows.reduce((n,r)=>n+r.tokens,0),9*27)
  assert.equal(usage.rows.every(r=>r.engine==='gemini'),true)
  for (const secret of [env.GEMINI_API_KEY,env.PRESENTER_PASSWORD])
    assert.ok(!JSON.stringify([session,signed.json,usage,posts]).includes(secret))
  await post('logout',{},cookie)
  assert.equal((await ask({kind:'chat',message:'hello'})).status,401)
})
