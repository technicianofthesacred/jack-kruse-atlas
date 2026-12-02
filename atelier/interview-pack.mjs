import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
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
// Reviewed definitions form a separate editorial corpus. A learning link cites
// its written entry; it never inherits a transcript timestamp as evidence.
const dictionary = read('reading-terms.json');
const reviewed = new Map(read('term-candidates.json').candidates.filter(c => c.reviewedId).map(c => [c.reviewedId,c]));
const batch = read('jev-top50.json');
const termGraph = {}, glossaryUnits = [], glossaryPassages = [], editorial = new Map();
const recordingSources = sources.map(s => s.id);
const glossarySource = 'src:reader-glossary';
sources.push({id:glossarySource, role:'gloss', lang:'en', title:'Atlas reader explanations',
  licence:'Atlas editorial text', redistribute:true});
const titleOf = id => nodes.find(n => n.id === id)?.label;
for (const [termId, entry] of Object.entries(dictionary)) {
  const nodeId = entry.graphConceptId ? conceptId(entry.graphConceptId) : 'kruse:term/' + termId;
  const unit = termId.replaceAll('-','');
  assert.ok(/^[a-z][a-z0-9]*$/.test(unit) && !glossaryUnits.some(u=>u.path===unit), 'Invalid glossary unit '+unit);
  assert.ok(entry.paragraphs.length && entry.source);
  glossaryUnits.push({path:unit,n:entry.paragraphs.length,name:entry.title});
  entry.paragraphs.forEach((en,i)=>glossaryPassages.push({locus:'gl:'+unit+'.'+(i+1),en,props:{termId,paragraph:i}}));
  const prov = [{locus:'gl:'+unit+'.1',src:glossarySource,cite:entry.source}];
  editorial.set(termId,prov);
  if (entry.graphConceptId) assert.ok(titleOf(nodeId),'Unknown canonical concept '+nodeId);
  else nodes.push({id:nodeId,kind:'term',label:entry.title,desc:entry.paragraphs[0],basis:'editorial',status:'approved',prov});
  const graph = termGraph[termId] = {termId,nodeId,title:entry.title,neighbors:[],mentions:[]};
  const records = new Map();
  const matches=[...(reviewed.get(termId)?.mentions ?? []),...batch.filter(row=>row.id===termId && row.videoId)];
  const uniqueMatches=new Map(matches.map(m=>[m.videoId+'@'+m.start,m]));
  for (const mention of uniqueMatches.values()) {
    const video = videos.get(mention.videoId);
    const cue = video?.track[video.times.get(mention.start)];
    assert.ok(cue,'Missing term mention anchor '+termId);
    const item = evidence({...mention,end:cue.end});
    graph.mentions.push({videoId:mention.videoId,start:mention.start,locus:item.locus,videoTitle:titleOf(video.id)});
    if (!records.has(video.id)) records.set(video.id,[]);
    records.get(video.id).push(item);
  }
  for (const [record,prov] of records) {
    edges.push({s:record,p:'MENTIONS_TERM',t:nodeId,basis:'adapter',status:'auto',why:'Caption matches a reviewed spelling or is an explicitly reviewed passage.',prov});
    graph.neighbors.push({nodeId:record,title:titleOf(record),relation:'Mentioned in'});
  }
}
for (const [id,entry] of Object.entries(dictionary)) {
  const from = termGraph[id];
  for (const next of entry.next) {
    const to = termGraph[next];
    assert.ok(to,'Dangling glossary branch '+next);
    edges.push({s:from.nodeId,p:'FOLLOW_UP_READING',t:to.nodeId,why:'The reviewed explanation lists this follow-up reading.',
      prov:editorial.get(id),basis:'editorial',status:'approved'});
    from.neighbors.push({nodeId:to.nodeId,title:to.title,relation:'Follow-up reading'});
    to.neighbors.push({nodeId:from.nodeId,title:from.title,relation:'Introduced from'});
  }
  for (const claim of entry.semanticRelations ?? []) {
    const to = termGraph[claim.target];
    assert.ok(to && claim.predicate === 'MEASURED_WITH' && claim.why && /^https:\/\//.test(claim.source),'Invalid measurement relation '+id);
    const prov = editorial.get(id).map(p=>({...p,cite:claim.source}));
    edges.push({s:from.nodeId,p:claim.predicate,t:to.nodeId,why:claim.why,prov,basis:'editorial',status:'approved'});
    const attribution = {source:claim.source,why:claim.why};
    from.neighbors.push({nodeId:to.nodeId,title:to.title,relation:'Measured with',...attribution});
    to.neighbors.push({nodeId:from.nodeId,title:from.title,relation:'Used to measure',...attribution});
  }
  if (entry.topicConceptId) {
    const topic = conceptId(entry.topicConceptId);
    assert.ok(titleOf(topic),'Unknown essay topic '+topic);
    edges.push({s:from.nodeId,p:'ESSAY_ON',t:topic,why:entry.paragraphs[0],prov:editorial.get(id),basis:'editorial',status:'approved'});
    from.neighbors.push({nodeId:topic,title:titleOf(topic),relation:'Essay in this topic'});
  }
}
for(const row of batch.filter(p=>p.termId && p.id!==p.termId)){
  const parent=termGraph[row.termId], child=termGraph[row.id];
  const locus='gl:'+row.termId.replaceAll('-','')+'.'+(row.paragraph+1);
  assert.ok(parent && child && glossaryPassages.some(p=>p.locus===locus),'Invalid reviewed origin '+row.term);
  edges.push({s:parent.nodeId,p:'INTRODUCES_TERM',t:child.nodeId,why:'This paragraph introduces '+child.title+'.',
    basis:'editorial',status:'approved',prov:[{locus,src:glossarySource,cite:dictionary[row.termId].source}]});
  parent.neighbors.push({nodeId:child.nodeId,title:child.title,relation:'Introduces term'});
  child.neighbors.push({nodeId:parent.nodeId,title:parent.title,relation:'Appears in explanation'});
}
writeFileSync(join(input,'term-ontology.json'),JSON.stringify(termGraph)+'\n');
write('corpus/gl.structure.json',{corpus:'gl',levels:['entry','paragraph'],units:glossaryUnits});
write('corpus/gl/passages.jsonl',glossaryPassages,true);
// Preserve a separate citation locus for each research assessment. The locus is
// the editorial reading of a source; the source URL identifies the original work.
const assessments = {}, assessmentUnits = [], assessmentPassages = [];
const assessmentSource = 'src:research-assessments';
sources.push({id:assessmentSource,role:'gloss',lang:'en',title:'Atlas source assessments',
  licence:'Atlas editorial text',redistribute:true});
const sourceKey = text => createHash('sha256').update(text).digest('hex').slice(0,24);
function addEvidenceNode(id,kind,title,description,prov,extra) {
  if (!assessments[id]) {
    assessments[id] = {title,description,kind,neighbors:[],loci:[],...extra};
    nodes.push({id,kind,label:title,desc:description,basis:'editorial',status:'approved',prov:[prov]});
  }
  if (!assessments[id].loci.includes(prov.locus)) assessments[id].loci.push(prov.locus);
}
function linkEvidence(s,p,t,relation,inverse,why,prov) {
  if (assessments[s].neighbors.some(n=>n.nodeId===t && n.relation===relation)) return;
  assessments[s].neighbors.push({nodeId:t,title:assessments[t].title,relation});
  assessments[t].neighbors.push({nodeId:s,title:assessments[s].title,relation:inverse});
  edges.push({s,p,t,why,prov:[prov],basis:'editorial',status:'approved'});
}
for(const dossier of read('research.json')) {
  const unit=dossier.id.replaceAll('-',''), id='kruse:research/'+dossier.id;
  assert.ok(!assessmentUnits.some(u=>u.path===unit));
  assessmentUnits.push({path:unit,n:dossier.evidence.length,name:dossier.title});
  assessments[id]={title:dossier.title,description:dossier.explanation,kind:'research',neighbors:[]};
  for(const [i,paper] of dossier.evidence.entries()) {
    const locus='ev:'+unit+'.'+(i+1), prov={locus,src:assessmentSource,cite:paper.url};
    const finding='kruse:finding/'+dossier.id+'-'+i, work='kruse:work/'+sourceKey(paper.url);
    assessmentPassages.push({locus,en:[paper.question,paper.method,paper.result,paper.scope].join(' '),props:{finding,source:paper.url}});
    const fields={source:paper.url,year:paper.year,method:paper.method,scope:paper.scope,result:paper.result,question:paper.question};
    addEvidenceNode(finding,'finding',paper.question,paper.result,prov,fields);
    addEvidenceNode(work,'work',paper.sourceTitle,paper.method,prov,{source:paper.url,year:paper.year});
    linkEvidence(id,'ASSESSED_WITH',finding,'Examines finding','Reviewed in',paper.question,prov);
    linkEvidence(finding,'DRAWN_FROM',work,'Drawn from','Examined for',paper.result,prov);
    for(const name of paper.namedAuthors ?? []) {
      const author='kruse:researcher/'+sourceKey(name);
      addEvidenceNode(author,'researcher',name,'Named contributor to '+paper.sourceTitle,prov,{source:paper.url});
      linkEvidence(author,'AUTHORED_SOURCE',work,'Named author of','Written by',name+' is a named author of '+paper.sourceTitle,prov);
    }
  }
}
writeFileSync(join(input,'evidence-entities.json'),JSON.stringify(assessments)+'\n');
write('corpus/ev.structure.json',{corpus:'ev',levels:['review','assessment'],units:assessmentUnits});
write('corpus/ev/passages.jsonl',assessmentPassages,true);
write('manifest.json', {contract:'visvarupa.pack/1',id:'kruse',slug:'jack-kruse',version:'1',title:{en:'Dr. Jack Kruse'},
  tradition:'interviews',thesis:'Explore the concepts, cited works and recordings in Jack Kruse’s interviews.',
  corpora:[{id:'yt',title:'Interview recordings',edition:'YouTube editions',levels:['recording','cue'],structure:'corpus/yt.structure.json',passages:'corpus/yt',sources:recordingSources},
    {id:'gl',title:'Reviewed term explanations',edition:'Atlas glossary',levels:['entry','paragraph'],structure:'corpus/gl.structure.json',passages:'corpus/gl',sources:[glossarySource]},
    {id:'ev',title:'Research assessments',edition:'Atlas source checks',levels:['review','assessment'],structure:'corpus/ev.structure.json',passages:'corpus/ev',sources:[assessmentSource]}],
  sources,licence:{data:'Original contributors retain their rights'},ui:{short:'Jack Kruse',order:10,accent:'#71BDAE',accent_light:'#246C63'}});
write('ontology.json',{extends:'core',kinds:{recording:{},research:{},term:{},finding:{},work:{},researcher:{}},predicates:{
  ASSESSED_WITH:{domain:['research'],range:['finding'],group:'semantic'},
  DRAWN_FROM:{domain:['finding'],range:['work'],group:'semantic'},
  AUTHORED_SOURCE:{domain:['researcher'],range:['work'],group:'semantic'},
  MEASURED_WITH:{domain:['term','concept'],range:['term','concept'],group:'semantic'},
  MENTIONS_TERM:{domain:['recording'],range:['concept','term'],group:'semantic'},
  INTRODUCES_TERM:{domain:['term','concept'],range:['term','concept'],group:'semantic'},
  FOLLOW_UP_READING:{domain:['concept','term'],range:['concept','term'],group:'semantic'},
  ESSAY_ON:{domain:['term'],range:['concept'],group:'semantic'},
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
