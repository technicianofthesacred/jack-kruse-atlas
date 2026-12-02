import {ReadingTerms,useTermReader} from "./ReadingTerms";
import {useState} from "react";
import {getJSON} from "../../lib/data";
import {href} from "../../lib/router";
import {useLoad} from "./common";
import "./topic-reading.css";

type Passage = {id:string;videoTitle:string;videoId:string;start:number;end:number;text:string;segments:{start:number;text:string}[];duplicateOf?:string};
type Topic = {coverage:{videosScanned:number};passages:Passage[]};
type Chapter = {title:string;text:string;videoId:string;start:number;relatedConceptIds:string[]};
type Essay = {title:string;url:string;sections:{title:string;text:string}[];terms:{title:string;text:string;url?:string}[]};
type Tab = "Recordings"|"Essay"|"Terms";
const pack={view:"explore",slug:"jack-kruse"} as const;
const clock=(seconds:number)=>new Date(Math.floor(seconds)*1000).toISOString().slice(seconds>=3600?11:14,19);
const watch=(id:string,start:number)=>"https://www.youtube.com/watch?v="+id+"&t="+Math.floor(start)+"s";

export default function TopicReading({id}:{id:string}) {
  const terms=useTermReader("interviews/kruse/reading-terms.json",sel=>href({view:"explore",slug:"jack-kruse",sel}));
  const explain=(text:string)=><ReadingTerms text={text} onTerm={terms.open} matcher={terms.matcher}/>;
  const [tab,setTab]=useState<Tab>("Recordings");
  const [video,setVideo]=useState("");
  const topic=useLoad(id,()=>getJSON<Topic>("interviews/kruse/topics/"+id+".json"));
  const ct=id==="thermogenesis";
  const notes=useLoad(ct?"ct7-notes":null,()=>getJSON<Chapter[]>("interviews/kruse/thermogenesis-account.json"));
  const essay=useLoad(ct?"ct7-essay":null,()=>getJSON<Essay>("interviews/kruse/ct7-essay.json"));
  if(!topic.data) return <p role="status">{topic.error?"Topic passages unavailable.":"Loading passages…"}</p>;
  const {passages,coverage}=topic.data;
  const videos=new Map(passages.map(p=>[p.videoId,p.videoTitle]));
  return <section className="topic-reading" aria-label="Topic reader">
    {terms.dialog}
    {(ct || id==="hall-effect") && <p>{explain(ct?"CT7 is Jack Kruse’s seventh Cold Thermogenesis essay. The Hall effect is the physics idea he invokes when discussing cold exposure.":"The Hall effect is a measurable sideways voltage. Explore what produces it and how Kruse uses the term.")}</p>}
    {ct && <nav aria-label="Read about thermogenesis">{(["Recordings","Essay","Terms"] as const).map(t=><button key={t} className="btn" aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</nav>}
    {tab==="Recordings" && <>
      {notes.data?.map(ch=><section key={ch.title}><h4>{explain(ch.title)}</h4><p>{explain(ch.text)}</p><a href={watch(ch.videoId,ch.start)}>Listen at {clock(ch.start)} ↗</a>
        {ch.relatedConceptIds.map(key=><a className="topic-related" key={key} href={href({...pack,focus:"kruse:concept/"+key.replace(/^kruse:concept\//,"")})}>{key.replace(/^kruse:concept\//,"").replaceAll("-"," ")} →</a>)}</section>)}
      {notes.error && <p role="alert">The written account could not be loaded.</p>}
      <h4>In the recordings</h4>
      <p>{passages.length} matched passages across {videos.size} recordings from the {coverage.videosScanned} searched. Captions include interviewers and guests and may contain transcription errors.</p>
      {videos.size>1 && <label>Recording <select value={video} onChange={e=>setVideo(e.target.value)}><option value="">All recordings</option>{Array.from(videos,([key,title])=><option key={key} value={key}>{title}</option>)}</select></label>}
      {passages.filter(p=>!video || p.videoId===video).map(p=><article key={p.id}>
        <h5>{p.videoTitle}</h5>
        <a href={watch(p.videoId,p.start)}>{clock(p.start)}–{clock(p.end)} ↗</a>
        <a className="topic-related" href={href({...pack,read:p.videoId,locus:String(p.start)})}>Surrounding transcript →</a>
        {p.duplicateOf && <small>Overlapping material from another upload</small>}
        <blockquote>{p.segments.map(segment=><p key={segment.start}><a aria-label={"Listen at "+clock(segment.start)} href={watch(p.videoId,segment.start)}>{clock(segment.start)}</a>{" "}{explain(segment.text)}</p>)}</blockquote>
      </article>)}
    </>}
    {tab!=="Recordings" && (!essay.data?<p role="status">{essay.error?"Essay notes unavailable.":"Loading essay notes…"}</p>:<>
      <h4>{tab==="Essay"?essay.data.title:"Terms used in the essay"}</h4>
      {(tab==="Essay"?essay.data.sections:essay.data.terms).map(s=><section key={s.title}><h5>{s.title}</h5><p>{explain(s.text)}</p>{"url" in s && typeof s.url==="string" && <a href={s.url}>Source ↗</a>}</section>)}
      <a href={essay.data.url}>Read Kruse’s original essay ↗</a></>)}
  </section>
}
