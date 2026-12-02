#!/usr/bin/env bash
# One-command production build for Cloudflare Pages / Vercel / any CI, straight from the repo:
#   1. regenerate web/public/data from the COMMITTED packs/ + bridges/ (never reads gitignored data/)
#   2. install web deps and build the static site into web/dist
# Cloudflare Pages:  build command  `bash web/scripts/build.sh`   output dir  `web/dist`
# Vercel:            see vercel.json at the repo root
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

if ! command -v uv >/dev/null 2>&1; then
  echo "› installing uv"
  python3 -m pip install --quiet --user uv || pip install --quiet uv
  export PATH="$HOME/.local/bin:$PATH"
fi
export PYTHONUTF8=1
echo "› compiling packs + bridges → web/public/data"
node atelier/interviews.mjs
node atelier/topic-readings.mjs
cp collections/kruse/{thermogenesis-account,ct7-essay,reading-terms,knowledge-paths,jev-top50}.json web/public/data/interviews/kruse/
node atelier/term-discovery.mjs web/public/data/interviews/kruse/index.json collections/kruse/reading-terms.json web/public/data/interviews/kruse/term-candidates.json
if [[ -f collections/kruse/jev-results.json ]]; then
  cp collections/kruse/jev-results.json web/public/data/interviews/kruse/jev-results.json
else
  printf '%s\n' '{"summary":null,"results":[]}' > web/public/data/interviews/kruse/jev-results.json
fi
node atelier/publish-reader.mjs collections/kruse web/public/data/interviews/kruse web/public
node atelier/research.mjs
node atelier/interview-pack.mjs
uv run --frozen visvarupa validate build/interview-packs/jack-kruse
# Remove obsolete generated pack shards left by earlier multi-corpus builds.
for source in packs/*/manifest.json; do
  slug="$(basename "$(dirname "$source")")"
  rm -rf "web/public/data/$slug"
done
uv run --frozen visvarupa compile build/interview-packs/jack-kruse --out web/public/data
cat > web/public/llms.txt <<'EOF'
# Jack Kruse Atlas

Explore lessons at /, recordings at /explore/jack-kruse?tab=shelf, and source assessments at /explore/jack-kruse?tab=research.
Interview metadata and timed transcripts are under /data/interviews/kruse/. Each research dossier records a passage, the claim, primary sources, their findings and limitations, and open questions. Discovery leads are unverified.
EOF
cp build/interview-packs/jack-kruse/interview-loci.json web/public/data/jack-kruse/interview-loci.json

# Project the source manifests through Atelier before packaging the site.
if [[ ! -d node_modules/@mnstry/atelier ]]; then npm ci --include=dev; fi
npm run build:atelier
node --test atelier/interview-pack.test.mjs atelier/term-discovery.test.mjs

cd web
# Run the pnpm pinned in web/package.json "packageManager" (the lockfile needs it), not whatever pnpm the host
# has preinstalled: corepack when it works, else npx.
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
PNPM_PIN="$(node -p "require('./package.json').packageManager")"
if corepack pnpm --version >/dev/null 2>&1; then PNPM="corepack pnpm"; else PNPM="npx --yes ${PNPM_PIN}"; fi
echo "› building web/dist with ${PNPM_PIN} ($(${PNPM} --version))"
${PNPM} install --frozen-lockfile
${PNPM} build
echo "✓ web/dist ready"
