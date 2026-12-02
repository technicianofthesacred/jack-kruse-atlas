import ReviewedBatch from "./ReviewedBatch";
import {GlossaryScope,GlossaryText} from "./TermLocation";
import { useMemo, useState } from "react";
import { getJSON } from "../../lib/data";
import { href } from "../../lib/router";
import { Failure, useLoad } from "./common";
import "./research.css";
import TermCandidates from "./TermCandidates";

interface Mention {videoId: string; start: number; end: number; excerpt: string}
interface Candidate {id: string; title: string; kind: string; status: string; mentionCount: number; mentions: Mention[]; dossierIds?:string[]}
interface Paper {
  sourceTitle:string; url:string; year:string | number; question:string; method:string; result:string; scope:string
}
interface Research {
  id:string; researcher?:string; term?:string; plainLanguage?:string; evidence?:Paper[]; reasoning?:string | string[];
  openQuestions?:string[]; relatedConceptIds?:string[]; relatedDossierIds?:string[]; title: string; videoId: string; start: number; claim: string; assessment: string; explanation: string; sources: {title: string; url: string}[]; nextQuestion: string}
interface Video {id: string; order: number; title: string}
interface Discovery {coverage: {videos: number; cues: number}; candidates: Candidate[]}
const base = "interviews/kruse/";
const pack = {view:"explore", slug:"jack-kruse"} as const;
const perPage = 8;
const time = (seconds: number) => {
  const s = Math.floor(seconds);
  return s >= 3600 ? [Math.floor(s/3600), Math.floor(s/60)%60, s%60].map((v,i)=>i ? String(v).padStart(2,"0") : v).join(":") : Math.floor(s/60)+":"+String(s%60).padStart(2,"0");
};

function SourceCue({video, start}:{video: Video; start: number}) {
  return <p className="research-source"><a href={href({...pack, read:String(video.order), locus:String(start)})}>{video.title} · {time(start)}</a>
    <a href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}&t=${Math.floor(start)}s`}>Watch ↗</a></p>;
}

function Pager({page, total, change, label}:{page:number; total:number; change:(p:number)=>void; label:string}) {
  const pages=Math.ceil(total/perPage);
  if(pages <= 1) return null;
  return <nav className="research-pages" aria-label={label}><button className="btn" disabled={page===0} onClick={()=>change(page-1)}>Previous</button>
    <span>{page+1} / {pages}</span><button className="btn" disabled={page+1>=pages} onClick={()=>change(page+1)}>Next</button></nav>;
}

function dossierLink(id:string) {
  return href({...pack,tab:"research",sel:"research:"+id});
}
function DossierLinks({ids,checks}:{ids?:string[];checks:Research[]}) {
  const linked=checks.filter(record=>ids?.includes(record.id));
  return linked.length ? <section><h4>Related research dossiers</h4><ul>{linked.map(record=>
    <li key={record.id}><a href={dossierLink(record.id)}>{record.title} →</a></li>)}</ul></section> : null;
}
function Dossier({record,video,checks}:{record:Research;video?:Video;checks:Research[]}) {
  return <GlossaryScope><article className="research-dossier">
    <nav className="research-modes" aria-label="Dossier navigation">
      <a className="research-back" href={href({...pack,tab:"research"})}>← All research</a>
      <a className="research-back" href={href({...pack,sel:"kruse:research/"+record.id})}>View dossier in graph →</a>
    </nav>
    <h2>{record.title}</h2>
    {(record.researcher || record.term) && <p className="eyebrow">{[record.researcher,record.term].filter(Boolean).join(" · ")}</p>}
    {record.plainLanguage && <p className="research-summary"><GlossaryText text={record.plainLanguage}/></p>}
    <h3>What was said</h3><p><GlossaryText text={record.claim}/></p>{video && <SourceCue video={video} start={record.start}/>}
    <h3>{record.assessment}</h3><p><GlossaryText text={record.explanation}/></p>
    {record.evidence?.map(paper=><section key={paper.url} className="research-paper">
      <h3><a href={paper.url}>{paper.sourceTitle} ↗</a></h3><span className="eyebrow">{paper.year}</span>
      <dl>{[["Research question",paper.question],["Method",paper.method],["Finding",paper.result],["Scope",paper.scope]].map(([label,text])=>
        <div key={label}><dt>{label}</dt><dd><GlossaryText text={text}/></dd></div>)}</dl>
    </section>)}
    {!!record.reasoning?.length && <section><h3>How the evidence fits</h3>{typeof record.reasoning === "string" ? <p><GlossaryText text={record.reasoning}/></p> : <ol>{record.reasoning.map(s=><li key={s}><GlossaryText text={s}/></li>)}</ol>}</section>}
    <h3>Original sources</h3><ul>{record.sources.map(s=><li key={s.url}><a href={s.url}>{s.title} ↗</a></li>)}</ul>
    <h3>Questions to follow</h3><ul>{Array.from(new Set([record.nextQuestion,...record.openQuestions??[]].filter(Boolean))).map(s=><li key={s}><GlossaryText text={s}/></li>)}</ul>
    <DossierLinks ids={record.relatedDossierIds} checks={checks}/>
    {!!record.relatedConceptIds?.length && <nav aria-label="Related graph concepts" className="research-modes">{record.relatedConceptIds.map(id=>{
      const key=id.replace(/^kruse:concept\//,"");
      return <a className="btn" key={id} href={href({...pack,sel:"kruse:concept/"+key})}>{key.replaceAll("-"," ")} in the graph →</a>;
    })}</nav>}
  </article></GlossaryScope>;
}

export default function InterviewResearch({dossierId}:{dossierId?:string}) {
  const data=useLoad("kruse-research",()=>Promise.all([
    getJSON<Research[]>(base+"research.json"), getJSON<Discovery>(base+"discovery.json"), getJSON<{videos: Video[]}>(base+"index.json")
  ]));
  const [mode,setMode]=useState<"checks"|"leads"|"terms"|"batch">(() => new URLSearchParams(location.search).get("sel")==="top50"?"batch":["terms","jev"].includes(new URLSearchParams(location.search).get("sel")??"") ? "terms" : "checks");
  const [query,setQuery]=useState("");
  const [page,setPage]=useState(0);
  const [selected,setSelected]=useState("");
  const [mentionPage,setMentionPage]=useState(0);
  const [checks,discovery,index] = data.data ?? [];
  const videos=useMemo(()=>new Map(index?.videos.map(v=>[v.id,v])),[index]);
  const term=query.trim().toLowerCase();
  const leads=useMemo(()=>discovery?.candidates.filter(c=>!term || [c.title,c.kind,...c.mentions.map(m=>m.excerpt)].join(" ").toLowerCase().includes(term)) ?? [],[discovery,term]);
  const records=useMemo(()=>checks?.filter(r=>!term || [r.title,r.term,r.researcher,r.claim,r.explanation,...r.sources.map(s=>s.title),...(r.evidence ?? []).flatMap(s=>[s.sourceTitle,s.question,s.method,s.result,s.scope]),...(r.openQuestions ?? [])].join(" ").toLowerCase().includes(term)) ?? [],[checks,term]);
  if(data.error) return <Failure what="the interview research index" error={data.error}/>;
  if(!checks || !discovery) return <div className="page" role="status">Loading research…</div>;
  if(dossierId) {
    const entry=checks.find(r=>r.id===dossierId);
    return <div className="interview-research page">{entry ? <Dossier record={entry} video={videos.get(entry.videoId)} checks={checks}/> : <p>Research entry unavailable. <a href={href({...pack,tab:"research"})}>Browse research</a></p>}</div>;
  }
  const inChecks=mode==="checks";
  const items=inChecks ? records.map(r=>({id:r.title,title:r.title,meta:r.assessment})) : leads.map(c=>({id:c.id,title:c.title,meta:c.kind.replaceAll("-"," ")}));
  const slice=items.slice(page*perPage,(page+1)*perPage);
  const id=slice.some(item=>item.id===selected) ? selected : slice[0]?.id;
  const record=inChecks ? records.find(r=>r.title===id) : undefined;
  const candidate=inChecks ? undefined : leads.find(c=>c.id===id);
  const reset=()=>{setPage(0);setSelected("");setMentionPage(0);};
  return <section className="interview-research page" aria-label="Interview research">
    <header><h2>Research the interviews</h2>
      <p>Follow a claim to its original source, or investigate a reference from the transcript.</p></header>
    <div className="research-tools"><div role="group" aria-label="Research material" className="research-modes">
      <button className="btn" aria-pressed={inChecks} onClick={()=>{setMode("checks");reset();setQuery("");}}>Source checks ({checks.length})</button>
      <button className="btn" aria-pressed={mode==="leads"} onClick={()=>{setMode("leads");reset();setQuery("");}}>Research leads ({discovery.candidates.length})</button>
      <button className="btn" aria-pressed={mode==="terms"} onClick={()=>setMode("terms")}>Unfamiliar terms</button>
      <button className="btn" aria-pressed={mode==="batch"} onClick={()=>setMode("batch")}>Reviewed top 50</button></div>
      {mode!=="terms" && mode!=="batch" && <input aria-label={inChecks?"Search source checks":"Search research leads"} type="search" placeholder={inChecks?"Search claims and sources":"Search terms and references"} value={query} onChange={e=>{setQuery(e.target.value);reset();}}/>}</div>
    {mode==="batch" ? <ReviewedBatch/> : mode==="terms" ? <TermCandidates file={base+"term-candidates.json"} ontologyFile={base+"term-ontology.json"} graphHref={sel=>href({...pack,sel})} videoTitle={id=>videos.get(id)?.title ?? id} transcriptHref={(videoId,start)=>href({...pack,read:videoId,locus:String(start)})}/> : <>
    {!inChecks && <p className="small muted">Automatically identified across {discovery.coverage.videos} recordings. Use the surrounding speech to verify names and meanings.</p>}
    {slice.length===0 ? <p role="status">No matching entries.</p> : <div className="research-grid">
      <nav className="research-list" aria-label={inChecks?"Source checks":"Research leads"}>{slice.map(item=><button key={item.id} aria-current={item.id===id?"true":undefined} onClick={()=>{setSelected(item.id);setMentionPage(0);}}><strong>{item.title}</strong><small>{item.meta}</small></button>)}
        <Pager page={page} total={items.length} label="Entry pages" change={n=>{setPage(n);setSelected("");setMentionPage(0);}}/></nav>
      <article className="research-detail">{record && <><h3><a href={dossierLink(record.id)}>{record.title}</a></h3><p><a href={dossierLink(record.id)}>Open research dossier →</a></p><h4>What was said</h4><p>{record.claim}</p>
        {videos.has(record.videoId) && <SourceCue video={videos.get(record.videoId)!} start={record.start}/>}
        <h4>{record.assessment}</h4><p>{record.explanation}</p><h4>Original sources</h4>
        <ul>{record.sources.map(s=><li key={s.url}><a href={s.url}>{s.title} ↗</a></li>)}</ul><h4>Question to follow</h4><p>{record.nextQuestion}</p></>}
      {candidate && <><h3>{candidate.title}</h3><p className="small muted">{candidate.mentionCount} {candidate.mentionCount===1?"mention":"mentions"} · {candidate.kind.replaceAll("-"," ")}</p>
        <DossierLinks ids={candidate.dossierIds} checks={checks}/>
        {candidate.mentions.slice(mentionPage*perPage,(mentionPage+1)*perPage).map(m=><section className="research-mention" key={m.videoId+"-"+m.start}><p>{m.excerpt}</p>{videos.has(m.videoId) && <SourceCue video={videos.get(m.videoId)!} start={m.start}/>}</section>)}
        <Pager page={mentionPage} total={candidate.mentions.length} label="Mention pages" change={setMentionPage}/></>}</article>
    </div>}</>}
  </section>;
}
