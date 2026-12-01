import { useLoad } from "./common";
import { Loading } from "../../components/Bits";
import "./sources.css";

interface Source {
  id: string;
  title: string;
  licence: string;
  role: string;
  redistribute: boolean;
  url: string | null;
}

interface Editions {
  compiler: { name: string; version: string };
  pack: { title: string; origin: "upstream" | "local"; revision: string | null; manifestBlob: string; manifestUrl: string; sources: Source[] };
}

async function loadEditions(slug: string): Promise<Editions> {
  const response = await fetch(`/api/editions?pack=${encodeURIComponent(slug)}`);
  if (!response.ok) throw new Error("The source register is unavailable.");
  return response.json();
}

export default function Sources({ slug }: { slug: string }) {
  const { data, error } = useLoad(`editions|${slug}`, () => loadEditions(slug));
  if (error) return <p className="page" role="alert">The source register could not be loaded. Reload this page to try again.</p>;
  if (!data) return <Loading h={220} label="Loading source records…" />;
  const { pack, compiler } = data;
  return (
    <section className="source-register page" aria-labelledby="sources-heading">
      <header className="source-register-head">
        <div><p className="eyebrow">{pack.title}</p><h2 id="sources-heading" className="display-2">Editions &amp; sources</h2></div>
        <a className="btn" href={pack.manifestUrl} target="_blank" rel="noreferrer">View pack manifest ↗</a>
      </header>
      <ul className="source-records">
        {pack.sources.map(source => <li key={source.id}>
          <div className="source-name">
            <span className="eyebrow">{source.role.replaceAll("-", " ")}</span>
            <h3>{source.url ? <a href={source.url} target="_blank" rel="noreferrer">{source.title} ↗</a> : source.title}</h3>
          </div>
          <div className="source-rights"><span>{source.licence}</span>
            <small>{source.redistribute ? "Redistribution permitted by manifest" : "Reference only"}</small>
          </div>
        </li>)}
      </ul>
      <p className="source-credit">Source register compiled with <a href="https://github.com/MNSTRY/atelier" target="_blank" rel="noreferrer">MNSTRY Atelier {compiler.version}</a> · {pack.revision ? "Upstream revision" : "Local manifest"} <code>{(pack.revision ?? pack.manifestBlob).slice(0, 8)}</code></p>
    </section>
  );
}
