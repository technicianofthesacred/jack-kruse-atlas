import {GlossaryScope,GlossaryText} from "./TermLocation";
import {getJSON} from "../../lib/data";
import {href} from "../../lib/router";
import {useLoad} from "./common";
const pack={view:"explore",slug:"jack-kruse"} as const;
type Entity={title:string;description:string;source?:string;method?:string;scope?:string;year?:number;question?:string;result?:string;loci?:string[];neighbors:{nodeId:string;title:string;relation:string}[]};
type Path={id:string;title:string;steps:{nodeId:string;title:string}[]};
export function RelatedPaths({id}:{id:string}){
  const paths=useLoad("kruse-learning-paths",()=>getJSON<Path[]>("interviews/kruse/knowledge-paths.json"));
  const matches=paths.data?.filter(p=>p.steps.some(s=>s.nodeId===id))??[];
  return matches.length?<nav aria-label="Read this idea in context"><h4>Read this idea in context</h4>{matches.map(p=><p key={p.id}><a href={"/?path="+encodeURIComponent(p.id)}>{p.title} →</a></p>)}</nav>:null;
}
export function EvidenceConnections({id,locus}:{id?:string;locus?:string}){
  const entities=useLoad("kruse-native-evidence",()=>getJSON<Record<string,Entity>>("interviews/kruse/evidence-entities.json"));
  const node=id??Object.keys(entities.data??{}).find(k=>k.startsWith("kruse:finding/") && entities.data?.[k].loci?.includes(locus!));
  const entry=node && entities.data?.[node];
  if(!entry)return <p role="status">{entities.loading?"Opening evidence…":"Evidence unavailable."}</p>;
  return <GlossaryScope><section className="stack">
    {locus && <h1>{entry.title}</h1>}
    {!node?.startsWith("kruse:research/") && <>
      {entry.year && <small>{entry.year}</small>}
      {entry.description && entry.description!==entry.result && <p><GlossaryText text={entry.description}/></p>}
      {[[ "Research question",entry.question],["How it was tested",entry.method],["What was found",entry.result],["What the result covers",entry.scope]].map(([heading,text])=>text && <section key={heading}><h4>{heading}</h4><p><GlossaryText text={text}/></p></section>)}
      {entry.source && <a href={entry.source}>Read the original source ↗</a>}
    </>}
    <h4>Follow the evidence</h4><ul>{entry.neighbors.map(n=><li key={n.nodeId+n.relation}>{n.relation} · <a href={href({...pack,sel:n.nodeId})}>{n.title}</a></li>)}</ul>
    {locus && <a href={href({...pack,sel:node})}>Locate this finding in the graph →</a>}
  </section></GlossaryScope>
}
