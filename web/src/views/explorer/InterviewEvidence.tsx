import { getJSON } from "../../lib/data";
import {TermLocation,GlossaryScope,GlossaryText} from "./TermLocation";
import {RelatedPaths,EvidenceConnections} from "./EvidenceConnections";
import TopicReading from "./TopicReading";
import { href } from "../../lib/router";
import { useLoad } from "./common";

interface InterviewIndex {
  videos: { id:string; order:number; channel:string; duration:number }[];
  edges:{source:string;target:string;reason:string;passages:string[]}[];
  concepts: {id:string;title:string;moments:{id:string;videoId:string;start:number}[]; definition:string; resources:{title:string;url:string}[]}[];
}
const slug = "jack-kruse";

function timestamp(time: number) {
  const seconds = Math.floor(time);
  const clock = new Date(seconds * 1000).toISOString().slice(11, 19);
  return seconds >= 3600 ? clock : Math.floor(seconds / 60) + clock.slice(-3);
}

export default function InterviewEvidence({ id }: { id: string }) {
  return <GlossaryScope><RelatedPaths id={id}/><NodeEvidence id={id}/></GlossaryScope>;
}

function NodeEvidence({id}:{id:string}) {
  const result = useLoad("kruse-evidence-index", () => getJSON<InterviewIndex>("interviews/kruse/index.json"));
  const research = useLoad("kruse-research-graph", () => getJSON<{id:string; title:string; claim:string; assessment:string; relatedConceptIds?:string[]}[]>("interviews/kruse/research.json"));
  if (!result.data) return result.error ? <p role="alert">Interview evidence is unavailable.</p> : null;
  const data = result.data;
  if (/^kruse:(work|researcher|finding)\//.test(id)) return <EvidenceConnections id={id}/>;
  if (id.startsWith("kruse:research/")) {
    if (research.error) return <p role="alert">The research dossier could not be loaded.</p>;
    const dossier = research.data?.find(record => id === "kruse:research/" + record.id);
    if (!dossier) return <p role="status">{research.loading ? "Loading dossier…" : "Dossier unavailable."}</p>;
    return <section className="stack">
      <h4>What was said</h4><p><GlossaryText text={dossier.claim}/></p>
      <h4>Source assessment</h4><p><GlossaryText text={dossier.assessment}/></p>
      <a className="btn" href={href({view:"explore", slug, tab:"research", sel:"research:"+dossier.id})}>Read research dossier →</a>
      <EvidenceConnections id={id}/>
    </section>;
  }
  const recording = data.videos.find(video => "kruse:recording/" + video.order === id);
  if (recording) return (
    <div className="stack">
      <p>{recording.channel} · {timestamp(recording.duration)}</p>
      <a className="btn" href={href({ view: "explore", slug, read: String(recording.order) })}>Read transcript →</a>
    </div>
  );

  const concept = data.concepts.find(item => "kruse:concept/" + item.id === id);
  if (!concept) return id.startsWith("kruse:term/") ? <TermLocation node={id}/> : null;
  const adjacent=data.edges.filter(edge=>edge.source===concept.id || edge.target===concept.id);
  const clips=new Map(data.concepts.flatMap(c=>c.moments.map(m=>[m.id,m] as const)));
  const dossiers = research.data?.filter(r=>r.relatedConceptIds?.some(key=>key === concept.id || key === id));


  return (
    <div className="stack">
      <p><GlossaryText text={concept.definition}/></p>
      <TermLocation node={id}/>
      {adjacent.length>0 && <section><h4>How this connects</h4>{adjacent.map(edge=>{
        const other=data.concepts.find(c=>c.id===(edge.source===concept.id?edge.target:edge.source));
        const cue=clips.get(edge.passages[0]);
        return other && <p key={edge.source+edge.target}><a href={href({view:"explore",slug,focus:"kruse:concept/"+other.id})}>{other.title}</a> · <GlossaryText text={edge.reason}/> {cue && <a href={href({view:"explore",slug,read:cue.videoId,locus:String(cue.start)})}>Read at {timestamp(cue.start)} →</a>}</p>;
      })}</section>}
      <TopicReading key={concept.id} id={concept.id}/>
      {!!dossiers?.length && <section><h4>Research dossiers</h4><ul>{dossiers.map(d=><li key={d.id}>
        <a className="ex-linkbtn" href={href({view:"explore",slug,tab:"research",sel:"research:"+d.id})}>{d.title} →</a>
      </li>)}</ul></section>}
      {concept.resources.length > 0 && (
        <section>
          <h4>Further reading</h4>
          <ul>{concept.resources.map(resource => (
            <li key={resource.url}><a className="ex-linkbtn" href={resource.url}>{resource.title} ↗</a></li>
          ))}</ul>
        </section>
      )}
    </div>
  );
}
