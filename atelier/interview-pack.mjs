import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const input = join(root, 'web/public/data/interviews/kruse');
const target = join(root, 'build/interview-packs/jack-kruse');
const read = name => JSON.parse(readFileSync(join(input, name), 'utf8'));
function write(name, value, lines = false) {
  const path = join(target, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, (lines ? value.map(row => JSON.stringify(row)).join('\n') : JSON.stringify(value)) + '\n');
}
const index = read('index.json');
const conceptId = id => 'kruse:concept/' + id;
const recordingId = order => 'kruse:recording/' + order;
const units = [], sources = [], nodes = [], edges = [], passages = new Map();
const clips = new Map(), videos = new Map(), firstLocus = {}, books = {};
const usedOrders = new Set();
for (const video of index.videos) {
  assert.ok(Number.isSafeInteger(video.order) && video.order >= 0 && !usedOrders.has(video.order));
  usedOrders.add(video.order);
  const unit = String(video.order), track = read(video.transcript);
  const times = new Map(track.map((cue, i) => [cue.start, i]));
  const id = recordingId(unit), source = 'src:recording-' + unit;
  sources.push({id:source, role:'primary-text', lang:'en', title:video.title, url:video.url,
    author:video.channel, licence:'Redistribution authorized for the fan atlas', redistribute:true, notes:video.method});
  units.push({path:unit, n:track.length, name:video.title});
  books[unit] = video.title;
  nodes.push({id, kind:'recording', label:video.title, desc:video.description, basis:'adapter',
    prov:[{locus:'yt:' + unit + '.1', src:source}], status:'approved'});
  videos.set(video.id, {unit, track, times, id, source});
  firstLocus[video.id] = {};
}
function evidence(moment) {
  const {unit, track, times, source} = videos.get(moment.videoId);
  const start = times.get(moment.start);
  assert.ok(start != null, 'Unresolved start for ' + moment.id);
  let end = start;
  while (end < track.length && track[end].end !== moment.end) end++;
  assert.ok(end < track.length, 'Unresolved end for ' + moment.id);
  const locus = 'yt:' + unit + '.' + (start + 1), to = 'yt:' + unit + '.' + (end + 1);
  firstLocus[moment.videoId][moment.start] = locus;
  // Native text shards hold cited windows; the recording reader streams the complete caption track.
  for (let i = start; i <= end; i++) {
    const cue = track[i], key = 'yt:' + unit + '.' + (i + 1);
    passages.set(key, {locus:key, en:cue.text, props:{start:cue.start, end:cue.end, videoId:moment.videoId}});
  }
  return {locus, to, src:source};
}
for (const concept of index.concepts) {
  const id = conceptId(concept.id), records = new Map();
  for (const moment of concept.moments) {
    const prov = evidence(moment);
    clips.set(moment.id, prov);
    const video = videos.get(moment.videoId);
    const clip = records.get(video.id) || [];
    clip.push(prov);
    records.set(video.id, clip);
    edges.push({s:prov.locus,p:'DISCUSSES',t:id,basis:'text',status:'approved',why:moment.note,prov:[prov]});
  }
  const prov = [...records.values()].flat();
  assert.ok(prov.length);
  nodes.push({id, kind:'concept', label:concept.title, desc:concept.definition, basis:'editorial', prov, status:'approved'});
  for (const [record, provenance] of records) {
    edges.push({s:record,p:'DISCUSSES',t:id,basis:'text',status:'approved',prov:provenance});
  }
}
for (const edge of index.edges) {
  const prov = edge.passages.map(id => {assert.ok(clips.has(id)); return clips.get(id);});
  assert.ok(prov.length);
  edges.push({s:conceptId(edge.source),p:'RELATED_TO',t:conceptId(edge.target),basis:'editorial',why:edge.reason,prov,status:'approved'});
}
// A research dossier is an editorial review of a recorded remark. Its edges describe
// the review's scope; they do not attribute the linked paper or conclusion to the speaker.
for (const dossier of read('research.json')) {
  const id = 'kruse:research/' + dossier.id;
  const video = videos.get(dossier.videoId);
  const cue = video?.track[video.times.get(dossier.start)];
  assert.ok(cue, 'Missing dossier cue for ' + dossier.id);
  const prov = [evidence({...dossier, end:cue.end})];
  nodes.push({id, kind:'research', label:dossier.title, desc:dossier.assessment + '. ' + dossier.plainLanguage,
    basis:'editorial', status:'approved', prov});
  edges.push({s:id, p:'REVIEWS_PASSAGE_FROM', t:video.id, why:dossier.claim, basis:'editorial', status:'approved', prov});
  for (const related of dossier.relatedConceptIds) {
    const t = conceptId(related);
    assert.ok(nodes.some(n => n.id === t), 'Unknown concept for ' + id);
    edges.push({s:id, p:'EXPLORES_CONCEPT', t, why:dossier.explanation, basis:'editorial', status:'approved', prov});
  }
}
write('manifest.json', {contract:'visvarupa.pack/1',id:'kruse',slug:'jack-kruse',version:'1',title:{en:'Dr. Jack Kruse'},
  tradition:'interviews',thesis:'Explore the concepts, cited works and recordings in Jack Kruse’s interviews.',
  corpora:[{id:'yt',title:'Interview recordings',edition:'YouTube editions',levels:['recording','cue'],structure:'corpus/yt.structure.json',passages:'corpus/yt',sources:sources.map(s=>s.id)}],
  sources,licence:{data:'Original contributors retain their rights'},ui:{short:'Jack Kruse',order:10,accent:'#71BDAE',accent_light:'#246C63'}});
write('ontology.json',{extends:'core',kinds:{recording:{},research:{}},predicates:{
  DISCUSSES:{domain:['recording','verse'],range:['concept'],group:'semantic'},
  REVIEWS_PASSAGE_FROM:{domain:['research'],range:['recording'],group:'semantic'},
  EXPLORES_CONCEPT:{domain:['research'],range:['concept'],group:'semantic'},
  RELATED_TO:{domain:['concept'],range:['concept'],group:'semantic'}}});
write('alias_registry.json',{contract:'visvarupa.aliases/1',entities:[]});
write('corpus/yt.structure.json',{corpus:'yt',levels:['recording','cue'],units,books});
write('corpus/yt/passages.jsonl',[...passages.values()],true);
write('nodes/entities.jsonl',nodes,true);
write('edges/relationships.jsonl',edges,true);
write('interview-loci.json',firstLocus);
console.log('Prepared native interview pack:', nodes.length, 'entities,', edges.length, 'cited edges.');
