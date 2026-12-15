import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { validateRequest, downloadArgs } from './rules.mjs';

const origins = new Set((process.env.ALLOWED_ORIGINS || '').split(',').map(s=>s.trim()).filter(Boolean));
const approved = new Set((process.env.APPROVED_VIDEO_IDS || '').split(',').map(s=>s.trim()).filter(Boolean));
const maxBytes = 100 * 1024 * 1024;
let busy = false, lastStart = 0;
function json(res, status, data) {
  if (res.destroyed || res.headersSent) return;
  res.writeHead(status, {'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
async function body(req) {
  let size=0; const chunks=[];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4096) { const e = Error('Request too large.'); e.status=413; throw e; }
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { const e=Error('Invalid JSON.'); e.status=400; throw e; }
}
function run(args, signal) {
  return new Promise((resolve,reject)=>{
    if (signal.aborted) return reject(Error('Cancelled.'));
    const child = spawn('yt-dlp', args, { detached:true, stdio:['ignore','ignore','pipe'] });
    let stopped=false, stderr='';
    child.stderr.on('data', chunk=>{stderr=(stderr+chunk.toString()).slice(-4096)});
    const kill=()=>{ stopped=true; if(child.pid) { try { process.kill(-child.pid,'SIGKILL'); } catch {} } };
    const timer=setTimeout(kill,180000);
    signal.addEventListener('abort',kill,{once:true});
    function clean(){clearTimeout(timer);signal.removeEventListener('abort',kill)}
    child.once('error',e=>{clean();reject(e)});
    child.once('close',code=>{clean(); if(code===0&&!stopped)resolve();else { if(stderr) console.error('yt-dlp:',stderr.replace(/[\x00-\x08\x0b-\x1f\x7f]/g,'')); reject(Error(stopped?'Processing cancelled or timed out.':'yt-dlp failed (exit '+code+'). Check worker logs.')); }});
  });
}
const server=http.createServer(async(req,res)=>{
  const origin=req.headers.origin;
  if(origin && origins.has(origin)){
    res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');
    res.setHeader('Access-Control-Allow-Methods','POST, GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers','Content-Type');
  } else if(origin) { return json(res,403,{error:'Origin not allowed.'}); }
  if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
  if(req.url==='/health'&&req.method==='GET')return json(res,200,{ok:true,allowlistEnabled:approved.size>0});
  if(req.url!=='/download'||req.method!=='POST')return json(res,404,{error:'Not found.'});
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return json(res,415,{error:'JSON required.'});
  if(busy||Date.now()-lastStart<5000)return json(res,429,{error:'Server busy. Try again shortly.'});
  busy=true; const controller=new AbortController(); let dir;
  res.on('close',()=>{if(!res.writableFinished)controller.abort()});
  try {
    const data=await body(req);
    const input=validateRequest(data,approved);
    lastStart=Date.now();
    dir=await mkdtemp(join(tmpdir(),'clipdrop-'));
    if(controller.signal.aborted)return;
    await run(downloadArgs(input,dir),controller.signal);
    const path=join(dir,'media.'+input.format);
    const info=await stat(path);
    if(!info.size||info.size>maxBytes)throw Error('Output exceeds 100 MB or is empty.');
    if(controller.signal.aborted)return;
    res.writeHead(200,{'Content-Type':input.format==='mp3'?'audio/mpeg':'video/mp4','Content-Length':info.size,'Content-Disposition':'attachment; filename="youtube-'+input.id+'.'+input.format+'"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    await pipeline(createReadStream(path),res,{signal:controller.signal});
  }catch(e){
    if(!res.headersSent)json(res,e.status||502,{error:e.status?e.message:'Download failed: source unavailable, size/duration limit, or server processing error.'});
    else res.destroy();
    if(!controller.signal.aborted && !e.status)console.error('Download failure:',e.message);
  }finally{
    try{if(dir)await rm(dir,{recursive:true,force:true})}catch(e){console.error('Cleanup failed:',e.message)}
    busy=false;
  }
});
server.requestTimeout=15000;server.headersTimeout=10000;server.listen(Number(process.env.PORT||8080),'0.0.0.0',()=>console.log('Download service listening'));
