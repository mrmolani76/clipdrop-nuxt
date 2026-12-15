const fail=(status,message)=>{const e=new Error(message);e.status=status;throw e}
export function validateDownload(input, approvedIds) {
  if(!input || typeof input.id!=='string' || !/^[A-Za-z0-9_-]{11}$/.test(input.id)) fail(400,'Invalid video ID.')
  if(input.authorized!==true) fail(400,'Confirm that downloading this video is authorized.')
  const approved=new Set(String(approvedIds || '').split(',').map(s=>s.trim()).filter(Boolean))
  if(approved.size && !approved.has(input.id)) fail(403,'This video is not approved for downloading on this site.')
  if(input.format==='mp3' && input.quality==='mp3') return {url:'https://www.youtube.com/watch?v='+input.id,quality:'mp3'}
  if(input.format==='mp4' && ['360','480','720'].includes(input.quality)) return {url:'https://www.youtube.com/watch?v='+input.id,quality:input.quality+'p'}
  fail(400,'Invalid output format or quality.')
}
export function parseLink(data,format) {
  if(data?.status!=='ok' || typeof data.url!=='string') fail(502,'Invalid provider response.')
  const u=new URL(data.url)
  if(u.protocol!=='https:' || u.username || u.password || !(u.hostname==='tunelio.dev' || u.hostname.endsWith('.tunelio.dev')) || u.pathname!=='/tunnel') fail(502,'Invalid provider URL.')
  if(data.mode!==(format==='mp3'?'audio':'video')) fail(502,'Unexpected output format.')
  return {url:u.href,filename:typeof data.filename==='string'?data.filename.slice(0,200):'media.'+format,quality:typeof data.quality==='string'?data.quality:format,file_size:Number.isSafeInteger(data.file_size)&&data.file_size>0?data.file_size:null,expires:Number.isSafeInteger(data.expires)?data.expires:null}
}
export function providerError(status) {
  if(status===401 || status===403)return {status:503,message:'Provider authentication or plan authorization failed.'}
  if(status===402)return {status:503,message:'Download credits exhausted.'}
  if(status===429)return {status:429,message:'Provider rate limit reached. Try again later.'}
  if(status===400 || status===404 || status===410)return {status:422,message:'This media or format is unavailable.'}
  return {status:502,message:'Download provider unavailable.'}
}
