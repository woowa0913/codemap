// Edge cases for folded-folder pill labels (folderLabel + the duplicate-title loop in graphToMap).
// Kept in a subfolder so `npm test` (tests/*.test.mjs) is not affected. Run with `npm run test:labels`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { folderLabel, graphToMap } from '../../lib/graph-map.mjs'

// 61 filler files push the map over 60 pills, so folders two levels deep get folded into one pill each.
function bigMap(extra) {
  const filler = Array.from({ length: 61 }, (_, i) => ({ rel: `lib/core/x${i}.ts`, lines: 5 }))
  const files = [...extra, ...filler]
  return graphToMap({ graph: { files, links: [], outside: [] }, dir: 'src', id: 'edge' })
}
const folder = (dir, n) => Array.from({ length: n }, (_, i) => ({ rel: `${dir}/f${i}.ts`, lines: 5 }))
const titles = (map) => map.nodes.map((n) => n.title)

test('① plain names: `components/ (5)`, and two folders with the same name are told apart', () => {
  const map = bigMap([...folder('web/components', 5), ...folder('mobile/components', 5), ...folder('web/utils', 3)])
  const t = titles(map)
  assert.ok(t.includes('utils/ (3)'), 'a unique folder keeps its short label')
  assert.ok(t.includes('web/components/ (5)'), `got ${t.filter((x) => x.includes('components')).join(' | ')}`)
  assert.ok(t.includes('mobile/components/ (5)'))
  assert.equal(new Set(t).size, t.length, 'no two pills may share a title')
})

test('② names that already contain parentheses do not get a second pair', () => {
  assert.equal(folderLabel('(marketing)', 5), '(marketing)/ · 5') // Next.js route group
  assert.equal(folderLabel('api (v2)', 5), 'api (v2)/ · 5')
  assert.equal(folderLabel('components', 5), 'components/ (5)', 'plain names keep the usual form')
  assert.ok(titles(bigMap(folder('app/(marketing)', 4))).includes('(marketing)/ · 4'), 'same rule on a real map')
})

test('③ empty or missing values never print "undefined" or a bare "/"', () => {
  assert.equal(folderLabel('', 5), './ (5)', 'empty name = the folder itself (directly under the root)')
  assert.equal(folderLabel(undefined, 5), './ (5)', 'missing name')
  assert.equal(folderLabel('src', undefined), 'src/', 'missing count: show the folder only')
})
