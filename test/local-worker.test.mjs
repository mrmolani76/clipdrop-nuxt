import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, mkdtemp, writeFile, chmod, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {once} from 'node:events';

test('Vue status markup is well formed',async()=>{
 const app=await readFile(new URL('../app/app.vue',import.meta.url),'utf8');
 assert.ok(!app.includes('<//'));
 assert.match(app,/<\/span><\/div><progress/);
 assert.match(app,/function sourceChanged\(\) \{ clearResult\(\); allowed.value = false/);
});
test('worker validates requests and returns mock MP3 and MP4 bytes',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'clipdrop-test-'));
 const fake=join(dir,'yt-dlp');
 await writeFile(fake, '#!/usr/bin/env node\nconst fs=require("node:fs");const a=process.argv.slice(2);const out=a[a.indexOf("-o")+1];const ext=a.includes("--audio-format")?"mp3":"mp4";fs.writeFileSync(out.replace("%(ext)s",ext),Buffer.from("mock-"+ext));\n');
 await chmod(fake,0o755);
 const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(r=>probe.close(r));
 const child=spawn(process.execPath,[new URL('../download-server/server.mjs',import.meta.url).pathname],{env:{...process.env,PORT:String(port),APPROVED_VIDEO_IDS:'',ALLOWED_ORIGINS:'',PATH:dir+':'+process.env.PATH,TMPDIR:dir},stdio:['ignore','pipe','pipe']});
 const exited=once(child,'exit');
 t.after(async()=>{child.kill();await exited;await rm(dir,{recursive:true,force:true})});
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('worker startup timeout')),5000);child.stdout.on('data',s=>{if(String(s).includes('listening')){clearTimeout(timer);resolve()}});child.once('error',e=>{clearTimeout(timer);reject(e)})});
 const base='http://127.0.0.1:'+port;
 const request=(body,headers={})=>fetch(base+'/download',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
 assert.equal((await fetch(base+'/health')).status,200);
 const id='abcdefghijk';
 assert.equal((await request({id:'invalid',format:'mp3',quality:'192',authorized:true})).status,400);
 assert.equal((await request({id,format:'mp3',quality:'192',authorized:false})).status,400);
 assert.equal((await request({id,format:'mp3',quality:'192',authorized:true},{Origin:'https://other.example'})).status,403);
 const a=await request({id,format:'mp3',quality:'192',authorized:true});
 assert.equal(a.status,200);assert.equal(a.headers.get('content-type'),'audio/mpeg');assert.equal(await a.text(),'mock-mp3');
 assert.equal((await request({id,format:'mp4',quality:'720',authorized:true})).status,429);
 await new Promise(r=>setTimeout(r,5100));
 const b=await request({id,format:'mp4',quality:'720',authorized:true});
 assert.equal(b.status,200);assert.equal(b.headers.get('content-type'),'video/mp4');assert.equal(await b.text(),'mock-mp4');
});
