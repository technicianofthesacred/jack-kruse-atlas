import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [batch, id, speaker] = process.argv.slice(2);
if (!batch || !/^[A-Za-z0-9_-]{11}$/.test(id || '') || !speaker?.trim()) {
  console.error('Usage: node scripts/add-video.mjs <capture.json> <video-id> "<speaker or participants>"');
  process.exit(2);
}
const folder = fileURLToPath(new URL('../records/videos/', import.meta.url));
const asset = id + '.json';
const record = path.join(folder, asset);
const sidecar = record + '.kg.json';
const source = JSON.parse(fs.readFileSync(batch, 'utf8')).find(video => video.id === id);
assert.ok(source, 'Video not found in the capture batch');
assert.ok(source.url === 'https://www.youtube.com/watch?v=' + id && source.channelId && source.channel && source.title);
assert.ok(source.method && source.duration > 0 && source.segments.length);
let previous = -1;
for (const cue of source.segments) {
  assert.ok(cue.text?.trim() && cue.start >= 0 && cue.start >= previous && cue.start < cue.end && cue.end <= source.duration + .5);
  previous = cue.start;
}
if (fs.existsSync(record)) {
  const existing = JSON.parse(fs.readFileSync(record, 'utf8'));
  assert.deepEqual(existing.segments, source.segments, 'Timing or wording changed. Review existing cited passages before updating this source.');
  assert.equal(existing.channelId, source.channelId);
} else {
  const order = Math.max(0, ...fs.readdirSync(folder).filter(file => file.endsWith('.json') && !file.endsWith('.kg.json'))
    .map(file => JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8')).order || 0)) + 1;
  const {title, channel, channelId, channelUrl, url, duration, method, segments} = source;
  fs.writeFileSync(record, JSON.stringify({id, title, channel, channelId, channelUrl, url, duration, method,
    segments, order, speaker:speaker.trim()}, null, 2) + '\n', {flag:'wx'});
}
if (!fs.existsSync(sidecar)) {
  const {title} = JSON.parse(fs.readFileSync(record, 'utf8'));
  const kg = {id:'kruse:videos/' + Buffer.from(id).toString('hex'), type:'source', domain:'video-study',
    lifecycle:'source', status:'active', audience:'public', relations:{}};
  fs.writeFileSync(sidecar, JSON.stringify({schema:'mnstry.source-sidecar@v1',asset,title,summary:'',tags:[],kg}, null, 2) + '\n', {flag:'wx'});
}
console.log('Ready to build:', asset);
