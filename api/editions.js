// The register is generated from the validated Atelier graph during the build.
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const builtRegister = new URL("../web/public/data/atelier.json", import.meta.url);

export async function GET(request) {
  const pack = new URL(request.url).searchParams.get("pack");
  let register;
  try {
    const path = process.env.VISVARUPA_DATA_DIR ? join(process.env.VISVARUPA_DATA_DIR, "atelier.json") : builtRegister;
    register = JSON.parse(await readFile(path, "utf8"));
  } catch {
    return Response.json({ error: "Source register unavailable. Run npm run build:atelier." }, { status: 503 });
  }

  const { compiler, revision, repository, packs } = register;
  if (pack === null) {
    return Response.json({ compiler, revision, repository, packs: packs.map(({ slug, title, sources }) => ({
      slug, title, sourceCount: sources.length,
    })) });
  }
  const record = packs.find(({ slug }) => slug === pack);
  if (!record) return Response.json({ error: "Unknown text." }, { status: 404 });
  return Response.json({ compiler, revision, repository, pack: record });
}

export async function HEAD(request) {
  const response = await GET(request);
  return new Response(null, { status: response.status, headers: response.headers });
}
