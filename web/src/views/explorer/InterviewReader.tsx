import {ReadingTerms,useTermReader} from "./ReadingTerms";
import "./topic-reading.css";
import { useState } from "react";
import { href } from "../../lib/router";
import { titled, useTitle } from "../../lib/title";
import { ExBar, Failure, pkStyle, useLoad } from "./common";

type Cue = {start:number; end:number; text:string};
type Video = {id:string; order:number; title:string; transcript:string; channel:string; method:string; url:string; duration:number; chapters?:{title:string; start:number}[]};
type Concept = {id:string; title:string; moments:{videoId:string}[]};
const route = {view:"explore", slug:"jack-kruse"} as const;
const pageSize = 40;
const clock = (s:number) => {
  const seconds = Math.floor(s);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .slice(seconds >= 3600 ? 0 : 1).map((n,i) => i ? String(n).padStart(2,"0") : n).join(":");
};
async function get<T>(file:string):Promise<T> {
  const res=await fetch("/data/interviews/kruse/"+file);
  if(!res.ok) throw Error("HTTP "+res.status);
  return res.json();
}

export default function InterviewReader({videoId,start}:{videoId:string;start?:string}) {
  const index=useLoad("kruse-reader-index",()=>get<{videos:Video[];concepts:Concept[]}>("index.json"));
  const video=index.data?.videos.find(v=>v.id===videoId || String(v.order)===videoId);
  const track=useLoad(video?.transcript??null,()=>get<Cue[]>(video!.transcript));
  useTitle(video ? titled(video.title,"Transcript") : null);
  if(index.error || track.error) return <div className="page ex"><Failure what="the recording" error={index.error || track.error}/></div>;
  if(index.data && !video) return <div className="page ex"><p>Recording unavailable.</p><a href={href(route)}>Interview graph</a></div>;
  if(!video || !track.data || !index.data) return <div className="page ex" role="status">Loading transcript…</div>;
  return <Reading key={video.id+"|"+start} video={video} cues={track.data} concepts={index.data.concepts} locus={start}/>;
}

function Reading({video,cues,concepts,locus}:{video:Video;cues:Cue[];concepts:Concept[];locus?:string}) {
  const terms=useTermReader("interviews/kruse/reading-terms.json",sel=>href({view:"explore",slug:"jack-kruse",sel}));
  const [query,setQuery]=useState("");
  const [offset,setOffset]=useState<number>();
  const prefix=locus?.startsWith("yt:"+video.id+".") ? "yt:"+video.id+"." : "yt:"+video.order+".";
  const isCue=locus?.startsWith(prefix);
  const second=locus && !isCue ? Number(locus) : NaN;
  const selected=isCue ? cues[Number(locus!.slice(prefix.length))-1]
    : cues.find(c=>c.start===second) ?? cues.find(c=>c.start<=second && c.end>second) ?? cues.find(c=>c.start>second);
  const term=query.trim().toLowerCase();
  const matches=term ? cues.filter(c=>c.text.toLowerCase().includes(term)) : cues;
  const from=offset ?? Math.max(0, matches.indexOf(selected!)-2);
  const graph={...route,sel:"kruse:recording/"+video.order};
  const jump=(start:number) => {
    const i=cues.findIndex(cue=>cue.end>start);
    return href({...route,read:String(video.order),locus:"yt:"+video.order+"."+((i<0?cues.length-1:i)+1)});
  };
  const playback=(s:number)=>video.url+"&t="+Math.floor(s)+"s";
  const related=concepts.filter(c=>c.moments.some(m=>m.videoId===video.id));
  return <div className="page ex" style={pkStyle(route.slug)}>
    {terms.dialog}
    <ExBar crumbs={[{label:"Recordings",to:{...route,tab:"shelf"}},{label:"Transcript"}]}/>
    <header className="ex-readhead"><div className="stack"><div className="eyebrow">{video.channel} · Recording</div>
      <h1 className="display-1">{video.title}</h1><div className="row"><span className="ex-stat">{clock(video.duration)}</span>
      <a className="btn" href={href(graph)}>Recording in graph</a><a className="btn" href={playback(selected?.start??0)}>Watch on YouTube ↗</a></div></div></header>
    <div className="ex-reader has-lane">
      <nav className="ex-reader-jumps" aria-label="Recording companions"><a href="#ex-lane">Chapters ↓</a><a href="#ex-canon">In the graph ↓</a></nav>
      <aside id="ex-lane" className="ex-lane" aria-label="Recording chapters"><div className="eyebrow ex-lane-hd">Recording chapters</div>
        {video.chapters?.length ? <ol>{video.chapters.map(ch=><li className="ex-seg" key={ch.start}><a href={jump(ch.start)}><span className="mono ex-seg-range">{clock(ch.start)}</span> {ch.title}</a></li>)}</ol> : <p className="small muted">Single recording</p>}
      </aside>
      <div className="ex-text"><label className="stack"><span className="eyebrow">Search transcript</span>
        <input type="search" value={query} onChange={e=>{setQuery(e.target.value);setOffset(0)}}/></label>
        <p className="small muted" aria-live="polite">{matches.length ? (from+1)+"–"+Math.min(from+pageSize,matches.length)+" of "+matches.length+" cues" : "No matching cues"}</p>
        <div className="ex-verses">{matches.slice(from,from+pageSize).map(c=><article className={"ex-verse"+(c===selected?" on":"")} key={c.start} aria-current={c===selected?"location":undefined}>
          <div className="ex-verse-addr"><a className="mono ex-addr" href={playback(c.start)} aria-label={"Watch at "+clock(c.start)}>{clock(c.start)} ↗</a></div>
          <div className="ex-verse-body"><p className="ex-en"><ReadingTerms text={c.text} onTerm={terms.open} matcher={terms.matcher}/></p></div></article>)}</div>
        <div className="row"><button className="btn" disabled={!from} onClick={()=>setOffset(Math.max(0,from-pageSize))}>Previous cues</button>
          <button className="btn" disabled={from+pageSize>=matches.length} onClick={()=>setOffset(from+pageSize)}>Next cues</button></div>
        <p className="ex-licence ex-licence-after">{video.method}</p>
      </div>
      <aside id="ex-canon" className="ex-canon" aria-label="Concepts in this recording"><section className="ex-canon-sec"><div className="eyebrow ex-canon-hd">In the graph</div>
        <ul className="ex-canon-top">{related.map(c=><li key={c.id}><a className="chip" href={href({...route,sel:"kruse:concept/"+c.id})}>{c.title}</a></li>)}</ul></section></aside>
    </div></div>;
}
