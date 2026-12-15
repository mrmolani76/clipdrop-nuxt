import { test } from 'node:test';
import assert from 'node:assert/strict';
import { youtubeId, directUrl, outputArgs } from '../shared/media.mjs';
test('YouTube URL variants',()=>{for(const url of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ','https://youtu.be/dQw4w9WgXcQ','https://youtube.com/shorts/dQw4w9WgXcQ'])assert.equal(youtubeId(url),'dQw4w9WgXcQ');assert.equal(youtubeId('https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ'),null);assert.equal(youtubeId('javascript:alert(1)'),null)});
test('direct source restrictions',()=>{assert.equal(directUrl('https://example.com/a.mp4').hostname,'example.com');assert.throws(()=>directUrl('http://example.com/a.mp4'));assert.throws(()=>directUrl('https://r1.googlevideo.com/a'));assert.throws(()=>directUrl('https://a:b@example.com/a'))});
test('output format arguments',()=>{assert.equal(outputArgs('mp3','192').at(-1),'output.mp3');assert.ok(outputArgs('mp4','720').includes('-vf'));assert.throws(()=>outputArgs('mp3','999'));});
