import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const files = process.argv.slice(2);
assert.ok(files.length, 'Supply one or more normalized captures, or a capture batch JSON array.');
const root = fileURLToPath(new URL('../', import.meta.url));
const site = path.join(root, 'site');
const destination = path.join(root, 'build/local-edition');
const data = JSON.parse(fs.readFileSync(path.join(site, 'data.json'),'utf8'));
const input = files.flatMap(file => JSON.parse(fs.readFileSync(file,'utf8')));
const overlays = [];
for (const track of input) {
  const video = data.videos.find(v => v.id === track.id);
  if (!video) continue;
  assert.equal(video.channelId, track.channelId, 'Capture has a different uploader');
  assert.equal(video.duration, track.duration, 'Capture has a different duration');
  assert.ok(track.segments?.length && track.method);
  let previous = -1;
  for (const s of track.segments) {
    assert.ok(s.text?.trim() && s.start >= previous && s.start >= 0 && s.start < s.end && s.end <= track.duration + .5);
    previous = s.start;
  }
  const starts = new Set(track.segments.map(s => s.start));
  for (const c of data.concepts) {
    for (const moment of c.moments.filter(m => m.videoId === video.id)) {
      assert.ok(starts.has(moment.start), 'Capture timing differs for ' + moment.id);
    }
  }
  video.transcriptKind = 'full';
  video.method = track.method;
  video.cueCount = track.segments.length;
  overlays.push({file:video.transcript, segments:track.segments});
}
assert.ok(overlays.length, 'No matching videos');
fs.cpSync(site, destination, {recursive:true});
for (const item of overlays) fs.writeFileSync(path.join(destination,item.file), JSON.stringify(item.segments));
fs.writeFileSync(path.join(destination,'data.json'), JSON.stringify(data));
console.log('Full tracks overlaid:', overlays.length, '·', destination);

// Embed the reviewed edition so it can be opened from the filesystem without a server.
for (const video of data.videos) {
  video.segments = JSON.parse(fs.readFileSync(path.join(destination,video.transcript),'utf8'));
}
const css = fs.readFileSync(path.join(site, 'styles.css'),'utf8');
const script = fs.readFileSync(path.join(site, 'app.js'),'utf8');
const dataJSON = JSON.stringify(data).replaceAll('<','\\u003c');
const offline = fs.readFileSync(path.join(site, 'index.html'),'utf8')
  .replace('<link rel="stylesheet" href="./styles.css">', () => '<style>' + css + '</style>')
  .replace('<script defer src="./app.js"></script>', '')
  .replace('</body>', () => '<script id="atlas-data" type="application/json">' + dataJSON +
    '</script><script>' + script + '</script></body>');
const file = path.join(root, 'build/kruse-atlas.html');
fs.writeFileSync(file, offline);
console.log('Standalone local edition:', file);
