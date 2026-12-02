import { useMemo, useState } from "react";
import { getJSON } from "../../lib/data";
import { Failure, useLoad } from "./common";

interface Candidate {
  term: string;
  reasons: string[];
  inExplanations?: {termId: string; paragraph: number; text: string}[];
  mentions: {videoId: string; start: number; text: string}[];
}
interface Props {
  file: string;
  transcriptHref: (videoId: string, start: number) => string;
}

function timestamp(start: number) {
  const seconds = Math.floor(start);
  const minutes = Math.floor(seconds / 60);
  return (minutes >= 60 ? Math.floor(minutes/60)+":"+String(minutes%60).padStart(2,"0") : minutes)+":"+String(seconds%60).padStart(2,"0");
}

export default function TermCandidates({ file, transcriptHref }: Props) {
  const data = useLoad(file, () => getJSON<{candidates: Candidate[]}>(file));
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState("");
  const [mentionPage, setMentionPage] = useState(0);
  const results = useMemo(() => {
    const term = query.trim().toLowerCase();
    return (data.data?.candidates ?? []).filter(c => c.term.toLowerCase().includes(term));
  }, [data.data, query]);
  if (data.error) return <Failure what="the unfamiliar-term index" error={data.error}/>;
  if (!data.data) return <p role="status">Finding unfamiliar terms…</p>;
  const chunk = results.slice(page * 8, (page + 1) * 8);
  const candidate = chunk.find(c => c.term === selected) ?? chunk[0];
  const pages = Math.ceil(results.length / 8);
  const changePage = (p:number) => {setPage(p); setSelected(""); setMentionPage(0);};
  return <section aria-label="Unfamiliar terms">
    <div className="research-tools"><label>Find a term <input type="search" value={query} onChange={e=>{setQuery(e.target.value);changePage(0);}}/></label>
      <span role="status">{results.length} {results.length === 1 ? "term" : "terms"}</span></div>
    {candidate && <div className="research-grid">
      <nav className="research-list" aria-label="Term candidates">
        {chunk.map(c => <button key={c.term} aria-current={candidate===c?"true":undefined} onClick={()=>{setSelected(c.term);setMentionPage(0);}}>{c.term}</button>)}
        {pages > 1 && <div className="research-pages"><button className="btn" disabled={page===0} onClick={()=>changePage(page-1)}>Previous</button>
          <span>{page+1} / {pages}</span><button className="btn" disabled={page+1>=pages} onClick={()=>changePage(page+1)}>Next</button></div>}
      </nav>
      <article className="research-detail">
        <h3>{candidate.term}</h3><h4>Why this term surfaced</h4>
        <ul>{candidate.reasons.map(reason=><li key={reason}>{reason}</li>)}</ul>
        {candidate.inExplanations?.map(origin=><section className="research-mention" key={origin.termId+"-"+origin.paragraph}>
          <h4>From the explanation of {origin.termId} · paragraph {origin.paragraph+1}</h4><p>{origin.text}</p>
        </section>)}
        {candidate.mentions.slice(mentionPage*4,(mentionPage+1)*4).map((m,i)=><section className="research-mention" key={i}>
          <p>{m.text}</p><a href={transcriptHref(m.videoId,m.start)}>Read the transcript at {timestamp(m.start)} →</a></section>)}
        {candidate.mentions.length > 4 && <nav className="research-pages" aria-label="Term passages">
          <button className="btn" disabled={mentionPage===0} onClick={()=>setMentionPage(mentionPage-1)}>Earlier passages</button>
          <button className="btn" disabled={(mentionPage+1)*4>=candidate.mentions.length} onClick={()=>setMentionPage(mentionPage+1)}>More passages</button></nav>}
      </article>
    </div>}
  </section>;
}
