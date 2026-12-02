import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildGraph, resolveProjectConfig, validateProjectConfigDoc } from '@mnstry/atelier'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'))
const upstream = read(path.join(root, 'atelier/upstream.json'))
const projectConfig = read(path.join(root, 'atelier/atelier.project.json'))
const { version } = read(path.join(root, 'node_modules/@mnstry/atelier/package.json'))
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n')
}

function publish(file, data) {
  const temporary = file + '.' + randomUUID() + '.tmp'
  try {
    write(temporary, data)
    fs.renameSync(temporary, file)
  } finally {
    fs.rmSync(temporary, { force: true })
  }
}

export function readManifests(packs = path.join(root, 'packs')) {
  const slugs = fs.readdirSync(packs).filter(slug => fs.existsSync(path.join(packs, slug, 'manifest.json'))).sort()
  assert.ok(slugs.length, 'No pack manifests found')
  return slugs.map(slug => {
    const bytes = fs.readFileSync(path.join(packs, slug, 'manifest.json'))
    const manifestBlob = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex')
    const manifest = JSON.parse(bytes)
    assert.equal(manifest.slug, slug)
    return { ...manifest, manifestBlob }
  })
}

function publicSource(source) {
  const { id, title, role, lang = null, author = null, licence, redistribute, commit = null, sha256 = null, retrieved = null } = source
  assert.match(id, /^src:[a-z0-9]+(?:-[a-z0-9]+)*$/)
  for (const field of [title, role, licence]) assert.ok(typeof field === 'string' && field.trim(), 'Source metadata missing for ' + id)
  assert.equal(typeof redistribute, 'boolean', 'Redistribution flag missing for ' + id)
  // A local adapter path is not a public citation. The pack's pinned manifest remains its evidence.
  let url = null
  if (source.url && !source.url.startsWith('local:')) {
    const parsed = new URL(source.url)
    assert.ok(['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password, 'Invalid source URL for ' + id)
    url = source.url
  }
  return { id, title, role, lang, author, licence, redistribute, url, commit, sha256, retrieved }
}

function enroll(records, name, type, data, relations) {
  const file = path.join(records, name + '.json')
  assert.ok(!fs.existsSync(file), 'Duplicate graph record: ' + name)
  write(file, data)
  write(file + '.kg.json', {
    schema: 'mnstry.source-sidecar@v1', asset: path.basename(file), title: data.title,
    summary: '', tags: [],
    kg: { id: 'atlas:' + name, type, domain: 'bibliography', lifecycle: 'source', status: 'active', audience: 'public', relations }
  })
}

// Keep source IDs scoped to the pack. The same study-rendering ID is used by multiple packs.
export function prepareWorkspace(workspace, manifests) {
  const records = path.join(workspace, 'records')
  write(path.join(workspace, 'atelier.project.json'), projectConfig)
  for (const manifest of manifests) {
    const { id, slug, sources, manifestBlob } = manifest
    assert.match(id, slugPattern)
    assert.match(slug, slugPattern)
    const ids = new Set(sources.map(source => source.id))
    for (const corpus of manifest.corpora) {
      for (const sourceId of corpus.sources) assert.ok(ids.has(sourceId), 'Unknown source ' + sourceId + ' on corpus ' + corpus.id)
    }
    const targets = []
    for (const item of sources) {
      const source = publicSource(item)
      const name = id + '/' + source.id.slice(4)
      enroll(records, name, 'source', source, {})
      targets.push('atlas:' + name)
    }
    const origin = upstream.manifests[slug] === manifestBlob ? 'upstream' : 'local'
    const revision = origin === 'upstream' ? upstream.revision : null
    const manifestUrl = revision
      ? upstream.repository + '/blob/' + revision + '/packs/' + slug + '/manifest.json'
      : '/data/atelier-manifests/' + manifestBlob + '.json'
    enroll(records, 'packs/' + id, 'manifest', {
      id, slug, title: manifest.title.en, origin, revision, manifestBlob, manifestUrl
    }, { depends_on: targets })
  }
}

export function compileWorkspace(workspace) {
  const project = resolveProjectConfig({ cwd: workspace, argv: [], env: {}, writeLocalState: false })
  const configErrors = validateProjectConfigDoc(project.config)
  assert.ok(!configErrors.length, configErrors.join('\n'))
  const graph = buildGraph(project)
  assert.ok(!graph.errors.length, graph.errors.join('\n'))
  assert.deepEqual(graph.diagnostics, [], 'Atelier graph contains diagnostics')
  const sources = new Map()
  const packs = new Map()
  for (const node of graph.nodes) {
    assert.equal(node.audience, 'public')
    assert.equal(node.repoAccess.readBoundary, 'public')
    const data = read(path.join(workspace, 'records', node.path))
    assert.equal(node.title, data.title)
    if (node.type === 'manifest') packs.set(node.id, { ...data, sources: [] })
    else {
      assert.equal(node.type, 'source')
      sources.set(node.id, data)
    }
  }
  const cited = new Set()
  for (const edge of graph.edges) {
    const pack = packs.get(edge.source)
    const source = sources.get(edge.target)
    assert.ok(pack && source && edge.type === 'depends_on' && edge.declared, 'Unexpected graph relationship')
    assert.equal(edge.target, 'atlas:' + pack.id + '/' + source.id.slice(4), 'Source belongs to a different pack')
    pack.sources.push(source)
    cited.add(edge.target)
  }
  assert.equal(cited.size, sources.size, 'Uncited source record')
  for (const pack of packs.values()) assert.ok(pack.sources.length, 'Pack has no sources: ' + pack.slug)
  const catalog = {
    schemaVersion: 1, compiler: { name: '@mnstry/atelier', version },
    revision: upstream.revision, repository: upstream.repository, packs: [...packs.values()]
  }
  return { graph, catalog }
}

export function publishCatalog(dataDir, catalog) {
  for (const pack of catalog.packs) {
    if (pack.origin === 'local') publish(path.join(dataDir, 'atelier-manifests', pack.manifestBlob + '.json'), pack)
  }
  publish(path.join(dataDir, 'atelier.json'), catalog)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const buildDir = path.join(root, 'build/atelier')
  fs.mkdirSync(buildDir, { recursive: true })
  const staging = fs.mkdtempSync(path.join(buildDir, '.compile-'))
  try {
    const interviewPacks = path.join(root, "build/interview-packs")
    const manifests = [...readManifests(), ...(fs.existsSync(interviewPacks) ? readManifests(interviewPacks) : [])]
    const workspace = path.join(staging, 'sutra-atlas')
    prepareWorkspace(workspace, manifests)
    const { graph, catalog } = compileWorkspace(workspace)
    assert.equal(catalog.packs.length, manifests.length)
    assert.equal(graph.counts.edges, manifests.reduce((n, pack) => n + pack.sources.length, 0))
    publish(path.join(buildDir, 'knowledge.graph.json'), graph)
    publishCatalog(path.join(root, 'web/public/data'), catalog)
    console.log('Atelier verified %d packs, %d source records and %d relationships.', catalog.packs.length, graph.counts.nodes - catalog.packs.length, graph.counts.edges)
  } finally {
    fs.rmSync(staging, { recursive: true, force: true })
  }
}
