import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateDownload,parseLink,providerError} from '../shared/tunelio.mjs';
const id='abcdefghijk';
test('approved video maps to MP4 quality and MP3 format',()=>{
 assert.equal(validateDownload({id,format:'mp4',quality:'720',authorized:true},id).quality,'720p');
 assert.equal(validateDownload({id,format:'mp3',quality:'mp3',authorized:true},id).quality,'mp3');
});
test('denies unknown IDs and invalid format',()=>{
 assert.throws(()=>validateDownload({id,format:'mp4',quality:'720',authorized:true},''));
 assert.throws(()=>validateDownload({id,format:'mp4',quality:'1080',authorized:true},id));
 assert.throws(()=>validateDownload({id,format:'mp3',quality:'mp3',authorized:false},id));
});
test('accepts only provider tunnel links and matching mode',()=>{
 const data={status:'ok',url:'https://tunelio.dev/tunnel?token=test',mode:'audio',quality:'mp3'};
 assert.equal(parseLink(data,'mp3').quality,'mp3');
 assert.throws(()=>parseLink({...data,url:'https://tunelio.dev.evil.test/tunnel'},'mp3'));
 assert.throws(()=>parseLink(data,'mp4'));
 assert.equal(providerError(429).status,429);
});
