import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { compileWorkspace, enrollNativeGraph, prepareWorkspace, publishCatalog, readManifests } from './build.mjs'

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

test('Atelier traverses from reviewed Hall effect through its measurement assertion, source and target', t => {
  const dir = fileURLToPath(new URL('../', import.meta.url))
  const build = path.join(dir,'build')
  fs.mkdirSync(build,{recursive:true})
  const workspace = fs.mkdtempSync(path.join(build,'.atlas-terms-'))
  t.after(()=>fs.rmSync(workspace,{recursive:true,force:true}))
  const pack = path.join(workspace,'inputs/atlas')
  const write = (file,body) => {
    fs.mkdirSync(path.dirname(path.join(pack,file)),{recursive:true})
    fs.writeFileSync(path.join(pack,file),body)
  }
  const src = 'src:reader-glossary', cite='https://www.nist.gov/', locus='gl:hall.1'
  const hall='kruse:concept/hall-effect', meter='kruse:term/voltage'
  const source = {id:src,title:'Glossary',role:'gloss',licence:'Editorial',redistribute:true}
  const manifest={id:'kruse',slug:'atlas',manifestBlob:'fixture',title:{en:'Fixture'},corpora:[{sources:[src],passages:'corpus'}],sources:[source]}
  const jsonl = items=>items.map(item=>JSON.stringify(item)).join('\n')
  write('corpus/passages.jsonl',jsonl([{locus,en:'A voltmeter measures the Hall voltage.'},{locus:'yt:1.1',en:'The Hall effect'}]))
  write('nodes/entities.jsonl',jsonl([{id:hall,kind:'concept',label:'Hall effect'},{id:meter,kind:'term',label:'Voltmeter'}]))
  write('edges/relationships.jsonl',jsonl([{s:hall,p:'MEASURED_WITH',t:meter,prov:[{src,cite,locus}]},
    {s:'yt:1.1',p:'MENTIONS_TERM',t:hall,prov:[{src,locus:'yt:1.1'}]}]))
  const terms={hall:{title:'Hall effect'},voltage:{title:'Voltmeter'}}
  prepareWorkspace(workspace,[manifest])
  enrollNativeGraph(workspace,manifest,pack,terms,{hall:{nodeId:hall},voltage:{nodeId:meter}})
  const {graph,ontologyRecords,catalog} = compileWorkspace(workspace)
  const rows = Object.entries(ontologyRecords)
  const node = id => rows.find(([,r])=>r.nativeId===id)?.[0]
  assert.equal(rows.filter(([,r])=>r.readerTerm).length,Object.keys(terms).length)
  assert.equal(catalog.packs[0].sources.length,manifest.sources.length)
  const [claimId,claim] = rows.find(([,r])=>r.predicate==='MEASURED_WITH')
  const linked = (source,type,target) => graph.edges.some(e=>e.source===source && e.type===type && e.target===target && e.declared)
  assert.ok(linked(node('kruse:concept/hall-effect'),'related',claimId))
  assert.ok(linked(claimId,'related',node('kruse:term/voltage')))
  assert.ok(linked(claimId,'depends_on','atlas:kruse/reader-glossary'))
  assert.match(claim.provenance[0].cite,/nist\.gov/)
  assert.ok(rows.some(([,r])=>r.predicate==='MENTIONS_TERM' && r.provenance[0].locus.startsWith('yt:')))
})
