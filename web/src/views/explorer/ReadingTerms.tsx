import {useEffect, useMemo, useRef, useState} from "react";

import {getJSON} from "../../lib/data";
import {useLoad} from "./common";

type Figure={src:string;alt:string;caption:string;credit:string;url:string;license?:string};
type Entry={figures?:Figure[];title:string;paragraphs:string[];next:string[];source:string;label:string;aliases:string[]};
type Entries=Record<string,Entry>;
type Matcher={pattern:RegExp;ids:Map<string,string>};
function makeMatcher(entries?:Entries):Matcher|undefined {
  const ids=new Map<string,string>();
  for(const [id,entry] of Object.entries(entries ?? {})){
    for(const alias of entry.aliases) ids.set(alias.toLowerCase(),id);
  }
  if(!ids.size)return;
  const alternatives=[...ids.keys()].sort((a,b)=>b.length-a.length).map(alias=>Array.from(alias,c=>/[a-z0-9 ]/i.test(c)?c:"\\u{"+c.codePointAt(0)!.toString(16)+"}").join(""));
  return {ids,pattern:new RegExp("(?<![\\p{L}\\p{N}_])("+alternatives.join("|")+")(?![\\p{L}\\p{N}_])","giu")};
}
export function ReadingTerms({text,onTerm,matcher,exclude}:{text:string;onTerm:(id:string)=>void;matcher?:Matcher;exclude?:string}){
  if(!matcher)return <>{text}</>;
  return <>{text.split(matcher.pattern).map((word,i)=>i%2 && matcher.ids.get(word.toLowerCase())!==exclude?<button className="reading-term" key={i} onClick={()=>onTerm(matcher.ids.get(word.toLowerCase())!)}>{word}</button>:word)}</>;
}
export function useTermReader(file:string, graphHref?:(id:string)=>string){
  const places=useLoad(graphHref?file.replace(/[^/]+$/,"term-ontology.json"):null,()=>getJSON<Record<string,{nodeId:string}>>(file.replace(/[^/]+$/,"term-ontology.json")));
  const {data:entries}=useLoad(file,()=>getJSON<Entries>(file));
  const matcher=useMemo(()=>makeMatcher(entries),[entries]);
  const [trail,setTrail]=useState<string[]>([]);
  const ref=useRef<HTMLDialogElement>(null);
  const key=trail.at(-1);
  useEffect(()=>{if(key && !ref.current?.open)ref.current?.showModal();},[key]);
  const entry=key && entries?.[key];
  return {matcher,open:(k:string)=>setTrail([k]),dialog:<dialog className="term-reader" ref={ref} aria-label="Concept explanation" onClose={()=>setTrail([])}>
    {entry && entries && <><nav><button className="btn" onClick={()=>ref.current?.close()}>Return to passage</button>{trail.length>1 && <button className="btn" onClick={()=>setTrail(trail.slice(0,-1))}>Previous concept</button>}</nav><h2>{entry.title}</h2>{key && places.data?.[key] && graphHref && <a onClick={()=>ref.current?.close()} href={graphHref(places.data[key].nodeId)}>Locate in graph →</a>}{entry.paragraphs.map(p=><p key={p}><ReadingTerms text={p} matcher={matcher} exclude={key} onTerm={id=>{setTrail([...trail,id]);ref.current?.scrollTo(0,0)}}/></p>)}
    {entry.figures?.map(f=><figure className="reader-figure" key={f.src}><a href={f.src} target="_blank" rel="noreferrer" aria-label={"Open full-size image: "+f.alt}><img src={f.src} alt={f.alt}/></a><figcaption>{f.caption} <a href={f.url}>{f.credit}</a>{f.license && <> · <a href={f.license}>License</a></>}</figcaption></figure>)}<a href={entry.source} target="_blank" rel="noreferrer">{entry.label} ↗</a>{entry.next.length>0 && <h3>Follow the idea</h3>}{entry.next.map(k=><button key={k} className="btn" onClick={()=>{setTrail([...trail,k]);ref.current?.scrollTo(0,0)}}>{entries[k].title} →</button>)}</>}
  </dialog>};
}
