// 지도 데이터(JSON) + 엔진(engine/) → HTML 한 장. 외부 패키지 없이 Node만으로 돈다.
import fs from 'node:fs'
import path from 'node:path'

const TINTS = ['violet', 'blue', 'green', 'orange', 'pink']
const REVIEW = ['risk', 'fix', 'speed'] // 오류 위험 / 고치면 좋음 / 더 빠르게

/** Engine icon names, read from the ICONS block in 01-core.js so the list never drifts from the engine. */
export function engineIconNames(coreSource) {
  const block = coreSource.slice(coreSource.indexOf('const ICONS = {'), coreSource.indexOf('...(DATA.icons'))
  return [...block.matchAll(/^\s+(\w+): '/gm)].map((m) => m[1])
}

/** Problems in a map file, in plain Korean. Empty array = good to build. */
export function validateMap(data, iconNames = []) {
  const out = []
  const need = (ok, msg) => { if (!ok) out.push(msg) }
  need(typeof data?.id === 'string' && /^[a-z0-9-]+$/.test(data.id), 'id는 영어 소문자·숫자·- 로 된 글자여야 해요')
  need(typeof data?.title === 'string' && data.title.trim(), 'title(제목)이 없어요')
  need(data?.view?.w > 0 && data?.view?.h > 0, 'view.w / view.h(그림 크기)가 없어요')
  for (const k of ['lanes', 'nodes', 'edges', 'steps']) need(Array.isArray(data?.[k]), `${k} 목록이 없어요`)
  if (out.length) return out

  const icons = new Set([...iconNames, ...Object.keys(data.icons ?? {})])
  const ids = new Set()
  data.nodes.forEach((n, i) => {
    const at = `칸 ${n.id ?? `#${i}`}`
    need(typeof n.id === 'string' && n.id, `칸 #${i}: id가 없어요`)
    need(!ids.has(n.id), `${at}: id가 겹쳐요`)
    ids.add(n.id)
    need(Number.isInteger(n.lane) && data.lanes[n.lane], `${at}: lane ${n.lane}번 가로 줄이 없어요`)
    need(icons.has(n.icon), `${at}: 아이콘 "${n.icon}"이 없어요`)
    need(TINTS.includes(n.tint), `${at}: tint는 ${TINTS.join('/')} 중 하나여야 해요`)
    need([n.x, n.y, n.h].every(Number.isFinite), `${at}: x, y, h 숫자가 필요해요`)
    need(Array.isArray(n.lines) && Array.isArray(n.parts) && Array.isArray(n.notes) && typeof n.what === 'string', `${at}: lines·what·parts·notes가 필요해요`)
    if ((n.pending || n.guess) && !n.mono) out.push(`${at}: 준비 중/추정 꼬리표는 mono 줄이 있어야 보여요`)
    if (n.review !== undefined) need(Array.isArray(n.review) && n.review.every((r) => REVIEW.includes(r?.type) && typeof r.text === 'string' && r.text.trim()), `${at}: review는 [{ type: ${REVIEW.join('/')}, text }] 목록이어야 해요`)
    if (n.drill !== undefined) need(typeof n.drill === 'string' && n.drill.trim(), `${at}: drill은 들어갈 지도 id나 파일 경로(글자)여야 해요`)
  })
  data.edges.forEach((e, i) => {
    need(typeof e.d === 'string' && /^M/.test(e.d), `선 #${i}: d(SVG 경로)가 M으로 시작해야 해요`)
    need(Number.isInteger(e.step) && e.step >= 1 && e.step <= 6, `선 #${i}: step 색은 1~6이에요`)
    if (e.label) need(Number.isFinite(e.lx) && Number.isFinite(e.ly), `선 #${i}: 꼬리표 "${e.label}"에 lx, ly가 필요해요`)
  })
  const extras = new Set([...(data.groups ?? []), ...(data.decisions ?? [])].map((g) => g.id))
  data.steps.forEach((s, i) => {
    const at = `단계 ${s.n ?? i + 1}`
    need(Number.isInteger(s.n) && s.n >= 1 && s.n <= 6, `${at}: n은 1~6이에요`)
    need(Array.isArray(s.nodes) && s.nodes.length, `${at}: nodes가 비었어요`)
    for (const id of s.nodes ?? []) need(ids.has(id), `${at}: 없는 칸 "${id}"`)
    for (const k of s.edges ?? []) need(Number.isInteger(k) && data.edges[k], `${at}: 없는 선 #${k}`)
    for (const id of s.extra ?? []) need(extras.has(id), `${at}: 없는 묶음/갈림 "${id}"`)
  })
  if (data.start) need(ids.has(data.start), `start 칸 "${data.start}"이 없어요`)
  if (data.basis !== undefined) {
    need(/^\d{4}-\d{2}-\d{2}$/.test(data.basis?.date ?? ''), 'basis.date(기준일)는 2026-11-28 같은 모양이어야 해요')
    if (data.basis?.commit !== undefined) need(/^[0-9a-f]{4,40}$/.test(data.basis.commit), 'basis.commit은 커밋 번호(영어 소문자·숫자)여야 해요')
  }
  return out
}

/** 막지는 않지만 알려 줄 것: 기준일이 없으면 보는 사람이 지도가 얼마나 낡았는지 모른다 (화면의 "N일 전 기준"). */
export function basisWarnings(data) {
  if (!data.basis?.date) return ['basis(기준일·커밋)가 없어요. 넣어 두면 화면에 "며칠 전 기준"과 커밋이 정확히 나와요. 예: "basis": { "date": "2026-11-28", "commit": "b5cfd9a" }']
  if (!data.basis.commit && data.basis.from !== 'files') return ['basis.commit이 없어요. git 저장소라면 기준 커밋도 적어 주세요.']
  return []
}

/** JSON safe inside <script>: no "</script>", no line separators that break older parsers. */
export const jsonForScript = (data) =>
  JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')

const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/** engine/js/*.js in file-name order, wrapped so nothing leaks onto window. */
export function readEngine(engineDir) {
  const dir = path.join(engineDir, 'js')
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort()
  const body = files.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n')
  // the same overlap check the skill runs, built in so 코드지도 편집 can show "겹침 N곳" while you move things
  const check = fs.readFileSync(path.join(engineDir, '..', 'checks', 'layout-check.js'), 'utf8').trim()
  return { files, js: `;(() => {\nconst layoutCheck = () =>\n${check}\n${body}\n})()` }
}

/** engine/css/*.css in file-name order. */
export function readCss(engineDir) {
  const dir = path.join(engineDir, 'css')
  return fs.readdirSync(dir).filter((f) => f.endsWith('.css')).sort().map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n')
}

/** engine/favicon.svg as a data: URL, so the single file still needs nothing next to it. */
export function faviconUrl(svg) {
  return `data:image/svg+xml,${encodeURIComponent(svg.trim()).replace(/%20/g, ' ').replace(/%3D/g, '=').replace(/%3A/g, ':').replace(/%2F/g, '/').replace(/%22/g, "'")}`
}

/** Fill the template. Function replacers so "$&" etc. in the data are kept as plain text. */
export function buildHtml({ template, css, js, data, favicon = '' }) {
  return template
    .replace('{{FAVICON}}', () => escapeHtml(favicon))
    .replace('{{TITLE}}', () => escapeHtml(data.title))
    .replace('/*{{CSS}}*/', () => css)
    .replace('{{DATA}}', () => jsonForScript(data))
    .replace('{{ENGINE}}', () => js)
}
