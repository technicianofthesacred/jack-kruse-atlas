// GET /api/meta?path=/explore/… – reached only through vercel.json's crawler rewrite (link-preview bots). Returns the
// deployed index.html with route-specific Open Graph / Twitter tags; the SPA itself is untouched, so a visitor whose
// browser happens to match still gets the full app.
import { getCanon, deploymentOrigin, deploymentHeaders } from "./_lib/data.js";
import { injectMeta, routeMeta } from "./_lib/meta.js";

async function shell(request) {
  const origin = deploymentOrigin(request);
  try {
    const headers = { accept: "text/html", "user-agent": "sutra-atlas-meta/1", ...deploymentHeaders(origin) };
    const response = await fetch(`${origin}/index.html`, { headers, redirect: "error" });
    const html = response.ok ? await response.text() : "";
    if (html.includes("<head")) return html;
  } catch {
    // A crawler can still receive the route's metadata when the shell is unavailable.
  }
  return "";
}

export async function GET(request) {
  const u = new URL(request.url);
  const path = (u.searchParams.get("path") || "/").replace(/^\/*/, "/");
  const params = new URLSearchParams(u.searchParams);
  params.delete("path");
  const [canon, html] = await Promise.all([getCanon(request), shell(request)]);
  const meta = await routeMeta(canon, path, params);
  return new Response(injectMeta(html, meta), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
      "x-robots-tag": "all",
    },
  });
}
export const HEAD = GET;
