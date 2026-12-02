import {test} from 'node:test';
import assert from 'node:assert/strict';
import {discover} from './term-discovery.mjs';

test('radio astronomy detects terms across adjacent captions and records explanation branches',()=>{
  const corpus=[{id:'sky',cues:[{start:2,end:4,text:'The doppler'},{start:4,end:8,text:'effect describes this. VLA is an acronym.'},{start:9,end:12,text:'According to Vera Rubin, we call it interferometry.'}]}];
  const {candidates}=discover(corpus,{wave:{aliases:['radio wave'],paragraphs:['A phase oscillator can supply a reference.']}});
  for(const term of ['doppler effect','VLA','Vera Rubin','interferometry'])assert.ok(candidates.some(x=>x.term.toLowerCase()===term.toLowerCase()),term);
  const hit=candidates.find(x=>x.term==='doppler effect');
  assert.equal(hit.mentions[0].videoId,'sky');
  assert.equal(hit.mentions[0].start,2);
  assert.equal(candidates.find(x=>x.term==='phase oscillator').inExplanations[0].termId,'wave');
});
test('aliases merge and long breaks do not create false phrases',()=>{
  const {candidates}=discover([{id:'sky',cues:[{start:2,end:4,text:'VLA and Very Large Array. doppler'},{start:22,end:25,text:'effect'}]}],{vla:{aliases:['VLA','Very Large Array']}});
  assert.equal(candidates.filter(c=>c.reviewedId==='vla').length,1);
  assert.equal(candidates[0].mentions.length,1);
  assert.ok(!candidates.some(c=>c.term==='doppler effect'));
});
