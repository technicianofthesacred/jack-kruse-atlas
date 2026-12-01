import { href } from "../../lib/router";
import { useUI } from "../../lib/store";

export default function StartHere() {
  const { setScholarOpen } = useUI();
  return <section className="atlas-tools" id="start-here" aria-labelledby="atlas-tools-title">
    <header className="atlas-section-head"><h2 id="atlas-tools-title">Ways to explore</h2></header>
    <div className="atlas-tool-links">
      <a href={href({ view: "paths" })}><b>Trace a connection <span aria-hidden>↗</span></b><span>Follow the verses between two people or ideas.</span></a>
      <a href={href({ view: "observatory" })}><b>Enter the 3D Cosmos <span aria-hidden>↗</span></b><span>Find each text’s people and ideas among the stars.</span></a>
      <button type="button" onClick={() => setScholarOpen(true)}><b>Ask Scholar <span aria-hidden>↗</span></b><span>Ask a question with your AI key and read the verses cited.</span></button>
    </div>
  </section>;
}
