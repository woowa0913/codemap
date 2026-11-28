// 눌러서 들어가기: 맨 위 지도에서 칸의 drill을 따라가며 모든 단계 지도를 모은다.
// drill 값은 "api"(같은 폴더의 api.json) 또는 "detail/api.json"처럼 그 지도 파일 기준 경로.
// 결과: 단계가 하나면 그 지도 그대로, 여럿이면 { root, levels: { id: 지도 }, parents: { id: { parent, node } } }.
import fs from 'node:fs'
import path from 'node:path'
import { validateMap, basisWarnings, engineIconNames, buildHtml, readCss, readEngine, faviconUrl } from './build-lib.mjs'

export const drillFile = (fromFile, drill) =>
  path.resolve(path.dirname(fromFile), drill.endsWith('.json') ? drill : `${drill}.json`)

/** readJson(absPath) → object (tests pass a fake). Returns { ok, data, problems, files }. */
export function collectLevels(rootFile, iconNames, readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))) {
  const problems = []
  const warnings = []
  const levels = {}
  const parents = {}
  const idOfFile = new Map()
  const label = (file) => path.basename(file)
  const queue = [path.resolve(rootFile)]
  const load = (file) => {
    try { return readJson(file) } catch (error) {
      problems.push(`${label(file)}: 읽지 못했어요 (${error instanceof Error ? error.message : error})`)
      return null
    }
  }
  const rootData = load(queue[0])
  if (!rootData) return { ok: false, problems }
  const pending = [[queue[0], rootData]]
  idOfFile.set(queue[0], rootData.id)
  while (pending.length) {
    const [file, data] = pending.shift()
    const own = validateMap(data, iconNames)
    if (own.length) { problems.push(...own.map((p) => (file === queue[0] ? p : `${label(file)}: ${p}`))); continue }
    if (levels[data.id]) { problems.push(`${label(file)}: 지도 id "${data.id}"가 다른 지도와 겹쳐요`); continue }
    levels[data.id] = data
    warnings.push(...basisWarnings(data).map((w) => `${label(file)}: ${w}`))
    for (const n of data.nodes) {
      if (!n.drill) continue
      const child = drillFile(file, n.drill)
      let childId = idOfFile.get(child)
      if (!childId) {
        const childData = load(child)
        if (!childData) { problems.push(`칸 ${n.id}: 들어갈 지도 "${n.drill}"를 읽지 못했어요`); continue }
        childId = childData.id
        idOfFile.set(child, childId)
        pending.push([child, childData])
        parents[childId] ??= { parent: data.id, node: n.id }
      }
      n.drill = childId
    }
  }
  if (problems.length) return { ok: false, problems }
  const ids = Object.keys(levels)
  if (ids.length === 1) return { ok: true, data: levels[ids[0]], count: 1, warnings }
  // 맨 위 지도를 다시 가리키는 drill은 들어가기가 아니라 돌아가기라서 부모로 치지 않는다
  delete parents[rootData.id]
  return { ok: true, data: { root: rootData.id, title: rootData.title, levels, parents }, count: ids.length, warnings }
}

/** 지도 JSON(들) + 엔진 → HTML 한 장. 단계가 여럿이면 모두 한 장에 담는다. */
export function buildFile(mapPath, outPath, engineDir) {
  const icons = engineIconNames(fs.readFileSync(path.join(engineDir, 'js', '01-core.js'), 'utf8'))
  const r = collectLevels(mapPath, icons)
  if (!r.ok) return r
  const html = buildHtml({
    template: fs.readFileSync(path.join(engineDir, 'template.html'), 'utf8'),
    css: readCss(engineDir),
    js: readEngine(engineDir).js,
    favicon: faviconUrl(fs.readFileSync(path.join(engineDir, 'favicon.svg'), 'utf8')),
    data: r.data,
  })
  fs.writeFileSync(outPath, html)
  return { ok: true, outPath, bytes: Buffer.byteLength(html), levels: r.count, warnings: r.warnings }
}
