import { getJSON, readRoute } from "../../lib/data";
import { href } from "../../lib/router";
import { useLoad } from "./common";

interface Moment {
  id: string;
  videoId: string;
  start: number;
  note: string;
}

interface InterviewIndex {
  videos: { id: string; order: number; title: string; channel: string; duration: number }[];
  concepts: {
    id: string;
    definition: string;
    moments: Moment[];
    resources: { title: string; url: string }[];
  }[];
  fanGuides: { conceptId: string; videoId: string; start: number; note: string; adequacy: number }[];
  passageTerms: Record<string, { title: string }[]>;
}

const slug = "jack-kruse";
type Loci = Record<string, Record<string, string>>;

function timestamp(time: number) {
  const seconds = Math.floor(time);
  const clock = new Date(seconds * 1000).toISOString().slice(11, 19);
  return seconds >= 3600 ? clock : Math.floor(seconds / 60) + clock.slice(-3);
}

export default function InterviewEvidence({ id }: { id: string }) {
  const result = useLoad("kruse-evidence", () => Promise.all([
    getJSON<InterviewIndex>("interviews/kruse/index.json"),
    getJSON<Loci>("jack-kruse/interview-loci.json"),
  ]));
  const research = useLoad("kruse-research-graph", () => getJSON<{id:string; title:string; claim:string; assessment:string; relatedConceptIds?:string[]}[]>("interviews/kruse/research.json"));
  if (!result.data) return result.error ? <p role="alert">Interview evidence is unavailable.</p> : null;
  const [data, loci] = result.data;
  const transcript = (videoId: string, start: number) => href(readRoute(slug, loci[videoId][start]));
  if (id.startsWith("kruse:research/")) {
    if (research.error) return <p role="alert">The research dossier could not be loaded.</p>;
    const dossier = research.data?.find(record => id === "kruse:research/" + record.id);
    if (!dossier) return <p role="status">{research.loading ? "Loading dossier…" : "Dossier unavailable."}</p>;
    return <section className="stack">
      <h4>What was said</h4><p>{dossier.claim}</p>
      <h4>Source assessment</h4><p>{dossier.assessment}</p>
      <a className="btn" href={href({view:"explore", slug, tab:"research", sel:"research:"+dossier.id})}>Read research dossier →</a>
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
  if (!concept) return null;
  const dossiers = research.data?.filter(r=>r.relatedConceptIds?.some(key=>key === concept.id || key === id));
  const guide = data.fanGuides.find(item => item.conceptId === concept.id);

  return (
    <div className="stack">
      <p>{concept.definition}</p>
      {!!dossiers?.length && <section><h4>Research dossiers</h4><ul>{dossiers.map(d=><li key={d.id}>
        <a className="ex-linkbtn" href={href({view:"explore",slug,tab:"research",sel:"research:"+d.id})}>{d.title} →</a>
      </li>)}</ul></section>}
      {guide && (
        <section>
          <h4>{guide.adequacy < 0.75 ? "Hear it in context" : "Where to start"}</h4>
          <p>{guide.note}</p>
          <a className="ex-linkbtn" href={transcript(guide.videoId, guide.start)}>Read at {timestamp(guide.start)}</a>
          {" · "}
          <a className="ex-linkbtn" href={`https://www.youtube.com/watch?v=${guide.videoId}&t=${Math.floor(guide.start)}s`}>YouTube ↗</a>
        </section>
      )}
      <section>
        <h4>Source passages</h4>
        <ul>{concept.moments.map(moment => (
          <li key={moment.id}>
            <a className="ex-linkbtn" href={transcript(moment.videoId, moment.start)}>
              {data.videos.find(video => video.id === moment.videoId)?.title} · {timestamp(moment.start)}
            </a>
            <p>{moment.note}</p>
            {data.passageTerms[moment.id]?.length > 0 && (
              <small>Terms · {data.passageTerms[moment.id].map(term => term.title).join(", ")}</small>
            )}
          </li>
        ))}</ul>
      </section>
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
