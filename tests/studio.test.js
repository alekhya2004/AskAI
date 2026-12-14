import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {presentation} from '../backend/presentation.js'
import {parseStudio,decodeActivity} from '../backend/studio.js'
import {pgQuery} from '../backend/postgres.js'
import {httpClient} from './http-client.js'
const pdf={name:'study.pdf',mimeType:'application/pdf',data:Buffer.from('%PDF-1.7 sample').toString('base64')}
const png={name:'test.png',mimeType:'image/png',data:'iVBORw0KGgo='}
const opts={GEMINI_MODEL:'sample',PRESENTER_PASSWORD:randomUUID(),GEMINI_API_KEY:randomUUID(),SQLITE_PATH:':memory:'}

test('Validate sources, generation options and opt-ins before invoking Gemini',()=>{
  for(const body of [
    {action:'analyze',attachment:pdf},{action:'analyze',attachment:{...pdf,mimeType:'image/jpeg'}},
    {action:'practice',text:'x',options:{count:'0'}},{action:'draw',prompt:'test',confirm:true},
    {action:'translate',text:'test'},{action:'web',prompt:'x'}, {action:'web',prompt:'x',confirm:true,attachment:pdf},
  ])assert.throws(()=>parseStudio(body,{}))
  assert.equal(pgQuery('SELECT INSTR(title,?) FROM conversations WHERE id=?'),'SELECT STRPOS(title,$1) FROM conversations WHERE id=$2')
})
test('Structured activities fail safely on incomplete responses',()=>{
  for(const [id,sample] of Object.entries({
    practice:{questions:Array.from({length:5},(_,i)=>({question:'Q'+i,options:['a','b','c','d'],answer:i%4,explanation:'Reason'}))},
    flash:{cards:Array(5).fill({front:'question',back:'answer'})},viva:{questions:['a','b','c']},
    feedback:{score:8,feedback:'Good',example:'Example'},
    mind:{topic:'Rain',branches:[{title:'Clouds',ideas:['ice']},{title:'Water',ideas:['drops']}]}
  })){
    const task=parseStudio({action:id,text:'Study',prompt:'Rain'}, {})
    assert.deepEqual(decodeActivity(task,JSON.stringify(sample)).activity,sample)
    for(const bad of ['{}','{"score":13}','not JSON'])assert.throws(()=>decodeActivity(task,bad))
  }
})
test('Private Render workspace, uploads, document context, removed actions and image limits',async t=>{
  const posts=[]
  const {app,db}=await presentation({...opts,ENABLE_IMAGE_GENERATION:'true',IMAGE_DAILY_LIMIT:'1'},async(url,options)=>{
    assert.equal(options.headers['x-goog-api-key'],opts.GEMINI_API_KEY)
    const body=JSON.parse(options.body)
    posts.push(body)
    if(url.endsWith('/interactions'))return Response.json({steps:[{type:'model_output',content:[{type:'image',mime_type:'image/png',data:png.data}]}]})
    const text=body.generationConfig.responseSchema?JSON.stringify({questions:['a','b','c']}):'Sample'
    return Response.json({candidates:[{content:{parts:[{text}]}}]})
  })
  t.after(()=>db.close())
  const call=httpClient(app)
  assert.equal((await call('POST','/api/studio',{body:{action:'draw'}})).status,401)
  const login=await call('POST','/api/login',{body:{password:opts.PRESENTER_PASSWORD}})
  const {cookie}=login
  assert.equal(login.json.images,true)
  const send=(action,props={})=>call('POST','/api/studio',{cookie,body:{action,requestId:randomUUID(),...props}})
  const first=await send('ask',{attachment:pdf,prompt:'What is it?'})
  assert.equal(first.status,200,first.json.error)
  assert.equal(posts.at(-1).contents[0].parts[0].inlineData.data,pdf.data)
  assert.ok(!JSON.stringify(first.json.messages).includes(pdf.data))
  const second=await send('ask',{attachment:pdf,prompt:'Explain more',conversationId:first.json.chat.id})
  assert.equal(second.json.messages.length,4)
  assert.equal(posts.at(-1).contents.length,3)
  for(const id of ['resume','sql','convert','translate','assignment','condense']){
    const reply=await send(id,{text:'Test',prompt:'Hindi'})
    assert.equal(reply.status,200,reply.json.error)
    assert.equal(reply.json.studio.text,'Sample')
  }
  const viva=await send('viva',{text:'Trees'})
  assert.equal(viva.json.studio.activity.questions.length,3)
  const analyze=await send('analyze',{attachment:png})
  assert.equal(analyze.status,200)
  assert.equal(posts.at(-1).contents[0].parts[0].inlineData.mimeType,'image/png')
  const requestsBefore=posts.length
  assert.equal((await send('web',{prompt:'Recent events',confirm:true})).status,400)
  for(const body of [{kind:'summary',format:'Overview'}, {kind:'tool',toolId:'quiz-generator'}]){
    const res=await call('POST','/api/turns',{cookie,body:{...body,message:'Trees',requestId:randomUUID()}})
    assert.equal(res.status,400)
  }
  assert.equal(posts.length,requestsBefore)
  assert.ok(posts.every(body=>!body.tools))
  const draw={prompt:'A forest',confirm:true,attachment:png,options:{ratio:'16:9'}}
  const picture=await send('draw',draw)
  assert.equal(picture.status,200,picture.json.error)
  assert.equal(picture.json.studio.image.data,png.data)
  assert.equal(posts.at(-1).response_format.aspect_ratio,'16:9')
  assert.ok(!JSON.stringify(picture.json.messages).includes(png.data))
  assert.equal((await send('draw',draw)).status,429)
  const score={topic:'Rain',activity:'practice',score:3,total:5}
  assert.equal((await call('POST','/api/study',{body:score,cookie})).status,201)
  assert.equal((await call('POST','/api/study',{body:{...score,score:6},cookie})).status,400)
  assert.equal((await call('GET','/api/study',{cookie})).json[0].score,3)
  assert.equal((await call('GET','/api/study')).status,401)
})

