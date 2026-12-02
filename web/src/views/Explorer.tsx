// Explorer – semantic zoom over the canon: canon → pack → book → focus → reader.
// Each level is a deterministic, editorial layout (no force simulation); data is fetched lazily per level.
// The pack level opens a full-bleed study workspace (2D graph of every entity · 3D universe · books & shelf).
import { useEffect } from "react";
import { navigate } from "../lib/router";
import { loadIndex } from "../lib/data";
import type { Route } from "../lib/router";
import NotFound, { nearestIn } from "../pages/NotFound";
import "./explorer.css";
import {EvidenceConnections} from "./explorer/EvidenceConnections";
import {GlossaryPassage} from "./explorer/TermLocation";
import InterviewReader from "./explorer/InterviewReader";
import BookView from "./explorer/Book";
import Canon from "./explorer/Canon";
import Focus from "./explorer/Focus";
import PackView from "./explorer/Pack";
import Reader from "./explorer/Reader";
import { useLoad } from "./explorer/common";

export default function Explorer({ route }: { route: Route }) {
  const idx = useLoad("index", loadIndex);
  if (route.view !== "explore") return null;
  const { slug, book, focus, read, locus } = route;
  if (!slug) return <Canon />;
  if (slug === "jack-kruse" && read && locus?.startsWith("ev:")) return <article className="page topic-reading"><EvidenceConnections locus={locus}/></article>;
  if (slug === "jack-kruse" && read && locus?.startsWith("gl:")) return <GlossaryPassage locus={locus}/>;
  if (slug === "jack-kruse" && read) return <InterviewReader key={read+"|"+locus} videoId={read} start={locus} />;
  if (slug === "jack-kruse" && focus && !focus.startsWith("kruse:")) return <LegacyConcept id={focus} />;
  // a Sacred Text the canon does not hold is a 404 (with the nearest texts), not a raw "could not load" error
  if (idx.data && !idx.data.packs.some((p) => p.slug === slug)) {
    return (
      <NotFound path={location.pathname} eyebrow="404 · No such Sacred Text" docTitle="Sacred Text not found"
        suggestions={nearestIn(slug, idx.data.packs.map((p) => ({
          label: p.title.en ?? p.slug, href: `/explore/${encodeURIComponent(p.slug)}`, meta: "Sacred Text",
          keys: [p.slug, p.title.en ?? "", p.title.iast ?? "", p.id],
        })))}
        title={<>No Sacred Text is named “{slug}”.</>}
        lede={<>The canon holds {idx.data.packs.length} Sacred Texts, and none is filed under this name.</>} />
    );
  }
  // keyed by corpus too: rv:1.1.3 → av:1.1.2 share the unit path "1.1" but are different pages
  if (read) return <Reader key={`${slug}|${locus?.split(":")[0] ?? ""}|${read}`} slug={slug} unit={read} locus={locus} />;
  if (focus) return <Focus key={`${slug}|${focus}`} slug={slug} id={focus} />;
  if (book) return <BookView key={`${slug}|${book}`} slug={slug} book={book} />;
  return <PackView key={slug} route={route} />;
}

function LegacyConcept({id}:{id:string}) {
  useEffect(() => navigate({view:"explore",slug:"jack-kruse",sel:"kruse:concept/"+id}, {replace:true}), [id]);
  return null;
}
