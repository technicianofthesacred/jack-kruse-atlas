// Assemble the reader for one collection from its editorial files.
import assert from 'node:assert/strict';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {join,resolve,relative,sep} from 'node:path';
const [collection, output, publicRoot]=process.argv.slice(2);
if(!publicRoot)throw Error('Usage: node atelier/publish-reader.mjs <collection> <output data directory> <public root>');
const read=(dir,file)=>JSON.parse(readFileSync(join(dir,file),'utf8'));
const terms=read(collection,'reading-terms.json');
const figures=existsSync(join(collection,'term-figures.json'))?read(collection,'term-figures.json'):{};
const index=read(output,'index.json');
const discoveries=read(output,'term-candidates.json').candidates;
for(const [id,items] of Object.entries(figures)){
  assert.ok(terms[id],'Unknown illustrated term '+id);
  for(const f of items){
    assert.ok(f.src.startsWith('/assets/') && f.alt && f.caption && f.credit && /^https:\/\//.test(f.url),'Incomplete figure for '+id);
    const asset=resolve(publicRoot,'.'+f.src);
    assert.ok(!relative(resolve(publicRoot,'assets'),asset).startsWith('..'+sep) && existsSync(asset),'Missing asset '+f.src);
  }
  terms[id].figures=items;
}
for(const [id,term] of Object.entries(terms)){
  assert.ok(term.paragraphs.length && term.aliases.length && term.source && term.label,'Incomplete reader entry '+id);
  for(const next of term.next)assert.ok(terms[next],'Unknown next entry '+next);
}
const covered=new Set(Object.values(terms).map(t=>t.graphConceptId).filter(Boolean));
const missing=index.concepts.filter(c=>!covered.has(c.id)).map(c=>c.id);
const report={concepts:index.concepts.length,coveredConcepts:index.concepts.length-missing.length,missingConcepts:missing,reviewedTerms:Object.keys(terms).length,illustratedTerms:Object.keys(figures).length,distinctFigures:new Set(Object.values(figures).flat().map(f=>f.src)).size,unreviewedCandidates:discoveries.filter(c=>!c.reviewedId).length};
for(const [file,obj] of [['reading-terms.json',terms],['reader-coverage.json',report]]) writeFileSync(join(output,file),JSON.stringify(obj)+'\n');
console.log('Reader coverage:',JSON.stringify(report));
