// 기준일(basis)·"며칠 전 기준" 데이터, 파일별 마지막 수정일, --since 표시 테스트
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { validateMap, basisWarnings, engineIconNames } from '../lib/build-lib.mjs'
import { collectLevels } from '../lib/bundle.mjs'
import { graphToMap } from '../lib/graph-map.mjs'

const sample = JSON.parse(fs.readFileSync(new URL('../examples/codemap-self.json', import.meta.url), 'utf8'))
const icons = engineIconNames(fs.readFileSync(new URL('../engine/js/01-core.js', import.meta.url), 'utf8'))
const base = () => { const d = structuredClone(sample); for (const n of d.nodes) delete n.drill; return d }
const graph = { files: [{ rel: 'a.ts', lines: 10 }, { rel: 'b.ts', lines: 5 }, { rel: 'sub/c.ts', lines: 3 }], links: [[0, 1], [1, 2]], outside: [] }

test('a broken basis stops the build; a missing basis only warns', () => {
  const bad = base()
  bad.basis = { date: '11/28', commit: 'XYZ!' }
  const p = validateMap(bad, icons).join('\n')
  assert.match(p, /basis\.date/)
  assert.match(p, /basis\.commit/)
  const none = base()
  delete none.basis
  assert.deepEqual(validateMap(none, icons), [])
  assert.match(basisWarnings(none).join(), /basis/)
  assert.match(basisWarnings({ basis: { date: '2026-11-28' } }).join(), /commit/)
  assert.deepEqual(basisWarnings({ basis: { date: '2026-11-28', commit: 'b5cfd9a' } }), [])
  assert.deepEqual(basisWarnings({ basis: { date: '2026-11-28', from: 'files' } }), [])
})

test('the build passes warnings along without stopping', () => {
  const none = base()
  delete none.basis
  const r = collectLevels('/m/x.json', icons, () => structuredClone(none))
  assert.ok(r.ok)
  assert.equal(r.warnings.length, 1)
})

test('graph maps carry basis, per-file dates and --since marks', () => {
  const git = { from: 'git', commit: 'abc1234', date: '2026-11-28', changed: [], dates: { 'a.ts': '2026-11-20', 'b.ts': '2026-11-27' }, since: 'main', sinceChanged: ['b.ts'] }
  const map = graphToMap({ graph, dir: 'src', id: 'g', git })
  assert.deepEqual(validateMap(map, icons), [])
  assert.deepEqual(map.basis, { date: '2026-11-28', commit: 'abc1234' })
  const pill = (t) => map.nodes.find((n) => n.title === t)
  assert.match(pill('a.ts').what, /마지막 수정 2026-11-20/)
  assert.ok(pill('b.ts').changed && !pill('a.ts').changed)
  assert.match(pill('b.ts').notes.join(), /main<\/code> 이후 바뀐 파일/)
  assert.doesNotMatch(pill('b.ts').notes.join(), /아직 커밋 안 함/)
  assert.match(map.meta[1], /main<\/b> 이후 바뀜 <b>1<\/b>개/)
})

test('without git the dates come from file times and say so; with nothing, no basis', () => {
  const map = graphToMap({ graph, dir: 'src', id: 'g', git: { from: 'files', date: '2026-11-28', dates: { 'a.ts': '2026-11-28' } } })
  assert.deepEqual(map.basis, { date: '2026-11-28', from: 'files' })
  assert.match(map.meta[0], /파일 시각/)
  assert.match(map.nodes.find((n) => n.title === 'a.ts').what, /\(파일 시각\)/)
  assert.equal(graphToMap({ graph, dir: 'src', id: 'g' }).basis, undefined)
})
