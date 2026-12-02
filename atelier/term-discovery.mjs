// Scan source text for teachable terms. A match nominates a term for review.
import {readFileSync, writeFileSync, renameSync, rmSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';

const stop = new Set('a an the and or my your his her our their that these those this what which when then how why some its you we they i he she it in with of very about another different certain something basically actually just is are was were means mean so really like at here there people first second last same called call known as well little kind'.split(' '));
const normal = s => s.trim().toLowerCase().replace(/\s+/g,' ');
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const word = "[a-zA-Z][a-zA-Z0-9’'-]*";
const signals = [
  ['abbreviation or alphanumeric name', /\b(?:[A-Z]{2,8}\d{0,3}|(?:[A-Za-z]{1,5}-?|[A-Z]{2,5} )\d{1,3})\b/g],
  ['named person or work', /\b[A-Z][a-z]{2,}(?: [A-Z][a-z]{2,}){1,2}\b/g],
  ['named mechanism or technical phrase', new RegExp('\\b('+word+' (?:effect|reflex|coefficient|paradox|syndrome|receptor|algorithm|transform|theorem|equation|resonance|pathway|criterion|principle|protocol|oscillator))\\b','gi')],
  ['specialist word form', /\b[a-z]{3,}(?:genesis|ometry|oscopy|ogenesis|tropism|phoresis|morphism|kinetics|escence|ostatic)\b/gi],
  ['speaker gives a name', new RegExp("\\b(?:known as|also called|we call (?:it|this)|the term) (?:the |an? )?("+word+"(?: "+word+"){0,2})",'gi')],
  ['speaker explains a term', new RegExp('\\b('+word+'(?: '+word+'){0,2}) (?:refers to|is defined as|is the term for)\\b','gi')],
  ['attribution to a person', /\b(?:according to|discovered by|developed by|invented by) ([a-z][a-z'-]+ [a-z][a-z'-]+)\b/gi],
];
const trimCandidate=(raw,reason)=>{
  let words=raw.trim().split(/\s+/);
  if(reason==='speaker explains a term') {
    const boundary=words.findLastIndex(w=>stop.has(normal(w)));
    words=words.slice(boundary+1);
  } else if(reason==='speaker gives a name') {
    const boundary=words.findIndex(w=>stop.has(normal(w)));
    if(boundary>=0) words=words.slice(0,boundary);
  }
  if(!words.length || words.some(w=>stop.has(normal(w)))) return '';
  return words.join(' ');
};

export function discover(videos, reviewed={}) {
  const aliases=new Map(), results=new Map();
  for(const [id,entry] of Object.entries(reviewed)) for(const alias of entry.aliases??[]){
    if(typeof alias!=='string' || !alias.trim()) throw Error('Invalid alias in '+id);
    const key=normal(alias);
    if(aliases.has(key) && aliases.get(key)!==id) throw Error('Ambiguous alias: '+alias);
    aliases.set(key,id);
  }
  const rules=[...signals];
  if(aliases.size) rules.push(['reviewed alias',new RegExp('(?<![\\p{L}\\p{N}])(?:'+[...aliases.keys()].sort((a,b)=>b.length-a.length).map(escape).join('|')+')(?![\\p{L}\\p{N}])','giu')]);
  function scan(cues, origin) {
    if(!cues.length)return;
    const starts=[];let cursor=0;
    const body=cues.map(c=>{starts.push(cursor);cursor+=c.text.length+1;return c.text}).join(' ');
    for(const [reason,pattern] of rules){
      let cueIndex=0;
      for(const match of body.matchAll(pattern)){
        const raw=match[1]??match[0];
        const term=reason==='reviewed alias'?raw:trimCandidate(raw,reason);
        if(!term) continue;
        const location=match.index+match[0].lastIndexOf(raw)+raw.indexOf(term);
        while(cueIndex+1<cues.length && starts[cueIndex+1]<=location)cueIndex++;
        const reviewedId=aliases.get(normal(term));
        const id=reviewedId?'reviewed:'+reviewedId:normal(term);
        const item=results.get(id)??{term:reviewedId?reviewed[reviewedId].aliases[0]:term,reviewedId,reasons:new Set(),mentions:new Map(),inExplanations:new Map()};
        item.reasons.add(reason);
        const text=cues.slice(Math.max(0,cueIndex-1),cueIndex+3).map(c=>c.text).join(' ');
        if(origin.videoId){
          const start=cues[cueIndex].start;
          item.mentions.set(origin.videoId+'@'+start,{videoId:origin.videoId,start,text});
        } else if(origin.termId!==reviewedId) {
          item.inExplanations.set(origin.termId+'@'+origin.paragraph,{...origin,text});
        }
        results.set(id,item);
      }
    }
  }
  for(const {id,cues} of videos) {
    let block=[];
    for(const cue of cues){
      if(typeof cue.text!=='string' || !Number.isFinite(cue.start))throw Error('Invalid cue in '+id);
      const prev=block.at(-1);
      if(prev && cue.start-(prev.end??prev.start)>8){scan(block,{videoId:id});block=[]}
      block.push(cue);
    }
    scan(block,{videoId:id});
  }
  for(const [termId,entry] of Object.entries(reviewed)) for(const [paragraph,text] of (entry.paragraphs??[]).entries())scan([{text}],{termId,paragraph});
  const candidates=[...results.values()].filter(x=>x.mentions.size||x.inExplanations.size).map(x=>({...x,reasons:[...x.reasons],mentions:[...x.mentions.values()],inExplanations:[...x.inExplanations.values()]}));
  // Put passages with direct evidence of teaching or attribution ahead of typography alone.
  const strong = new Set(['speaker gives a name','speaker explains a term','attribution to a person','named mechanism or technical phrase']);
  const priority = item => Number(!item.reviewedId) * 4 + Number(item.reasons.some(reason=>strong.has(reason))) * 2 + Number(item.inExplanations.length>0);
  candidates.sort((a,b)=>priority(b)-priority(a) || b.reasons.length-a.reasons.length || b.mentions.length-a.mentions.length || a.term.localeCompare(b.term,'en'));
  return {candidates};
}

if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [indexFile,entriesFile,out]=process.argv.slice(2);
  if(!out)throw Error('Usage: node atelier/term-discovery.mjs <corpus-index.json> <reviewed-terms.json> <output.json>');
  const read=p=>JSON.parse(readFileSync(p,'utf8'));
  const videos=read(indexFile).videos.map(({id,transcript})=>({id,cues:read(resolve(dirname(indexFile),transcript))}));
  const result=discover(videos,read(entriesFile));
  const tmp=out+'.'+randomUUID()+'.tmp';
  try{writeFileSync(tmp,JSON.stringify(result)+'\n');renameSync(tmp,out)}finally{rmSync(tmp,{force:true})}
}
