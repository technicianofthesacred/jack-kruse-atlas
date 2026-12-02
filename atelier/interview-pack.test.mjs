import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = fileURLToPath(new URL('../', import.meta.url));
const base = join(root, 'web/public/data');
const read = path => JSON.parse(readFileSync(join(base,path), 'utf8'));
const slug = 'jack-kruse';
const source = read('interviews/kruse/index.json');
const dossiers = read('interviews/kruse/research.json');
const hash = read(slug + '/latest.json').hash;
const packFile = name => read(slug + '/' + hash + '/' + name);

test('the index, search API, layout, and universe share the compiled interview entities', () => {
  const matches = read('index.json').packs;
  assert.deepEqual(matches.map(p => p.slug), [slug]);
  assert.deepEqual(read('atelier.json').packs.map(p => p.slug), [slug]);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].hash, hash);
  const graph = packFile('fullgraph.json'), entities = packFile('entities.json').rows;
  assert.equal(graph.nodes.length, Object.values(read('interviews/kruse/evidence-entities.json')).filter(n=>n.kind!=='research').length + source.videos.length + source.concepts.length + dossiers.length + Object.values(read('interviews/kruse/term-ontology.json')).filter(t=>t.nodeId.startsWith('kruse:term/')).length);
  for (const d of dossiers) assert.ok(entities.some(row => row[0] === 'kruse:research/' + d.id && row[1] === d.title));
  assert.deepEqual(graph.labels, entities.map(r => r[1]));
  const universe = read('universe-3d.json');
  const constellation = universe.packs.find(p => p.slug === slug);
  assert.equal(constellation.count, entities.length);
  assert.deepEqual(universe.labels.slice(constellation.offset,constellation.offset+constellation.count), graph.labels);
  const api = read('api-index.json');
  const apiPack = api.packs.find(p => p.slug === slug);
  assert.deepEqual(api.ents.slice(apiPack.offset,apiPack.offset+apiPack.n).map(r=>r[0]), entities.map(r=>r[0]));
  const register = read('atelier.json').packs.find(p => p.slug === slug);
  assert.equal(register.sources.length, source.videos.length + 2);
});

test('graph evidence and source moments resolve to the original recording cues', () => {
  const loci = read(slug + '/interview-loci.json');
  const tracks = new Map(source.videos.map(v => [String(v.order),read('interviews/kruse/' + v.transcript)]));
  const orders = new Map(source.videos.map(v=>[v.id,String(v.order)]));
  for (const concept of source.concepts) for (const moment of concept.moments) {
    const [unit, index] = loci[moment.videoId][moment.start].slice(3).split('.');
    assert.equal(unit, orders.get(moment.videoId));
    assert.equal(tracks.get(unit)[Number(index)-1].start, moment.start);
  }
  const native = join(root, 'build/interview-packs', slug);
  const nativeEdges = readFileSync(join(native, 'edges/relationships.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line));
  for (const d of dossiers) {
    const unit = orders.get(d.videoId);
    const cueIndex = tracks.get(unit).findIndex(cue => cue.start === d.start);
    assert.ok(cueIndex >= 0);
    const locus = 'yt:' + unit + '.' + (cueIndex + 1);
    assert.equal(loci[d.videoId][d.start], locus);
    const links = nativeEdges.filter(edge => edge.s === 'kruse:research/' + d.id && edge.p !== 'ASSESSED_WITH');
    const expected = [
      ['REVIEWS_PASSAGE_FROM', 'kruse:recording/' + unit],
      ...d.relatedConceptIds.map(id => ['EXPLORES_CONCEPT', 'kruse:concept/' + id]),
    ];
    assert.deepEqual(links.map(e => [e.p, e.t]).sort(), expected.sort());
    for (const link of links) {
      assert.equal(link.basis, 'editorial');
      assert.deepEqual(link.prov.map(p => [p.locus, p.to]), [[locus, locus]]);
    }
  }
  const manifest = packFile('manifest.json');
  let count = 0;
  for(let i=0;i<manifest.prov_buckets;i++) for (const edge of Object.values(packFile('prov/' + i + '.json'))) {
    assert.ok(edge.prov.length);
    for(const p of edge.prov) {
      if (p.locus.startsWith('ev:')) {assert.equal(p.src,'src:research-assessments');assert.ok(p.cite.startsWith('https://'));continue;}
      if (p.locus.startsWith('gl:')) {assert.equal(p.src,'src:reader-glossary');continue;}
      const [unit,n] = p.locus.slice(3).split('.');
      assert.ok(tracks.get(unit)[Number(n)-1].text);
    }
    count++;
  }
  assert.equal(count, manifest.counts.edges);
});

test('regenerating the native pack from the same records is deterministic', () => {
  const dir=join(root,'build/interview-packs',slug);
  function digest() {
    const hash=createHash('sha256');
    for(const name of readdirSync(dir,{recursive:true}).sort()) {
      if(name.endsWith('.json') || name.endsWith('.jsonl')) hash.update(name).update(readFileSync(join(dir,name)));
    }
    return hash.digest('hex');
  }
  const before=digest();
  execFileSync(process.execPath,['atelier/interview-pack.mjs'],{cwd:root});
  assert.equal(digest(),before);
});

test('a reviewed attribution retains its original cue, papers, methods, inference limits and open questions', () => {
  const dossiers = read('interviews/kruse/research.json');
  const graph = read('interviews/kruse/research-graph.json');
  const byId = new Map(graph.nodes.map(n=>[n.id,n]));
  for (const edge of graph.edges) assert.ok(byId.has(edge.from) && byId.has(edge.to));
  for (const dossier of dossiers) {
    const edges = graph.edges.filter(edge=>edge.from==='research:'+dossier.id);
    assert.equal(edges.filter(e=>e.relation==='assessed_with').length,dossier.evidence.length);
    assert.equal(edges.filter(e=>e.relation==='leaves_open').length,dossier.openQuestions.length);
    for (const edge of edges.filter(e=>e.relation==='assessed_with')) {
      const assessment=byId.get(edge.to);
      assert.ok(assessment.method && assessment.result && assessment.scope);
    }
    assert.ok(graph.nodes.some(n=>n.id==='youtube:'+dossier.videoId+'@'+dossier.start));
  }
});

test('reviewed terms reuse canonical nodes and distinguish transcript from editorial provenance',()=>{
  const terms=read('interviews/kruse/term-ontology.json');
  assert.equal(terms.hall.nodeId,'kruse:concept/hall-effect');
  assert.equal(terms.ct7.nodeId,'kruse:term/ct7');
  const native=join(root,'build/interview-packs',slug);
  const rows=file=>readFileSync(join(native,file),'utf8').trim().split('\n').map(line=>JSON.parse(line));
  const edges=rows('edges/relationships.jsonl');
  const loci=new Set(rows('corpus/gl/passages.jsonl').map(p=>p.locus));
  const measurement=edges.find(e=>e.s===terms.hall.nodeId && e.p==='MEASURED_WITH' && e.t===terms.voltage.nodeId);
  assert.ok(measurement?.prov.some(p=>loci.has(p.locus) && p.cite.includes('nist.gov')));
  for(const term of Object.values(terms)) {
    assert.ok(packFile('entities.json').rows.some(row=>row[0]===term.nodeId));
    for(const m of term.mentions) assert.ok(edges.some(e=>e.p==='MENTIONS_TERM' && e.t===term.nodeId && e.prov.some(p=>p.locus===m.locus)));
    for(const n of term.neighbors.filter(n=>n.relation==='Follow-up reading')) assert.ok(edges.some(e=>e.s===term.nodeId && e.t===n.nodeId && e.p==='FOLLOW_UP_READING' && e.prov.every(p=>loci.has(p.locus))));
  }
});

test('each dossier connects to its findings, source works and documented authors in the native pack',()=>{
  const index=read('interviews/kruse/evidence-entities.json');
  const ids=new Set(packFile('entities.json').rows.map(r=>r[0]));
  const authored=id=>index[id].neighbors.filter(n=>n.relation==='Written by').map(n=>n.title).sort();
  for(const dossier of dossiers) {
    const findings=index['kruse:research/'+dossier.id].neighbors.filter(n=>n.relation==='Examines finding');
    assert.equal(findings.length,dossier.evidence.length);
    for(const [i,f] of findings.entries()) {
      const paper=dossier.evidence[i], finding=index[f.nodeId];
      const work=finding.neighbors.find(n=>n.relation==='Drawn from');
      assert.ok(ids.has(f.nodeId) && ids.has(work.nodeId));
      assert.equal(finding.scope,paper.scope);
      assert.equal(index[work.nodeId].source,paper.url);
      assert.deepEqual(authored(work.nodeId),[...(paper.namedAuthors ?? [])].sort());
    }
  }
});

test('every learning step opens a compiled graph entity and any linked transcript cue exists', () => {
  const ids=new Set(packFile('entities.json').rows.map(row=>row[0]));
  const tracks=new Map(source.videos.map(v=>[v.id,read('interviews/kruse/'+v.transcript)]));
  for(const path of read('interviews/kruse/knowledge-paths.json')) for(const step of path.steps){
    assert.ok(ids.has(step.nodeId),path.id+' → '+step.nodeId);
    if(step.videoId) assert.ok(tracks.get(step.videoId)?.some(c=>c.start===step.start),step.title);
  }
});

test('reader coverage agrees with the compiled glossary and its local illustrations',()=>{
  const prefix='interviews/kruse/';
  const glossary=read(prefix+'reading-terms.json');
  const report=read(prefix+'reader-coverage.json');
  const nodes=read(prefix+'term-ontology.json');
  const covered=new Set(Object.values(glossary).map(term=>term.graphConceptId));
  assert.deepEqual(report.missingConcepts,source.concepts.filter(c=>!covered.has(c.id)).map(c=>c.id));
  assert.equal(report.reviewedTerms,Object.keys(glossary).length);
  for(const [id,term] of Object.entries(glossary)){
    assert.ok(nodes[id]?.nodeId,id);
    for(const figure of term.figures??[])assert.ok(readFileSync(join(root,'web/public',figure.src)).length>0,figure.src);
  }
});

test('the 50 reviewed Jev picks resolve to definitions and to their original cue or explanation',()=>{
  const prefix='interviews/kruse/';
  const picks=read(prefix+'jev-top50.json'), terms=read(prefix+'term-ontology.json'), dictionary=read(prefix+'reading-terms.json');
  assert.deepEqual(picks.map(p=>p.rank),Array.from({length:50},(_,i)=>i+1));
  for(const p of picks){
    assert.ok(dictionary[p.id].source && dictionary[p.id].paragraphs.length,p.term);
    const place=terms[p.id];
    assert.ok(place?.nodeId,p.term);
    if(p.videoId)assert.ok(place.mentions.some(m=>m.videoId===p.videoId && m.start===p.start),p.term);
    else assert.ok(dictionary[p.termId]?.paragraphs[p.paragraph],p.term);
  }
});
