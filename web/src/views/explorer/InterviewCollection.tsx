import { useState } from "react";
import { href, navigate } from "../../lib/router";
import { useLoad } from "./common";
import "./interviews.css";

type Cue = { start: number; end: number; text: string };
type Video = { id: string; title: string; channel: string; transcript: string; method: string; duration: number };
type Concept = { id: string; title: string; definition: string; group: string; moments: {videoId:string; start:number; note:string; id:string}[]; resources: {title:string; url:string}[] };
type Guide = {conceptId:string; videoId:string; start:number; note:string; adequacy?:number; adequateAsFullExplanation?:boolean};
type Index = { passageTerms?:Record<string,{title:string;anchor:string}[]>; concepts: Concept[]; videos: Video[]; edges: {source:string; target:string; reason:string}[]; fanGuide?: Guide; fanGuides?: Guide[] };
const route = { view:"explore", slug:"jack-kruse" } as const;
const base = "/data/interviews/kruse/";
async function load<T>(file:string):Promise<T> {
  const response = await fetch(base + file);
  if (!response.ok) throw Error("Could not load collection");
  return response.json();
}
function stamp(time:number) {
  const n = Math.floor(time);
  return n >= 3600 ? new Date(n * 1000).toISOString().slice(11,19) : Math.floor(n/60) + ":" + String(n%60).padStart(2,"0");
}
const watch = (id:string, start:number) => "https://www.youtube.com/watch?v=" + encodeURIComponent(id) + "&t=" + Math.floor(start) + "s";
const transcript = (id:string, start?:number) => href({...route,read:id,locus:start?.toString()});
export default function InterviewCollection({conceptId, videoId, start}:{conceptId?:string; videoId?:string; start?:string}) {
  const {data,error} = useLoad("kruse-index", () => load<Index>("index.json"));
  const video = data?.videos.find(v=>v.id===videoId);
  const concept = data?.concepts.find(c=>c.id===(conceptId || data.fanGuide?.conceptId || "leptin"));
  const guide = data?.fanGuides?.find(g=>g.conceptId===concept?.id) ?? data?.fanGuide;
  return <main className="page ex interview-collection">
    <nav aria-label="Breadcrumb"><a href="/explore">Library</a> / <a href={href(route)}>Interview collection</a></nav>
    <header><div className="eyebrow">Interview collection</div><h1 className="display-1">Dr. Jack Kruse</h1></header>
    {!data ? <p role="status">{error ? "The interview index could not be loaded." : "Loading collection…"}</p> :
    <><div className="interview-controls">
      <label>Concept<select value={videoId ? "" : concept?.id || ""} onChange={e=>navigate({...route,focus:e.target.value})}><option value="" disabled>Select concept</option>{data.concepts.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
      <label>Recording<select value={videoId || ""} onChange={e=>navigate({...route,read:e.target.value})}><option value="" disabled>Select recording</option>{data.videos.map(v=><option key={v.id} value={v.id}>{v.title}</option>)}</select></label>
    </div>
    {videoId ? video ? <Transcript key={video.id+"|"+start} video={video} start={Number(start || 0)} concepts={data.concepts}/> : <p>Recording unavailable.</p> :
    concept ? <div className="interview-grid"><article><div className="eyebrow">{concept.group}</div><h2>{concept.title}</h2><p>{concept.definition}</p>
      {guide?.conceptId===concept.id && <section className="interview-guide"><h3>{guide.adequateAsFullExplanation===false || (guide.adequacy != null && guide.adequacy < 0.75) ? "Hear it in context" : "Where to start"}</h3><p>{guide.note}</p><a href={transcript(guide.videoId,guide.start)}>Read at {stamp(guide.start)}</a> · <a href={watch(guide.videoId,guide.start)}>Watch on YouTube ↗</a></section>}
      <h3>Source passages</h3>{concept.moments.map(m=><section className="interview-row" key={m.id}><a href={transcript(m.videoId,m.start)}>{data.videos.find(v=>v.id===m.videoId)?.title} · {stamp(m.start)}</a><p>{m.note}</p>{!!data.passageTerms?.[m.id]?.length && <small>Terms in this passage · {data.passageTerms[m.id].map(term=>term.title).join(", ")}</small>}</section>)}
    </article><aside><Neighborhood concept={concept} index={data}/><h3>Connected ideas</h3>{data.edges.filter(e=>e.source===concept.id || e.target===concept.id).map(e=>{
      const id=e.source===concept.id ? e.target : e.source;
      return <section className="interview-row" key={id}><a href={href({...route,focus:id})}>{data.concepts.find(c=>c.id===id)?.title}</a><p>{e.reason}</p></section>;
    })}<h3>Further reading</h3>{concept.resources.map(r=><p key={r.url}><a href={r.url}>{r.title} ↗</a></p>)}</aside></div> : <p>Concept unavailable.</p>}</>}
  </main>;
}

function Transcript({video,start,concepts}:{video:Video; start:number; concepts:Concept[]}) {
  const {data,error}=useLoad(video.id,()=>load<Cue[]>(video.transcript));
  const [query,setQuery]=useState("");
  const [page,setPage]=useState<number>();
  const list=data?.filter(c=>c.text.toLowerCase().includes(query.trim().toLowerCase())) || [];
  const count=40;
  const target=list.findIndex(c=>c.start===start || (c.start<=start && c.end>start));
  const offset=page??(query ? 0 : Math.max(0, target-2));
  return <article><div className="eyebrow">{video.channel} · {stamp(video.duration)}</div><h2>{video.title}</h2>
    <p>{video.method}</p><div className="interview-tags">{concepts.filter(c=>c.moments.some(m=>m.videoId===video.id)).map(c=><a className="btn" key={c.id} href={href({...route,focus:c.id})}>{c.title}</a>)}</div>
    <label className="interview-search">Search transcript<input type="search" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></label>
    {!data ? <p>{error ? "Transcript unavailable." : "Loading transcript…"}</p> : <><p aria-live="polite">{list.length ? (offset+1)+"–"+Math.min(offset+count,list.length)+" of "+list.length+" cues" : "No matching cues"}</p>
    {list.slice(offset,offset+count).map(c=><div className={'interview-cue'+(c===list[target]?' current':'')} key={c.start}><a href={watch(video.id,c.start)} aria-label={'Watch at '+stamp(c.start)}>{stamp(c.start)} ↗</a><span>{c.text}</span></div>)}
    <div className="interview-tags"><button className="btn" disabled={!offset} onClick={()=>setPage(Math.max(0,offset-count))}>Previous cues</button><button className="btn" disabled={offset+count>=list.length} onClick={()=>setPage(offset+count)}>Next cues</button></div></>}
  </article>;
}

function Neighborhood({concept,index}:{concept:Concept;index:Index}) {
  const neighbors = index.edges.filter(e=>e.source===concept.id || e.target===concept.id).slice(0,3).map(e=>{
    const id=e.source===concept.id ? e.target:e.source;
    return {label:index.concepts.find(c=>c.id===id)?.title || id, url:href({...route,focus:id}),kind:"Concept"};
  });
  const moment=concept.moments[0];
  if (moment) neighbors.push({label:index.videos.find(v=>v.id===moment.videoId)?.channel || "Recording",url:transcript(moment.videoId,moment.start),kind:"Recording"});
  const height=Math.max(90,neighbors.length*52);
  const cy=height/2;
  return <section className="interview-network"><h3>Concept map</h3><svg role="group" aria-label={'Connections for '+concept.title} viewBox={'0 0 340 '+height}>
    {neighbors.map((n,i)=><path key={n.url} d={'M 110 '+cy+' Q 135 '+cy+' 152 '+(i*52+25)} fill="none" stroke="var(--gilt-line)" strokeWidth="2"/>)}
    <circle cx="110" cy={cy} r="6" fill="var(--gilt)"/><text x="98" y={cy+4} textAnchor="end"><title>{concept.title}</title>{concept.title.length>15?concept.title.slice(0,13)+'…':concept.title}</text>
    {neighbors.map((n,i)=><a key={n.url} href={n.url} aria-label={n.kind+', '+n.label}><title>{n.label}</title><rect x="146" y={i*52+2} width="192" height="47" rx="4" fill="var(--surface-2)"/><circle cx="153" cy={i*52+25} r="4" fill={n.kind==="Concept"?"var(--gilt)":"var(--structural)"}/><text x="164" y={i*52+21}>{n.label.length>22?n.label.slice(0,20)+'…':n.label}</text><text className="kind" x="164" y={i*52+36}>{n.kind}</text></a>)}
  </svg></section>;
}
