// 눌러서 들어가기(단계 묶음)와 파일 그래프(뽑기·자리 잡기·지도 만들기) 테스트
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { engineIconNames, validateMap } from '../lib/build-lib.mjs'
import { collectLevels, drillFile } from '../lib/bundle.mjs'
import { extractGraph, findImports } from '../lib/graph-extract.mjs'
import { layers, placeGraph, G } from '../lib/graph-layout.mjs'
import { graphToMap } from '../lib/graph-map.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const hoho = JSON.parse(fs.readFileSync(path.join(here, '../examples/hoho-playground.json'), 'utf8'))
for (const n of hoho.nodes) delete n.drill // the example has its own drill links; these tests add their own
const icons = engineIconNames(fs.readFileSync(path.join(here, '../engine/js/01-core.js'), 'utf8'))
const sample = path.join(here, 'fixtures/graph-sample')

// fake files: /m/top.json → api(.json) → files.json, and api points back to top (돌아가기, 부모 아님)
function fakeMaps() {
  const top = structuredClone(hoho)
  top.id = 'top'
  top.nodes[0].drill = 'api'
  const api = structuredClone(hoho)
  api.id = 'api'
  api.nodes[0].drill = 'sub/files.json'
  api.nodes[1].drill = 'top'
  const files = structuredClone(hoho)
  files.id = 'files'
  return { '/m/top.json': top, '/m/api.json': api, '/m/sub/files.json': files }
}
const reader = (maps) => (p) => { if (!maps[p]) throw new Error('없음'); return structuredClone(maps[p]) }

test('drill "api" means api.json next to the map; paths are relative to that map', () => {
  assert.equal(drillFile('/m/top.json', 'api'), path.resolve('/m/api.json'))
  assert.equal(drillFile('/m/api.json', 'sub/files.json'), path.resolve('/m/sub/files.json'))
})

test('levels are collected along drill links, with parents for the path bar', () => {
  const r = collectLevels('/m/top.json', icons, reader(fakeMaps()))
  assert.ok(r.ok, r.problems?.join('\n'))
  assert.equal(r.count, 3)
  assert.equal(r.data.root, 'top')
  assert.deepEqual(Object.keys(r.data.levels).sort(), ['api', 'files', 'top'])
  assert.deepEqual(r.data.parents.api, { parent: 'top', node: hoho.nodes[0].id })
  assert.equal(r.data.parents.files.parent, 'api')
  assert.equal(r.data.parents.top, undefined) // pointing back up is not a parent
  assert.equal(r.data.levels.top.nodes[0].drill, 'api') // drill becomes the level id
  assert.equal(r.data.levels.api.nodes[0].drill, 'files')
})

test('a single map stays a plain map (old HTML shape)', () => {
  const r = collectLevels('/m/files.json', icons, reader({ '/m/files.json': hoho }))
  assert.equal(r.count, 1)
  assert.equal(r.data.id, hoho.id)
  assert.equal(r.data.levels, undefined)
})

test('a missing drill target and a repeated map id are reported', () => {
  const maps = fakeMaps()
  maps['/m/api.json'].nodes[0].drill = 'nope'
  let r = collectLevels('/m/top.json', icons, reader(maps))
  assert.equal(r.ok, false)
  assert.match(r.problems.join(), /들어갈 지도 "nope"/)
  const dup = fakeMaps()
  dup['/m/sub/files.json'].id = 'api'
  r = collectLevels('/m/top.json', icons, reader(dup))
  assert.match(r.problems.join(), /id "api"가 다른 지도와 겹쳐요/)
})

test('JS imports: relative, tsconfig alias, packages; built-ins and css are skipped', () => {
  assert.deepEqual(findImports("import a from './a'\nexport { b } from \"../b\"\nconst c = require('c')\nawait import('./d')", '.ts').sort(), ['../b', './a', './d', 'c'])
  assert.deepEqual(findImports('const help = "use require(\'c\') or import x from \'./x\'"', '.js'), []) // 글자 속 예시는 무시
  const g = extractGraph({ repo: sample, dir: 'src/app' })
  assert.deepEqual(g.files.map((f) => f.rel).sort(), ['b.ts', 'page.tsx'])
  const name = (i) => g.files[i].rel
  assert.deepEqual(g.links.map(([a, b]) => `${name(a)}>${name(b)}`).sort(), ['b.ts>page.tsx', 'page.tsx>b.ts'])
  assert.deepEqual(g.outside.map(([, l]) => l).sort(), ['react', 'src/lib/c'])
})

test('Python imports: relative modules link, standard library is skipped, packages go outside', () => {
  const g = extractGraph({ repo: sample, dir: 'py' })
  const main = g.files.findIndex((f) => f.rel === 'main.py')
  const util = g.files.findIndex((f) => f.rel === 'util.py')
  assert.deepEqual(g.links, [[main, util]])
  assert.deepEqual(g.outside.map(([, l]) => l), ['requests'])
})

test('layers: entry files on the left, a cycle shares one layer', () => {
  const r = layers(4, [[0, 1], [1, 2], [2, 1], [2, 3]])
  assert.equal(r.layer[0], 0)
  assert.equal(r.layer[1], r.layer[2])
  assert.ok(r.layer[3] > r.layer[2])
  assert.deepEqual(r.inCycle, [false, true, true, false])
})

test('placed pills never overlap and stay right of the lane names', () => {
  const nodes = Array.from({ length: 14 }, (_, i) => ({ w: 90 + (i % 3) * 30, lane: i % 3 }))
  const links = [[0, 3], [1, 4], [3, 6], [4, 6], [6, 9], [2, 5], [5, 8], [8, 11], [7, 10], [10, 13], [12, 13]]
  const p = placeGraph(nodes, links, 3)
  for (let i = 0; i < nodes.length; i++) {
    assert.ok(p.x[i] >= G.left)
    for (let j = i + 1; j < nodes.length; j++) {
      const apart = p.x[i] + nodes[i].w <= p.x[j] || p.x[j] + nodes[j].w <= p.x[i] || p.y[i] + G.pillH <= p.y[j] || p.y[j] + G.pillH <= p.y[i]
      assert.ok(apart, `알약 ${i}와 ${j}가 겹침`)
    }
  }
})

test('the generated graph map is a valid map with cycle lines and a 바깥 lane', () => {
  const graph = extractGraph({ repo: sample, dir: 'src/app' })
  const map = graphToMap({ graph, dir: 'src/app', id: 'app-files', git: { commit: 'abc1234', date: '2026-11-27', changed: ['b.ts'] } })
  assert.deepEqual(validateMap(map, icons), [])
  assert.equal(map.kind, 'graph')
  assert.equal(map.edges.filter((e) => e.cycle).length, 2)
  assert.match(map.lanes.at(-1).name, /^바깥/)
  assert.equal(map.laneLabels, 'top')
  assert.ok(map.nodes.find((n) => n.title === 'b.ts').changed)
  assert.ok(map.steps.length >= 1 && map.steps.length <= 6)
})

test('more than 60 files are folded into folder pills', () => {
  const files = Array.from({ length: 90 }, (_, i) => ({ rel: `f${i % 3}/sub${i % 9}/x${i}.ts`, lines: 10 }))
  const map = graphToMap({ graph: { files, links: [[0, 1]], outside: [] }, dir: 'src', id: 'big' })
  assert.ok(map.nodes.length <= 60, `알약 ${map.nodes.length}개`)
  assert.ok(map.nodes.every((n) => n.folded))
  assert.ok(map.badge)
})
