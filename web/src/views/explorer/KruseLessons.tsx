import {GlossaryScope,GlossaryText} from "./TermLocation";
import KnowledgePaths from "./KnowledgePaths";
import { useState } from "react";
import { href } from "../../lib/router";
import "./kruse-lessons.css";

const lessons = [
  {
    topic: "Light & body clocks",
    title: "Can a body clock keep time in the dark?",
    story: "In the Rubin conversation, a speaker remembers a pigment discovered by “Iggy Provencio.” The pigment was melanopsin, a protein that helps the eye detect light. Finding it in the eye raised a question. Does it keep the body clock ticking, or help the clock adjust when the light changes?",
    setup: "Researchers tracked when mice became active. One group lacked melanopsin. The researchers kept both groups in darkness, then tested how much a brief pulse of light shifted their activity.",
    prompt: "If melanopsin helps reset the clock, what would you predict?",
    choices: [
      ["The mice lose their daily rhythm in darkness.", "That would suggest melanopsin is needed to generate the rhythm itself. Both groups still showed a daily rhythm in darkness."],
      ["Their rhythm continues, but the light pulse shifts it less.", "Yes. A running clock and its response to a time cue can be measured separately."],
    ],
    finding: "In darkness, both groups had an average activity cycle of 23.7 hours. After a pulse of light, mice lacking melanopsin shifted their timing much less. The experiment tells us about resetting a mouse clock. A recommendation about light exposure in humans would need human evidence.",
    video: "oK9_j6fa2P4&t=3700s", time: "1:01:40", paper: "https://pubmed.ncbi.nlm.nih.gov/12481141/", citation: "Panda et al., 2002", dossier: "provencio-melanopsin",
  },
  {
    topic: "Leptin & body weight",
    title: "What does discovering a hormone actually tell us?",
    story: "In an interview, the conversation turns to Rockefeller University and the discovery of leptin. In 1994, Yiying Zhang and colleagues traced an inherited trait in mice to a gene. Its sequence gave them the instructions for making a protein. To learn what that protein did, researchers had to supply it and observe the animals.",
    setup: "A follow-up study gave the protein to mice with two different inherited mutations. Both groups developed obesity. Only one group lacked functional leptin.",
    prompt: "If supplying the missing hormone explains weight loss, what result would help distinguish that explanation?",
    choices: [
      ["Every mouse with obesity responds the same way.", "A shared response would tell us less about which mutation matters. The researchers could distinguish the groups because their responses differed."],
      ["The response depends on which mutation the mice carry.", "Yes. Comparing the two groups tests whether the effect depends on the underlying cause of obesity."],
    ],
    finding: "Mice with the ob/ob mutation lost about 30% of their body weight in two weeks. Mice with the db/db mutation did not respond. This explains why the mutation matters when reading that headline number. The study measured genetically selected mice, leaving the effect in people with common forms of obesity an open question.",
    video: "rcX4zLNY2J4&t=1390s", time: "23:10", paper: "https://pubmed.ncbi.nlm.nih.gov/7624777/", citation: "Halaas et al., 1995", dossier: "leptin-gene-1994",
  },
];

export default function KruseLessons() {
  const [selected, setSelected] = useState(0);
  const [answer, setAnswer] = useState<number | null>(null);
  const lesson = lessons[selected];
  if(new URLSearchParams(location.search).get("learn")!=="experiments"){
    return <section className="kruse-learning page" aria-label="Learn from the interviews"><KnowledgePaths/></section>;
  }
  return <GlossaryScope><section className="kruse-learning page" aria-label="Learn from the interviews">
    <p><a href="/">← Reading paths</a> · <a href={href({view:"explore",slug:"jack-kruse",focus:"kruse:concept/thermogenesis"})}>Read Cold Thermogenesis 7 and the interviews →</a></p>
    <nav className="kl-topics" aria-label="Choose a lesson">{lessons.map((item, i) =>
      <button className="btn" key={item.topic} aria-pressed={selected === i} onClick={() => {setSelected(i); setAnswer(null);}}>{item.topic}</button>)}</nav>
    <article key={lesson.dossier}>
      <h1>{lesson.title}</h1>
      <p className="kl-story"><GlossaryText text={lesson.story}/></p>
      <a href={"https://www.youtube.com/watch?v=" + lesson.video}>Hear the interview at {lesson.time} ↗</a>
      <section className="kl-experiment"><h2>Inside the experiment</h2><p><GlossaryText text={lesson.setup}/></p>
        <fieldset><legend><GlossaryText text={lesson.prompt}/></legend>{lesson.choices.map(([choice], i) =>
          <button className="btn" key={choice} aria-pressed={answer === i} onClick={() => setAnswer(i)}>{choice}</button>)}</fieldset>
        <div aria-live="polite">{answer !== null && <div className="kl-finding"><p><strong><GlossaryText text={lesson.choices[answer][1]}/></strong></p><p><GlossaryText text={lesson.finding}/></p></div>}</div>
      </section>
      <nav className="kl-sources" aria-label="Evidence for the lesson">
        <a href={lesson.paper}>Read the experiment · {lesson.citation} ↗</a>
        <a href={href({view:"explore",slug:"jack-kruse",tab:"research",sel:"research:"+lesson.dossier})}>Trace the discovery →</a>
      </nav>
    </article>
  </section></GlossaryScope>;
}
