import { LocusBadge } from "../../components/Bits";
import { fmt, halfLines } from "../../lib/format";
import { href } from "../../lib/router";
import type { SiteIndex } from "../../lib/types";
import { total } from "./words";
import "./home.css";
import "./atlas-home.css";

export { halfLines };

const agni = href({ view: "explore", slug: "vedas", sel: "veda:concept/agni-fire" });

export default function Hero({ idx }: { idx: SiteIndex | null }) {
  const counts = [
    [idx?.packs.length, "Sacred texts"],
    [idx && total(idx.packs, "spine_verses"), "Verses indexed"],
    [idx && total(idx.packs, "entities"), "People & ideas"],
    [idx && total(idx.packs, "edges"), "Verse-cited links"],
  ] as const;

  return <>
    <section className="atlas-horizon" aria-labelledby="atlas-heading">
      <img className="atlas-landscape" src="/assets/atlas-horizon.webp" alt="" fetchPriority="high" />
      <div className="atlas-hero-wrap">
        <div className="atlas-hero-copy">
          <div className="atlas-kicker"><span aria-hidden />An atlas of Sanskrit literature</div>
          <h1 id="atlas-heading">India’s sacred texts,<br /><em>connected.</em></h1>
          <p>Read the Sanskrit, then follow the people, places and ideas that connect one verse to another.</p>
          <div className="atlas-actions">
            <a className="atlas-primary" href={agni}>Explore Agni’s graph <span aria-hidden>→</span></a>
            <a className="atlas-secondary" href={href({ view: "explore" })}>Browse library <span aria-hidden>↗</span></a>
            <a className="atlas-secondary" href={href({view:"explore",slug:"jack-kruse",sel:"kruse:concept/leptin"})}>Jack Kruse graph <span aria-hidden>↗</span></a>
          </div>
        </div>
      </div>
    </section>
    <div className="atlas-count-band">
      <dl className="atlas-counts" aria-label="Collection totals">{counts.map(([n, label]) =>
        <div key={label}><dt>{label}</dt><dd>{n == null ? "—" : fmt(n)}</dd></div>)}</dl>
    </div>
  </>;
}

export function Epigraph({ idx }: { idx: SiteIndex | null }) {
  const verse = idx?.epigraph;
  if (!verse || !idx) return null;
  const cite = (locus: string) => {
    const [corpus, path] = locus.split(":");
    return (idx.packs.find(p => p.corpora.some(c => c.id === corpus))?.title.en ?? corpus) + " " + path;
  };
  return <figure className="atlas-epigraph">
    <figcaption>{cite(verse.locus)} <span>·</span> {cite(verse.parallel)}</figcaption>
    <blockquote>
      <p className="deva" lang="sa">{verse.dev}</p>
      <p className="iast" lang="sa-Latn">{verse.iast}</p>
      {verse.en && <p>{verse.en}</p>}
    </blockquote>
    {verse.en_by && <p className="small muted">{verse.en_by}{verse.en_ref && ", " + verse.en_ref}</p>}
    <div><LocusBadge locus={verse.locus} /> <LocusBadge locus={verse.parallel} /></div>
  </figure>;
}
