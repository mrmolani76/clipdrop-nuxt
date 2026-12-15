import { Readable } from 'node:stream'
const allowedHosts = new Set(['localhost:3000','127.0.0.1:3000'])
export default defineEventHandler(async event => {
  setResponseHeader(event,'Cache-Control','no-store')
  const config=useRuntimeConfig(event)
  if(!config.downloadWorkerUrl)throw createError({statusCode:503,statusMessage:'Local download worker is not configured. Start Docker Compose.'})
  const host=getRequestHeader(event,'host')
  const origin=getRequestHeader(event,'origin')
  if(!allowedHosts.has(host)||(origin && origin!=='http://'+host))throw createError({statusCode:403,statusMessage:'Downloads are available only on the local computer.'})
  if(!/^application\/json(?:;|$)/i.test(getRequestHeader(event,'content-type')||''))throw createError({statusCode:415,statusMessage:'JSON required.'})
  const declared=Number(getRequestHeader(event,'content-length')||0)
  if(declared>4096)throw createError({statusCode:413,statusMessage:'Request too large.'})
  const chunks=[];let bytes=0
  for await(const chunk of event.node.req){
    bytes+=chunk.length
    if(bytes>4096)throw createError({statusCode:413,statusMessage:'Request too large.'})
    chunks.push(chunk)
  }
  const raw=Buffer.concat(chunks)
  if(!raw.length)throw createError({statusCode:400,statusMessage:'Invalid download request.'})
  const controller=new AbortController()
  const close=()=>{if(!event.node.res.writableFinished)controller.abort()}
  event.node.res.once('close',close)
  const timer=setTimeout(()=>controller.abort(),210000)
  const cleanup=()=>{clearTimeout(timer);event.node.res.removeListener('close',close)}
  try {
    let res
    try {
      res=await fetch(config.downloadWorkerUrl.replace(/\/$/,'')+'/download',{method:'POST',headers:{'Content-Type':'application/json'},body:raw,signal:controller.signal,redirect:'error'})
    } catch { throw createError({statusCode:502,statusMessage:'Local download worker is unavailable or timed out.'}) }
    if(!res.ok){
      const data=await res.json().catch(()=>null)
      throw createError({statusCode:res.status,statusMessage:typeof data?.error==='string'?data.error:'Local download failed.'})
    }
    const type=res.headers.get('content-type')
    const length=Number(res.headers.get('content-length'))
    if(!res.body||!['audio/mpeg','video/mp4'].includes(type)||!Number.isSafeInteger(length)||length<=0||length>100*1024*1024){
      await res.body?.cancel()
      throw createError({statusCode:502,statusMessage:'Invalid media response from local worker.'})
    }
    setResponseHeader(event,'Content-Type',type)
    setResponseHeader(event,'Content-Length',String(length))
    setResponseHeader(event,'X-Content-Type-Options','nosniff')
    const stream=Readable.fromWeb(res.body)
    try { return await sendStream(event,stream) } finally {stream.destroy()}
  } finally {cleanup();controller.abort()}
})
