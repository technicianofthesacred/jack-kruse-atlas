// Materialize a readable caption concordance for each concept in this edition.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const base = fileURLToPath(new URL('../web/public/data/interviews/kruse/', import.meta.url));
const read = file => JSON.parse(readFileSync(join(base, file), 'utf8'));
const directory = join(base, 'topics');
mkdirSync(directory, {recursive:true});
const index = read('index.json');
const tracks = index.videos.map(video => ({video, cues:read('transcripts/'+video.id+'.json')}));
const aliases = {
  'brain-gut-11': /brain[- ]gut (?:eleven|11)/,
  'circadian-rhythms': /circadian|body clocks?|biological clocks?|suprachiasmatic/,
  thermogenesis: /thermogen\w*|ct[- ]?7|cold (?:environments?|exposures?|plung\w*|water|showers?|therap\w*|adapt\w*|receptors?)|ice baths?|brown (?:fat|adipose)|mamm?alian div(?:e|ing) reflex/,
  'energy-epigenetics': /energy and epigenetics/,
  'rf-shielding': /faraday|radio shielding|rf shielding/,
  'learning-routes': /reading (?:order|sequence)|where (?:should|do) (?:i|we) start/,
  'hall-effect': /hall effect/,
  'lamp-spectra': /(?:fluorescent|incandescent|led|halogen) (?:lamp|bulb|light)s?/,
  leptin: /leptin|leptin resistance|melanocortin|milano corton/,
  lobbying: /lobby(?:ing|ists?)|political lobby/,
  melatonin: /melatonin/,
  'vermont-2017': /nourish vermont|vermont (?:2017|twenty seventeen)/,
  'photoelectric-effect': /photo[- ]?electric effect/,
  polarization: /polari[sz](?:ed light|ation|ing filter)/,
  'flexner-report': /flexner|flexnor/,
  'sharma-fable': /monk who sold his ferrari|robin sharma/,
  quilt: /the quilt/,
  'industry-documents': /industry documents|tobacco (?:industry|documents)|public relations/,
  'patriot-act': /patriot act/,
};
// Reviewed continuations also catch pronouns, clipped caption spellings and topic changes.
const cold = {
  SiBFtwbyv44:[[11274,11310,'Mountain climbing anecdote and temperature'],[12862,13145,'Cold exposure, diving reflex, temperature and the proposed cellular mechanism']],
  luMHcGTAhA8:[[705,774,'Cold and sunlight as environmental cues'],[1624,1660,'Weather and outdoor exposure'],[2313,2356,'Seasonal temperature and water'],[4839,4902,'Cold exposure, breathing and Wim Hof']],
  oK9_j6fa2P4:[[810,892,'Mountain climbers, diet and cold exposure'],[1105,1150,'Kruse connects temperature and metabolism'],[2397,2434,'Temperature, latitude and evolutionary history'],[4921,4980,'Cold and the proposed production of ultraviolet light'],[9678,9738,'Question about internally generated light'],[11287,11334,'Temperature and metabolism']],
};
function cueAt(cues, time) {
  let lo=0, hi=cues.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(cues[mid].end<=time) lo=mid+1;else hi=mid;}
  return Math.min(lo,cues.length-1);
}
function parts(cues) {
  const out=[];
  for(const cue of cues){
    let chunk=out.at(-1);
    if(!chunk || cue.start-chunk.start>=32){chunk={start:cue.start,end:cue.end,text:''};out.push(chunk);}
    chunk.end=cue.end;
    chunk.text+=(chunk.text?' ':'')+cue.text;
  }
  return out;
}
function findPassages(concept,{video,cues}){
  const anchors=concept.moments.filter(m=>m.videoId===video.id).map(m=>({start:m.start,end:m.end,reason:m.note}));
  const pattern=new RegExp('\\b(?:'+aliases[concept.id].source+')\\b','gi');
  let position=0;
  const offsets=cues.map(c=>{const from=position;position+=c.text.length+1;return from;});
  const text=cues.map(c=>c.text).join(' ');
  let i=0;
  for(const match of text.matchAll(pattern)){
    while(i+1<cues.length && offsets[i+1]<=match.index)i++;
    let last=i;
    while(last+1<cues.length && offsets[last+1]<match.index+match[0].length)last++;
    anchors.push({start:cues[i].start,end:cues[last].end,reason:match[0]});
  }
  if(concept.id==='thermogenesis') for(const [start,end,reason] of cold[video.id]??[])anchors.push({start,end,reason});
  anchors.sort((a,b)=>a.start-b.start || a.end-b.end);
  const windows=[];
  for(const anchor of anchors){
    const first=cueAt(cues,Math.max(0,anchor.start-20)), last=cueAt(cues,anchor.end+32);
    let current=windows.at(-1);
    if(!current || cues[first].start-cues[current.last].end>12){current={first,last,anchors:[]};windows.push(current);}
    current.last=Math.max(last,current.last);current.anchors.push(anchor);
  }
  return windows.map(({first,last,anchors})=>{
    const selected=cues.slice(first,last+1),start=cues[first].start,end=cues[last].end;
    return {id:video.id+'-'+Math.round(start*1000),videoId:video.id,videoTitle:video.title,start,end,text:selected.map(c=>c.text).join(' '),segments:parts(selected),anchors};
  });
}
for(const concept of index.concepts){
  const passages=tracks.flatMap(track=>findPassages(concept,track));
  // These two introductory uploads repeat the same talk with different time offsets.
  // Label only matching windows. Different introductions or edits need their own entry.
  const words = text => new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? []);
  const welcome = passages.filter(p=>p.videoId==='XAES7WtI-s0');
  for(const passage of passages.filter(p=>p.videoId==='ucebefPfnNw')){
    const a=words(passage.text);
    const match=welcome.find(p=>{
      if(Math.abs(passage.start-p.start)>14)return false;
      const b=words(p.text),shared=[...a].filter(word=>b.has(word)).length;
      return shared/(a.size+b.size-shared)>.65;
    });
    if(match)passage.duplicateOf=match.id;
  }
  const result={id:concept.id,title:concept.title,coverage:{videosScanned:tracks.length,cuesScanned:tracks.reduce((n,t)=>n+t.cues.length,0),passages:passages.length,recordings:new Set(passages.map(p=>p.videoId)).size},passages};
  writeFileSync(join(directory,concept.id+'.json'),JSON.stringify(result)+'\n');
}
