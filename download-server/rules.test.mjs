import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateRequest, downloadArgs } from './rules.mjs';
const id='abcdefghijk', approved=new Set([id]);
test('approved ID and valid settings',()=>assert.deepEqual(validateRequest({id,format:'mp3',quality:'192',authorized:true},approved),{id,format:'mp3',quality:'192'}));
test('reject unapproved, unauthorized or malformed requests',()=>{
  for(const data of [{id:'xxxxxxxxxxx',format:'mp3',quality:'192',authorized:true},{id,format:'mp3',quality:'192',authorized:false},{id:'--exec bad!',format:'mp3',quality:'192',authorized:true},{id,format:'mp4',quality:'999',authorized:true}])assert.throws(()=>validateRequest(data,approved));
});
test('canonical URL and bounded single-video settings',()=>{
 const args=downloadArgs({id,format:'mp4',quality:'720'},'/tmp/test');
 assert.ok(args.includes('--no-playlist'));assert.ok(args.includes('--max-filesize'));assert.equal(args.at(-1),'https://www.youtube.com/watch?v='+id);
 assert.ok(args.some(s=>s.includes('height<=720')));
});

test('local mode permits valid authorized IDs without manual configuration',()=>{
 assert.equal(validateRequest({id,format:'mp4',quality:'360',authorized:true},new Set()).id,id);
 assert.throws(()=>validateRequest({id,format:'mp3',quality:'192',authorized:false},new Set()));
});
