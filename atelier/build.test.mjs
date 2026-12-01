import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { compileWorkspace, prepareWorkspace, publishCatalog, readManifests } from './build.mjs'

function fixture(t) {
  const dir = fileURLToPath(new URL('../build/', import.meta.url))
  fs.mkdirSync(dir, { recursive: true })
  const workspace = fs.mkdtempSync(path.join(dir, '.atlas-test-'))
  t.after(() => fs.rmSync(workspace, { recursive: true, force: true }))
  const manifests = readManifests()
  prepareWorkspace(workspace, manifests)
  return { workspace, manifests }
}

test('verified graph projects every manifest source and preserves attribution and restrictions', t => {
  const { workspace, manifests } = fixture(t)
  const { graph, catalog } = compileWorkspace(workspace)
  assert.equal(catalog.packs.length, manifests.length)
  assert.deepEqual(graph.errors, [])
  assert.equal(graph.counts.edges, manifests.flatMap(pack => pack.sources).length)
  for (const manifest of manifests) {
    const pack = catalog.packs.find(pack => pack.id === manifest.id)
    assert.equal(pack.sources.length, manifest.sources.length)
    for (const original of manifest.sources) {
      const source = pack.sources.find(source => source.id === original.id)
      for (const field of ['title', 'author', 'lang', 'role', 'licence', 'redistribute', 'sha256', 'commit', 'retrieved']) {
        assert.equal(source[field], original[field] ?? null)
      }
      const publicUrl = original.url && !original.url.startsWith('local:') ? original.url : null
      assert.equal(source.url, publicUrl)
    }
    if (pack.origin === 'upstream') {
      assert.equal(pack.revision, catalog.revision)
      assert.ok(pack.manifestUrl.endsWith('/' + pack.revision + '/packs/' + manifest.slug + '/manifest.json'))
    } else {
      assert.equal(pack.revision, null)
      assert.equal(pack.manifestUrl, '/data/atelier-manifests/' + pack.manifestBlob + '.json')
    }
  }
  assert.doesNotMatch(JSON.stringify(catalog), /local:[A-Za-z]:|\/Users\//)
})

test('edited and newly added packs link to their own public metadata records', t => {
  const { workspace } = fixture(t)
  const inputs = path.join(workspace, 'inputs')
  const template = {
    id: 'gita', slug: 'bhagavad-gita', title: { en: 'A local edition' },
    sources: [{ id: 'src:edition', title: 'Local source', role: 'primary-text', licence: 'CC BY 4.0', redistribute: true, url: 'local:private' }],
    corpora: [{ id: 'bg', sources: ['src:edition'] }]
  }
  for (const manifest of [template, { ...template, id: 'new', slug: 'new-pack' }]) {
    const dir = path.join(inputs, manifest.slug)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest))
  }
  const project = path.join(workspace, 'new-workspace')
  prepareWorkspace(project, readManifests(inputs))
  const { catalog } = compileWorkspace(project)
  const publicRoot = path.join(workspace, 'public')
  publishCatalog(path.join(publicRoot, 'data'), catalog)
  assert.equal(catalog.packs.length, 2)
  for (const pack of catalog.packs) {
    assert.equal(pack.origin, 'local')
    assert.equal(pack.revision, null)
    assert.match(pack.manifestUrl, /^\/data\/atelier-manifests\/[a-f0-9]{40}\.json$/)
    const record = JSON.parse(fs.readFileSync(path.join(publicRoot, pack.manifestUrl), 'utf8'))
    assert.deepEqual(record, pack)
    assert.equal(record.sources[0].url, null)
  }
})

test('Atelier refuses an unresolved source relationship', t => {
  const { workspace } = fixture(t)
  const file = path.join(workspace, 'records/packs/gita.json.kg.json')
  const record = JSON.parse(fs.readFileSync(file, 'utf8'))
  record.kg.relations.depends_on.push('atlas:gita/missing')
  fs.writeFileSync(file, JSON.stringify(record))
  assert.throws(() => compileWorkspace(workspace), /target "atlas:gita\/missing" was not found/)
})

test('a source reference to a different pack fails even when its node exists', t => {
  const { workspace } = fixture(t)
  const file = path.join(workspace, 'records/packs/gita.json.kg.json')
  const record = JSON.parse(fs.readFileSync(file, 'utf8'))
  record.kg.relations.depends_on.push('atlas:yoga/yoga-sutras-text')
  fs.writeFileSync(file, JSON.stringify(record))
  assert.throws(() => compileWorkspace(workspace), /Source belongs to a different pack/)
})
