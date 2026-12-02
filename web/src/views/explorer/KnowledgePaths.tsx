import {getJSON} from "../../lib/data";
import {href} from "../../lib/router";
import {useLoad} from "./common";
import "./knowledge-paths.css";

type Step={title:string;text:string;nodeId:string;videoId?:string;start?:number;source?:string};
type Path={id:string;title:string;intro:string;steps:Step[]};
const pack={view:"explore",slug:"jack-kruse"} as const;

function time(seconds:number){
  const s=Math.floor(seconds);
  return s>=3600 ? [Math.floor(s/3600),String(Math.floor(s/60)%60).padStart(2,"0"),String(s%60).padStart(2,"0")].join(":")
    : Math.floor(s/60)+":"+String(s%60).padStart(2,"0");
}

export default function KnowledgePaths(){
  const paths=useLoad("kruse-knowledge-paths",()=>getJSON<Path[]>("interviews/kruse/knowledge-paths.json"));
  if(!paths.data?.length)return <p role="status">{paths.loading?"Opening reading paths…":"Reading paths unavailable."}</p>;
  const selected=new URLSearchParams(location.search).get("path");
  const path=paths.data.find(item=>item.id===selected)??paths.data[0];
  return <div className="knowledge-paths">
    <aside aria-label="Reading paths"><h2>Reading paths</h2><nav>{paths.data.map(item=><a href={"/?path="+encodeURIComponent(item.id)} key={item.id} aria-current={item===path?"page":undefined}>{item.title}</a>)}</nav>
      <a className="kp-experiment" href="/?learn=experiments">Try an experiment question →</a>
    </aside>
    <article key={path.id}><h1>{path.title}</h1><p className="kl-story">{path.intro}</p>
      {path.steps.map((step,index)=><section key={index}>
        <h2>{step.title}</h2><p>{step.text}</p>
        <nav aria-label={"Explore "+step.title}>
          <a href={href({...pack,sel:step.nodeId})} aria-label={"Locate "+step.title+" in the graph"}>Locate in graph</a>
          {step.videoId && step.start!==undefined && <a href={href({...pack,read:step.videoId,locus:String(step.start)})}>Read transcript · {time(step.start)}</a>}
          {step.source && <a href={step.source}>Original source ↗</a>}
        </nav>
      </section>)}
    </article>
  </div>;
}
