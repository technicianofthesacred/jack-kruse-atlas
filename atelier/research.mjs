import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = join(root,'collections/kruse');
const output = join(root,'web/public/data/interviews/kruse');
const read = p => JSON.parse(readFileSync(join(source,p),'utf8'));
const write = (name,data) => writeFileSync(join(output,name),JSON.stringify(data)+'\n');
const hash = url => createHash('sha256').update(url).digest('hex').slice(0,24);
const dossiers = [...readdirSync(join(source,'dossiers')).filter(file=>file.endsWith('.json')).sort().map(f=>read('dossiers/'+f)), ...read('research.json')];
const discovery = read('discovery/candidates.json');
const index = read('index.json');
const starts = new Map(index.videos.map(v=>[v.id,new Set(read(v.transcript).map(c=>c.start))]));
const nodes = new Map(), edges = [];
const node = (id,type,data) => { if (!nodes.has(id)) nodes.set(id,{id,type,...data}); return id; };
const edge = (from,relation,to) => edges.push({from,relation,to});
const ids = new Set();
for (const d of dossiers) {
  assert.match(d.id,/^[a-z0-9-]+$/);
  assert.ok(!ids.has(d.id) && starts.get(d.videoId)?.has(d.start),d.id);
  ids.add(d.id);
  assert.ok(d.claim && d.reasoning?.length && d.openQuestions?.length && d.evidence?.length,d.id);
  const claim=node('research:'+d.id,'claim-review',{title:d.title,claim:d.claim,assessment:d.assessment,reasoning:d.reasoning,explanation:d.explanation});
  const recording=node('youtube:'+d.videoId,'recording',{title:index.videos.find(v=>v.id===d.videoId).title});
  const cue=node(recording+'@'+d.start,'timestamp',{start:d.start,url:'https://www.youtube.com/watch?v='+d.videoId+'&t='+Math.floor(d.start)+'s'});
  edge(claim,'reviews_passage',cue); edge(cue,'in_recording',recording);
  for (const term of d.relatedConceptIds) {
    assert.ok(index.concepts.some(c=>c.id===term),term);
    edge(claim,'discusses',node('kruse:concept/'+term,'concept',{title:index.concepts.find(c=>c.id===term).title}));
  }
  for (const [i,e] of d.evidence.entries()) {
    for (const key of ['sourceTitle','url','year','question','method','result','scope']) assert.ok(e[key],d.id+' '+key);
    assert.equal(new URL(e.url).protocol,'https:');
    const work=node('work:'+hash(e.url),'source',{title:e.sourceTitle,year:e.year,url:e.url});
    for (const name of e.namedAuthors || []) {
      const author=node('researcher:'+hash(name),'researcher',{name});
      if (!edges.some(e=>e.from===author && e.to===work && e.relation==='authored')) edge(author,'authored',work);
    }
    const finding=node(claim+'/finding/'+i,'evidence-assessment',{question:e.question,method:e.method,result:e.result,scope:e.scope});
    edge(claim,'assessed_with',finding);edge(finding,'drawn_from',work);
  }
  d.openQuestions.forEach((q,i)=>edge(claim,'leaves_open',node(claim+'/question/'+i,'open-question',{question:q})));
}
const vocabulary=read('discovery/dossier-matches.json');
const candidateIds=new Set(discovery.candidates.map(c=>c.id));
for (const [id,terms] of Object.entries(vocabulary)) {
  assert.ok(ids.has(id)); for(const term of terms) assert.ok(candidateIds.has(term),term);
}
for (const c of discovery.candidates) {
  c.dossierIds=dossiers.filter(d=>(vocabulary[d.id]||[]).includes(c.id) ||
    (['reference','attribution'].includes(c.kind) && c.mentions.some(m=>m.videoId===d.videoId && d.start>=m.start && d.start<m.end))).map(d=>d.id);
  for(const id of c.dossierIds) edge(node('lead:'+c.id,'transcript-lead',{title:c.title,status:c.status}), 'reviewed_in','research:'+id);
}
for(const d of dossiers) d.relatedDossierIds=dossiers.filter(other=>d!==other && (other.relatedConceptIds.some(id=>d.relatedConceptIds.includes(id)) || other.evidence.some(e=>d.evidence.some(a=>a.url===e.url)))).map(x=>x.id);
mkdirSync(output,{recursive:true});
write('research.json',dossiers);write('discovery.json',discovery);write('research-graph.json',{nodes:[...nodes.values()],edges});
console.log('Compiled',dossiers.length,'dossiers,',dossiers.reduce((n,d)=>n+d.evidence.length,0),'evidence assessments and',discovery.candidates.length,'research leads.');
