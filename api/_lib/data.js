// Shard access for the serverless functions. Locally (node --test, `pnpm dev`, `pnpm preview`) the compiled data is
// read from disk; on Vercel it is fetched from the deployment's own CDN (web/dist/data is served as static files), so
// the function bundle never carries the corpus. One Canon per warm instance, cached at module level.
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Canon, SITE_DEFAULT } from "./canon.js";

const CACHE_MAX = 800; // parsed shards kept per warm instance (FIFO)
const REPO = fileURLToPath(new URL("../..", import.meta.url));
const CANDIDATES = [["web", "public", "data"], ["web", "dist", "data"], ["public", "data"], ["dist", "data"]];

/** Link to the edition handling this request. CLI callers use the configured deployment or local preview. */
export function siteUrl(request) {
  const deployment = process.env.VERCEL_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return new URL(process.env.SUTRA_ATLAS_SITE_URL ||
    request?.url || (deployment && `https://${deployment}`) || SITE_DEFAULT).origin;
}

/** Network reads use a configured deployment host. A local dev server can also read its own loopback shell. */
export function deploymentOrigin(request) {
  const deployment = process.env.VERCEL_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (deployment) return `https://${deployment}`;
  if (process.env.SUTRA_ATLAS_SITE_URL) return new URL(process.env.SUTRA_ATLAS_SITE_URL).origin;
  if (request) {
    const url = new URL(request.url);
    if (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return url.origin;
  }
  return SITE_DEFAULT;
}

export function deploymentHeaders(origin) {
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  return bypass && origin === `https://${process.env.VERCEL_URL}` ? { "x-vercel-protection-bypass": bypass } : {};
}

/** directory holding api-index.json on this machine, or null (on Vercel the data lives on the CDN) */
export function localDataDir() {
  const env = process.env.VISVARUPA_DATA_DIR;
  if (env) return existsSync(join(env, "api-index.json")) ? env : null;
  if (process.env.VERCEL) return null;
  for (const base of [process.cwd(), REPO]) {
    for (const segs of CANDIDATES) {
      const dir = join(base, ...segs);
      if (existsSync(join(dir, "api-index.json"))) return dir;
    }
  }
  return null;
}

/** loader(path under data/) → parsed JSON, or null when the shard does not exist */
export function createLoader({ dir = null, origin = null, headers = {} } = {}) {
  const cache = new Map();
  return (rel) => {
    let p = cache.get(rel);
    if (!p) {
      p = dir ? readLocal(dir, rel) : readRemote(origin, rel, headers);
      p.catch(() => cache.delete(rel));
      cache.set(rel, p);
      if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    }
    return p;
  };
}

async function readLocal(dir, rel) {
  if (rel.split("/").includes("..")) return null;
  try {
    return JSON.parse(await readFile(join(dir, ...rel.split("/")), "utf-8"));
  } catch (e) {
    if (e && e.code === "ENOENT") return null;
    throw e;
  }
}

async function readRemote(origin, rel, headers) {
  const r = await fetch(`${origin}/data/${rel}`, { headers });
  if (r.status === 404) return null;
  const type = r.headers.get("content-type") ?? "";
  if (r.ok && type.includes("text/html")) return null; // a host's SPA fallback, not a shard
  if (!r.ok) throw Object.assign(new Error(`data/${rel}: HTTP ${r.status}`), { status: r.status });
  return r.json();
}

let cached = null;

/** Cache one edition at a time so a request through a different host gets links for that host. */
export function getCanon(request) {
  const site = siteUrl(request);
  if (cached?.site !== site) {
    const canon = (async () => {
      const dir = localDataDir();
      if (dir) {
        const load = createLoader({ dir });
        return new Canon(await mustIndex(load, dir), load, { site });
      }
      if (!process.env.VERCEL && !process.env.SUTRA_ATLAS_DATA_ORIGIN) {
        throw new Error("Local data is missing. Run `uv run visvarupa compile`.");
      }
      const origin = process.env.SUTRA_ATLAS_DATA_ORIGIN || deploymentOrigin(request);
      const load = createLoader({ origin, headers: deploymentHeaders(origin) });
      return new Canon(await mustIndex(load, origin), load, { site });
    })();
    cached = { site, canon };
    canon.catch(() => { if (cached?.canon === canon) cached = null; });
  }
  return cached.canon;
}

async function mustIndex(load, where) {
  const ix = await load("api-index.json");
  if (!ix) throw new Error(`api-index.json not found at ${where}: run \`uv run visvarupa compile\``);
  return ix;
}

/** tests: forget the cached instance */
export function resetCanon() {
  cached = null;
}
