import { PackArt } from "../../components/Asset";
import { fmt } from "../../lib/format";
import { href } from "../../lib/router";
import type { SiteIndex } from "../../lib/types";
import { shortTitle } from "./words";

const featured = [
  { slug: "vedas", group: "Hymns & ritual" },
  { slug: "bhagavad-gita", group: "Dialogue" },
  { slug: "mahabharata", group: "Epic poetry" },
];

export default function Gallery({ idx }: { idx: SiteIndex | null }) {
  return <section className="atlas-collection" id="sacred-texts" aria-labelledby="atlas-collection-title">
    <header className="atlas-section-head">
      <div><div className="atlas-section-kicker">The library</div><h2 id="atlas-collection-title">Texts in focus</h2></div>
      <a href={href({ view: "explore" })}>View all texts <span aria-hidden>↗</span></a>
    </header>
    <div className="atlas-plates">
      {featured.map(({ slug, group }) => {
        const pack = idx?.packs.find(p => p.slug === slug);
        if (!pack) return <div key={slug} className="skeleton atlas-plate-wait" />;
        return <a className="atlas-plate" key={slug} href={href({ view: "explore", slug })}>
          <div className="atlas-plate-picture"><PackArt p={pack} sizes="(max-width: 650px) 90vw, 32vw" /></div>
          <div className="atlas-plate-body"><span className="atlas-genre">{group}</span>
            <h3>{shortTitle(pack)}</h3><span className="atlas-plate-fig">{fmt(pack.counts.spine_verses)} verses <span aria-hidden>·</span> {fmt(pack.counts.entities)} people &amp; ideas</span>
          </div>
        </a>;
      })}
    </div>
  </section>;
}
