import { useMemo, useState } from "react";
import { getJSON } from "../../lib/data";
import { Failure, useLoad } from "./common";

interface Candidate {
  term: string;
  reviewedId?: string;
  reasons: string[];
  inExplanations?: {termId: string; paragraph: number; text: string}[];
  mentions: {videoId: string; start: number; text: string}[];
}
interface JevResult {
  summary:{total:number;completed:number;elapsedSeconds:number;inputTokens:number;usageCostUsd:number}|null;
  results:{term:string;decision:"explain"|"verify"|"skip";confidence:number;score:number}[];
}
interface Props {
  file: string;
  ontologyFile: string;
  graphHref: (id:string) => string;
  videoTitle: (id:string) => string;
  transcriptHref: (videoId: string, start: number) => string;
}

interface AtlasTerm {
  title:string;
  nodeId:string;
  neighbors:{nodeId:string; title:string; relation:string}[];
}

function timestamp(start: number) {
  const seconds = Math.floor(start);
  const minutes = Math.floor(seconds / 60);
  return (minutes >= 60 ? Math.floor(minutes/60)+":"+String(minutes%60).padStart(2,"0") : minutes)+":"+String(seconds%60).padStart(2,"0");
}

export default function TermCandidates({ file, ontologyFile, graphHref, videoTitle, transcriptHref }: Props) {
  const data = useLoad(file, () => getJSON<{candidates: Candidate[]}>(file));
  const coverageFile=file.replace(/[^/]+$/,"reader-coverage.json");
  const coverage=useLoad(coverageFile,()=>getJSON<{concepts:number;coveredConcepts:number;illustratedTerms:number;unreviewedCandidates:number}>(coverageFile));
  const ontology = useLoad(ontologyFile, () => getJSON<Record<string, AtlasTerm>>(ontologyFile));
  const jevFile=file.replace(/[^/]+$/,"jev-results.json");
  const jev=useLoad(jevFile,()=>getJSON<JevResult>(jevFile));
  const publishedFile=file.replace(/[^/]+$/,"jev-top50.json");
  const published=useLoad(publishedFile,()=>getJSON<{term:string}[]>(publishedFile));
  const publishedTerms=useMemo(()=>new Set(published.data?.map(p=>p.term)),[published.data]);
  const scores=useMemo(()=>new Map(jev.data?.results.map(r=>[r.term,r])),[jev.data]);
  const [scope,setScope] = useState<"atlas"|"all"|"jev">(()=>new URLSearchParams(location.search).get("sel")==="jev"?"jev":"atlas");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState("");
  const [mentionPage, setMentionPage] = useState(0);
  const results = useMemo(() => {
    const term = query.trim().toLowerCase();
    const candidates = data.data?.candidates ?? [];
    const detected = new Set(candidates.map(c=>c.reviewedId));
    const curated:Candidate[] = Object.entries(ontology.data ?? {}).filter(([id])=>!detected.has(id)).map(([id,node])=>({
      reviewedId:id, term:node.title, reasons:["Introduced as a follow-up in a reviewed explanation."], mentions:[]
    }));
    if(scope==="jev")return candidates.filter(c=>!c.reviewedId && !publishedTerms.has(c.term) && scores.get(c.term)?.decision==="explain" && c.term.toLowerCase().includes(term)).sort((a,b)=>scores.get(b.term)!.score-scores.get(a.term)!.score);
    return [...candidates,...curated].filter(c => (scope==="all" || c.reviewedId) && c.term.toLowerCase().includes(term));
  }, [data.data, ontology.data, query, scope,scores,publishedTerms]);
  if (data.error) return <Failure what="the unfamiliar-term index" error={data.error}/>;
  if (!data.data) return <p role="status">Finding unfamiliar terms…</p>;
  const chunk = results.slice(page * 8, (page + 1) * 8);
  const candidate = chunk.find(c => c.term === selected) ?? chunk[0];
  const entry = candidate?.reviewedId ? ontology.data?.[candidate.reviewedId] : undefined;
  const pages = Math.ceil(results.length / 8);
  const changePage = (p:number) => {setPage(p); setSelected(""); setMentionPage(0);};
  return <section aria-label="Unfamiliar terms">
    {coverage.data && <p>{coverage.data.coveredConcepts} of {coverage.data.concepts} topic concepts have reader explanations. {coverage.data.illustratedTerms} glossary entries include illustrations. {coverage.data.unreviewedCandidates} discoveries await review.</p>}
    <div className="research-tools"><label>Find a term <input type="search" value={query} onChange={e=>{setQuery(e.target.value);changePage(0);}}/></label>
      <div className="research-modes" role="group" aria-label="Term scope">{(["atlas","all","jev"] as const).filter(value=>value!=="jev" || jev.data?.summary).map(value=><button className="btn" key={value} aria-pressed={scope===value} onClick={()=>{setScope(value);changePage(0);}}>{value==="atlas"?"In the graph":value==="jev"?"Jev picks":"All discoveries"}</button>)}</div>
      <span role="status">{results.length} {results.length === 1 ? "term" : "terms"}</span></div>
    {scope==="jev" && jev.data?.summary && <p>{jev.data.summary.completed} decisions · {jev.data.summary.elapsedSeconds.toFixed(1)} s · {jev.data.summary.inputTokens.toLocaleString()} metered input tokens · ${jev.data.summary.usageCostUsd.toFixed(5)} usage cost</p>}
    {candidate && <div className="research-grid">
      <nav className="research-list" aria-label="Term candidates">
        {chunk.map(c => <button key={c.term} aria-current={candidate===c?"true":undefined} onClick={()=>{setSelected(c.term);setMentionPage(0);}}>{c.term}</button>)}
        {pages > 1 && <div className="research-pages"><button className="btn" disabled={page===0} onClick={()=>changePage(page-1)}>Previous</button>
          <span>{page+1} / {pages}</span><button className="btn" disabled={page+1>=pages} onClick={()=>changePage(page+1)}>Next</button></div>}
      </nav>
      <article className="research-detail">
        <h3>{candidate.term}</h3>
        {entry ? <section aria-label="Where in the atlas">
          <a className="btn" href={graphHref(entry.nodeId)}>Locate {candidate.term} in the graph →</a>
          {entry.neighbors.length>0 && <><h4>Connected in the atlas</h4><ul>{entry.neighbors.map(n=><li key={n.relation+n.nodeId}>{n.relation.replaceAll("_"," ").toLowerCase()} · <a href={graphHref(n.nodeId)}>{n.title}</a></li>)}</ul></>}
        </section> : <p>{candidate.reviewedId ? ontology.error ? "Graph location unavailable." : "Loading graph location…" : "Awaiting review for inclusion in the graph."}</p>}
        {scores.has(candidate.term) && <p>Jev decision · {scores.get(candidate.term)!.decision}</p>}
        <h4>Why this term surfaced</h4>
        <ul>{candidate.reasons.map(reason=><li key={reason}>{reason}</li>)}</ul>
        {candidate.inExplanations?.map(origin=><section className="research-mention" key={origin.termId+"-"+origin.paragraph}>
          <h4>From the explanation of {ontology.data?.[origin.termId] ? <a href={graphHref(ontology.data[origin.termId].nodeId)}>{ontology.data[origin.termId].title}</a> : origin.termId} · paragraph {origin.paragraph+1}</h4><p>{origin.text}</p>
        </section>)}
        {candidate.mentions.slice(mentionPage*4,(mentionPage+1)*4).map((m,i)=><section className="research-mention" key={i}>
          <p>{m.text}</p><a href={transcriptHref(m.videoId,m.start)}>{videoTitle(m.videoId)} · {timestamp(m.start)} →</a></section>)}
        {candidate.mentions.length > 4 && <nav className="research-pages" aria-label="Term passages">
          <button className="btn" disabled={mentionPage===0} onClick={()=>setMentionPage(mentionPage-1)}>Earlier passages</button>
          <button className="btn" disabled={(mentionPage+1)*4>=candidate.mentions.length} onClick={()=>setMentionPage(mentionPage+1)}>More passages</button></nav>}
      </article>
    </div>}
  </section>;
}
