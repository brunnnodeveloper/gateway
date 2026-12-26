import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gateway,check} from './engine.mjs'

process.umask(0o077)
const app=gateway(new URL('./local.sqlite',import.meta.url))
const host='127.0.0.1:8787'
const key=()=>randomBytes(32).toString('hex')
const token=key(), reviewer=key()
const assets=new Map([['/favicon.svg',['image/svg+xml','docs/favicon.svg']],['/',['text/html','index.html']],['/app.js',['text/javascript','app.js']],['/style.css',['text/css','style.css']]])
let start=Date.now(), count=0
createServer({requestTimeout:10000},async(req,res)=>{
  function send(code,body,type='application/json'){
    res.writeHead(code,{
      'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'
    })
    res.end(typeof body==='string'?body:JSON.stringify(body))
  }
  try {
    const h=req.headers
    check(h.host===host && (!h.origin || h.origin==='http://'+host),403)
    if(req.method==='GET' && assets.has(req.url)){
      const [type,file]=assets.get(req.url)
      return send(200,readFileSync(new URL(file,import.meta.url),'utf8'),type)
    }
    if(Date.now()-start>60000){start=Date.now(); count=0}
    check(++count<=240,429)
    check(h.authorization==='Bearer '+token,401)
    if(req.method==='GET' && req.url==='/api') return send(200,app.snapshot())
    check(req.method==='POST' && req.url.startsWith('/api/'),404)
    check(h['content-type']==='application/json',415)
    let raw=''
    for await(const chunk of req){raw+=chunk; check(raw.length<=1024,413)}
    let data
    try {data=JSON.parse(raw)} catch {check(false)}
    send(200,app.run(req.url.slice(5),data,h['x-review']===reviewer))
  } catch(e){send(e.status||500,{error:'Request rejected'})}
}).listen(8787,'127.0.0.1',()=>{
  console.log('Private dashboard http://'+host+'/#'+token)
  console.log('Review key',reviewer)
})
