import {getJSON} from "../../lib/data";
import {href} from "../../lib/router";
import {useLoad} from "./common";

type Place={nodeId:string;title:string;neighbors:{nodeId:string;title:string;relation:string;source?:string;why?:string}[];mentions:{videoId:string;start:number;locus:string;videoTitle:string}[]};
type Dictionary=Record<string,{paragraphs:string[];source:string;label:string}>;
const pack={view:"explore",slug:"jack-kruse"} as const;
export function TermLocation({node}:{node:string}){
  const locations=useLoad("kruse-term-places",()=>getJSON<Record<string,Place>>("interviews/kruse/term-ontology.json"));
  const dictionary=useLoad("kruse-term-definitions",()=>getJSON<Dictionary>("interviews/kruse/reading-terms.json"));
  const match=Object.entries(locations.data??{}).find(([,place])=>place.nodeId===node);
  if(!match)return null;
  const [key,place]=match,entry=dictionary.data?.[key];
  const firstByVideo=new Map<string,Place["mentions"][number]>();
  for(const m of place.mentions)if(!firstByVideo.has(m.videoId))firstByVideo.set(m.videoId,m);
  return <section className="stack" aria-label="Term in context">
    {node.startsWith("kruse:term/") && entry && <>{entry.paragraphs.map(p=><p key={p}>{p}</p>)}<a href={entry.source}>{entry.label} ↗</a></>}
    <h4>Connected ideas</h4>
    <ul>{place.neighbors.filter(n=>!n.nodeId.startsWith("kruse:recording/")).map(n=><li key={n.relation+n.nodeId}>{n.relation} · <a href={href({...pack,focus:n.nodeId})}>{n.title}</a>{n.source && <> · <a title={n.why} href={n.source}>Evidence ↗</a></>}</li>)}</ul>
    {firstByVideo.size>0 && <><h4>First mention in each recording</h4><ul>{Array.from(firstByVideo.values(),m=><li key={m.videoId}><a href={href({...pack,read:m.videoId,locus:String(m.start)})}>{m.videoTitle} · {Math.floor(m.start/60)}:{String(Math.floor(m.start)%60).padStart(2,"0")}</a></li>)}</ul></>}
  </section>;
}

export function GlossaryPassage({locus}:{locus:string}){
  const locations=useLoad("kruse-term-places",()=>getJSON<Record<string,Place>>("interviews/kruse/term-ontology.json"));
  const dictionary=useLoad("kruse-term-definitions",()=>getJSON<Dictionary>("interviews/kruse/reading-terms.json"));
  const [,unit,paragraph]=/^gl:([a-z0-9]+)\.(\d+)$/.exec(locus)??[];
  const pair=Object.entries(locations.data??{}).find(([key])=>key.replaceAll("-","")===unit);
  const record=pair && dictionary.data?.[pair[0]];
  if(!record || !pair)return <p className="page">{locations.loading || dictionary.loading?"Opening explanation…":"Explanation unavailable."}</p>;
  return <article className="page topic-reading"><h1>{pair[1].title}</h1>
    {record.paragraphs.map((p,i)=><p key={i} aria-current={i+1===Number(paragraph)?"location":undefined}>{i+1===Number(paragraph) && <strong>Cited paragraph {paragraph}. </strong>}{p}</p>)}
    <a href={record.source}>{record.label} ↗</a> · <a href={href({...pack,sel:pair[1].nodeId})}>Locate in graph →</a>
  </article>;
}
