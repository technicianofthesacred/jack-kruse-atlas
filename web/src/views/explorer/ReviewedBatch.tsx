import {useState} from "react";
import {getJSON} from "../../lib/data";
import {href} from "../../lib/router";
import {GlossaryScope,GlossaryText} from "./TermLocation";
import {useLoad} from "./common";

type Pick={rank:number;term:string;id:string;score:number;videoId?:string;start?:number;termId?:string;paragraph?:number};
type Entry={title:string;paragraphs:string[];source:string;label:string;figures?:{src:string;alt:string;caption:string;credit:string;url:string;license?:string}[]};
const base="interviews/kruse/",pack={view:"explore",slug:"jack-kruse"} as const;
export default function ReviewedBatch(){
  const batch=useLoad("kruse-reviewed-batch",()=>Promise.all([
    getJSON<Pick[]>(base+"jev-top50.json"),getJSON<Record<string,Entry>>(base+"reading-terms.json"),
    getJSON<Record<string,{nodeId:string}>>(base+"term-ontology.json")
  ]));
  const [filter,setFilter]=useState("");
  const [selection,setSelection]=useState(1);
  if(!batch.data)return <p role="status">{batch.error?"Reviewed entries unavailable.":"Opening reviewed entries…"}</p>;
  const [picks,entries,locations]=batch.data;
  const matches=picks.filter(p=>(p.term+" "+entries[p.id].title).toLowerCase().includes(filter.toLowerCase()));
  const pick=matches.find(p=>p.rank===selection)??matches[0];
  const entry=pick && entries[pick.id];
  return <GlossaryScope><section aria-label="Top 50 reviewed picks">
    <label>Find a reviewed pick <input type="search" value={filter} onChange={e=>setFilter(e.target.value)}/></label>
    {pick && entry ? <><p><label>Ranked passage <select style={{maxWidth:"100%"}} value={pick.rank} onChange={e=>setSelection(Number(e.target.value))}>{matches.map(p=><option key={p.rank} value={p.rank}>{p.rank}. {p.term}</option>)}</select></label></p>
      <article className="research-detail"><h3>{entry.title}</h3>
        {entry.paragraphs.map(p=><p key={p}><GlossaryText text={p}/></p>)}
        {entry.figures?.map(f=><figure key={f.src} className="reader-figure"><a href={f.src} target="_blank" rel="noreferrer"><img src={f.src} alt={f.alt}/></a><figcaption>{f.caption} <a href={f.url}>{f.credit}</a>{f.license && <> · <a href={f.license}>License</a></>}</figcaption></figure>)}
        <p><a href={entry.source}>{entry.label} ↗</a></p><nav className="research-modes">
        <a href={href({...pack,sel:locations[pick.id].nodeId})}>Locate in graph →</a>
        {pick.videoId && pick.start!==undefined && <a href={href({...pack,read:pick.videoId,locus:String(pick.start)})}>Read the original transcript at {Math.floor(pick.start/60)}:{String(Math.floor(pick.start)%60).padStart(2,"0")} →</a>}
        {pick.termId && <a href={href({...pack,read:pick.termId.replaceAll("-",""),locus:"gl:"+pick.termId.replaceAll("-","")+"."+((pick.paragraph??0)+1)})}>Read the originating glossary paragraph →</a>}
        </nav></article></> : <p>No matching picks.</p>}
  </section></GlossaryScope>;
}
