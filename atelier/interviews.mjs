import assert from 'node:assert/strict';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = join(root, 'collections/kruse');
const target = join(root, 'web/public/data/interviews/kruse');
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const write = (file, data) => writeFileSync(file, JSON.stringify(data) + '\n');
const [site, batch] = process.argv.slice(2);
assert.equal(Boolean(site), Boolean(batch), 'Supply an Atelier site directory and normalized interview batch together.');
const index = read(site ? join(resolve(site), 'data.json') : join(source, 'index.json'));
const overlay = batch ? new Map(read(resolve(batch)).map(v => [v.id, v])) : new Map();
const output = site ? source : target;
const tracks = new Map();
for (const video of index.videos) {
  assert.match(video.id, /^[A-Za-z0-9_-]{11}$/);
  assert.equal(video.transcript, 'transcripts/' + video.id + '.json');
  const full = overlay.get(video.id);
  if (video.transcriptKind === 'study-notes') assert.ok(full, 'Missing full transcript for ' + video.id);
  if (full) {
    assert.equal(full.channelId, video.channelId);
    assert.equal(full.duration, video.duration);
    video.method = full.method;
  }
  const cues = full?.segments ?? read(join(site || source, video.transcript));
  assert.ok(cues.length && video.method);
  let previous = -1;
  for (const cue of cues) {
    assert.ok(cue.text.trim() && cue.start >= 0 && cue.start >= previous && cue.start < cue.end && cue.end <= video.duration + .5);
    previous = cue.start;
  }
  video.transcriptKind = 'full';
  video.cueCount = cues.length;
  tracks.set(video.id, cues);
}
index.passageTerms = read(join(source,'passage-terms.json'));
const normalize = value => value.toLowerCase().replace(/\s+/g, ' ').trim();
for (const concept of index.concepts) {
  for (const moment of concept.moments) {
    const track = tracks.get(moment.videoId);
    const terms = index.passageTerms[moment.id] || [];
    const words = normalize(track.filter(cue => cue.start >= moment.start && cue.start < moment.end).map(cue => cue.text).join(' '));
    for (const term of terms) {
      assert.ok(term.title && term.anchor && words.includes(normalize(term.anchor)), 'Unverified term in ' + moment.id + ': ' + term.anchor);
    }
    assert.ok(track.some(cue => cue.start === moment.start) && track.some(cue => cue.end === moment.end), moment.id);
  }
}
index.fanGuide = read(join(source, 'fan-guide.json'));
assert.ok(index.concepts.some(c => c.id === index.fanGuide.conceptId));
assert.ok(tracks.get(index.fanGuide.videoId).some(c => c.start === index.fanGuide.start));
const rankings = read(join(source,'fan-guides.json'));
index.fanGuides = rankings.entries;
assert.equal(new Set(index.fanGuides.map(g => g.conceptId)).size, index.concepts.length);
for (const guide of index.fanGuides) {
  const concept = index.concepts.find(c => c.id === guide.conceptId);
  assert.ok(concept?.moments.some(m => m.id === guide.passageId && m.videoId === guide.videoId && m.start === guide.start));
  assert.ok(guide.note && guide.adequacy >= 0 && guide.adequacy <= 1);
}
index.provenance = read(join(source, 'provenance.json'));
mkdirSync(join(output,'transcripts'), {recursive:true});
for (const [id, cues] of tracks) write(join(output,'transcripts',id+'.json'), cues);
write(join(output,'index.json'), index);
console.log('Verified', tracks.size, 'recordings,', [...tracks.values()].reduce((n,v)=>n+v.length,0), 'timestamped cues and', index.concepts.length, 'concepts.');
