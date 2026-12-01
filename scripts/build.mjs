import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildGraph, resolveProjectConfig, validateProjectConfigDoc} from '@mnstry/atelier';

const root = fileURLToPath(new URL('../', import.meta.url));
const project = resolveProjectConfig({cwd:root, argv:[], env:{}, writeLocalState:false});
assert.deepEqual(validateProjectConfigDoc(project.config), []);
const graph = buildGraph(project);
assert.deepEqual(graph.errors, []);
assert.deepEqual(graph.diagnostics, []);
const graphId = (kind,id) => 'kruse:'+kind+'/'+(kind==='videos' ? Buffer.from(id,'utf8').toString('hex') : id);
const byNode = new Map();
const videos = [], concepts = [], passages = [], references = [];
const collections = {videos,concepts,passages,references};
for (const node of graph.nodes) {
  assert.equal(node.audience,'public');
  assert.equal(node.repoAccess.readBoundary,'public');
  const obj = JSON.parse(fs.readFileSync(path.join(root,'records',node.path),'utf8'));
  const kind=node.path.split('/')[0];
  assert.equal(node.id,graphId(kind,obj.id));
  assert.equal(node.title,obj.title);
  collections[kind].push(obj);
  byNode.set(node.id,obj);
}
const declared = graph.edges.filter(e=>e.declared);
const keys = new Set(declared.map(e=>[e.source,e.type,e.target].join('|')));
function linked(source,type,target) {
  assert.ok(keys.has([source,type,target].join('|')), 'Missing declared relationship: '+source+' '+type+' '+target);
}
function at(kind,id) {
  const obj=byNode.get(graphId(kind,id));
  assert.ok(obj,'Missing '+kind+'/'+id);
  return obj;
}
for (const video of videos) {
  assert.match(video.id,/^[a-zA-Z0-9_-]{11}$/);
  const url=new URL(video.url);
  assert.ok(url.hostname==='www.youtube.com' && url.searchParams.get('v')===video.id);
  assert.ok(video.segments.length>0 && video.duration>0 && video.speaker && video.method);
  let previousChapter=-1;
  for (const chapter of video.chapters || []) {
    assert.ok(chapter.title.trim() && Number.isFinite(chapter.start) && chapter.start >= 0 && chapter.start > previousChapter && chapter.start < video.duration);
    previousChapter = chapter.start;
  }
  let previous=-1;
  for(const cue of video.segments) {
    assert.ok(cue.text.trim() && Number.isFinite(cue.start) && Number.isFinite(cue.end));
    assert.ok(cue.start>=0 && cue.start>=previous && cue.end>cue.start && cue.end<=video.duration+0.5);
    previous=cue.start;
  }
}
const moments = new Map(concepts.map(c=>[c.id,[]]));
for(const p of passages) {
  const id='kruse:passages/'+p.id;
  const v=at('videos',p.videoId);
  linked(id,'belongs_to',graphId('videos',v.id));
  assert.ok(v.segments.some(s=>s.start===p.start) && v.segments.some(s=>s.end===p.end) && p.end>p.start,
    'Passage must begin and end on actual caption boundaries: '+p.id);
  const topics=declared.filter(e=>e.source===id && e.type==='evidences');
  assert.ok(topics.length, 'Unassigned passage '+p.id);
  for(const edge of topics) {
    const c=byNode.get(edge.target);
    moments.get(c.id).push({videoId:v.id,start:p.start,end:p.end,note:p.note,id:p.id});
  }
}
const edges=[];
const edgePairs=new Set();
for (const c of concepts) {
  c.moments=moments.get(c.id).sort((a,b)=>a.videoId.localeCompare(b.videoId,'en') || a.start-b.start);
  assert.ok(c.moments.length && c.definition && c.resources.length);
  for(const r of c.resources){
    linked('kruse:concepts/'+c.id,'depends_on','kruse:references/'+r.referenceId);
    assert.equal(at('references',r.referenceId).url,r.url);
    assert.equal(new URL(r.url).protocol,'https:');
  }
  for(const e of c.connections) {
    linked('kruse:concepts/'+c.id,'related','kruse:concepts/'+e.target);
    const pair=[c.id,e.target].sort().join('|');
    assert.ok(c.id!==e.target && !edgePairs.has(pair));
    edgePairs.add(pair);
    const evidence=e.passages.map(id=>at('passages',id));
    assert.ok(e.reason && evidence.length);
    for (const conceptId of [c.id,e.target]) {
      assert.ok(evidence.some(p=>keys.has(['kruse:passages/'+p.id,'evidences','kruse:concepts/'+conceptId].join('|'))));
    }
    edges.push({source:c.id,target:e.target,reason:e.reason,passages:e.passages});
  }
}
videos.sort((a,b)=>a.order-b.order || a.id.localeCompare(b.id,'en'));
concepts.sort((a,b)=>a.title.localeCompare(b.title,'en'));
const write=(name,obj)=>fs.writeFileSync(path.join(root,'site',name),JSON.stringify(obj,null,2)+'\n');
fs.mkdirSync(path.join(root, 'site', 'transcripts'), {recursive:true});
const videoIndex = videos.map(({segments, ...video}) => {
  const transcript = 'transcripts/' + video.id + '.json';
  write(transcript, segments);
  return {...video, transcript, cueCount:segments.length};
});
for (const file of fs.readdirSync(path.join(root, 'site', 'transcripts'))) {
  assert.ok(videoIndex.some(video => video.transcript === 'transcripts/' + file), 'Stale generated transcript: ' + file);
}
write('data.json',{videos:videoIndex,concepts,edges});
write('graph.json',{schema:graph.schema,compiler:'@mnstry/atelier@0.4.0',nodes:graph.nodes.map(n=>({id:n.id,title:n.title,type:n.type,file:'records/'+n.path})),edges:declared.map(e=>({source:e.source,type:e.type,target:e.target}))});
console.log(`Verified ${videos.length} videos, ${videos.reduce((n,v)=>n+v.segments.length,0)} cues, ${concepts.length} concepts and works, ${passages.length} passages, ${references.length} reading references, ${edges.length} annotated concept links and ${declared.length} Atelier relationships.`);
