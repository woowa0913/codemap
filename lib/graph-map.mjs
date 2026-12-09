// 파일 그래프 3/3: 뽑은 그래프 → 코드지도 지도 JSON (kind: "graph"). 엔진은 이것을 다른 지도와 똑같이 그린다.
// 파일 60개가 넘으면 하위 폴더를 알약 하나로 접는다. 바깥(폴더 밖 파일·외부 패키지)은 많이 쓰는 8개만 따로, 나머지는 하나로.
import { placeGraph, edgePath, layers, G } from './graph-layout.mjs'

const MAX_PILLS = 60
const MAX_OUTSIDE = 8
const BIG_LINES = 300 // 이보다 길면 "나누면 좋은 큰 파일"
const LIBRARY_DIR = /^(lib|libs|utils?|helpers?|components?|hooks?|services?|shared|common)$/ // 아무도 안 쓰면 이상한 폴더
const MAX_LANES = 5 // + 바깥 줄 = 6 (단계 색이 6가지)
const LANE_LOOK = [['a', 'violet'], ['b', 'blue'], ['c', 'green']]
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
const code = (s) => `<code>${String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])}</code>`
const textW = (s) => [...s].reduce((w, ch) => w + (ch.charCodeAt(0) < 128 ? 7.4 : 12.5), 0)
const pillW = (s, dot) => Math.max(84, Math.ceil(textW(s) + 30 + (dot ? 14 : 0)))
const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
/** Label of a folded-folder pill: `components/ (5)`. 이름에 이미 괄호가 있으면((marketing)) 수를 `· 5`로 붙이고, 이름이 비면 `./`, 수가 없으면 뺀다. */
export function folderLabel(name, count) {
  const dir = name ? `${name}/` : './'
  if (!Number.isInteger(count) || count < 1) return dir
  return /[()]/.test(dir) ? `${dir} · ${count}` : `${dir} (${count})`
}

/** file path → the pill it belongs to. depth 0 = every file its own pill. */
function unitOf(rel, depth) {
  const parts = rel.split('/')
  return depth && parts.length > depth ? `${parts.slice(0, depth).join('/')}/` : rel
}

export function graphToMap({ graph, dir, id, title, crumb, git = {} }) {
  const { files, links, outside } = graph
  let depth = 0
  for (const d of [2, 1]) if (new Set(files.map((f) => unitOf(f.rel, depth))).size > MAX_PILLS) depth = d
  const unitKey = files.map((f) => unitOf(f.rel, depth))
  const uncommitted = new Set(git.changed ?? [])
  const sinceSet = new Set(git.sinceChanged ?? [])
  const changed = new Set([...uncommitted, ...sinceSet])
  const dates = git.dates ?? {}
  // internal pills
  const units = new Map()
  files.forEach((f, i) => {
    const k = unitKey[i]
    const u = units.get(k) ?? { key: k, files: [], lines: 0, changed: false, uncommitted: false, since: false, date: '' }
    u.files.push(f.rel)
    u.lines += f.lines
    u.changed ||= changed.has(f.rel)
    u.uncommitted ||= uncommitted.has(f.rel)
    u.since ||= sinceSet.has(f.rel)
    if ((dates[f.rel] ?? '') > u.date) u.date = dates[f.rel]
    units.set(k, u)
  })
  // folder rows: first folder name; the biggest MAX_LANES-1 keep their own row, the rest share "그 밖"
  const top = (k) => (k.includes('/') ? `${k.split('/')[0]}/` : '(바로 안)')
  const bySize = [...new Set([...units.keys()].map(top))].map((t) => [t, [...units.keys()].filter((k) => top(k) === t).length]).sort((a, b) => b[1] - a[1])
  const keep = bySize.length > MAX_LANES ? bySize.slice(0, MAX_LANES - 1).map((x) => x[0]) : bySize.map((x) => x[0])
  const laneNames = [...keep.filter((t) => t === '(바로 안)'), ...keep.filter((t) => t !== '(바로 안)').sort()]
  if (bySize.length > MAX_LANES) laneNames.push('그 밖/')
  const laneOf = (k) => (laneNames.includes(top(k)) ? laneNames.indexOf(top(k)) : laneNames.length - 1)
  const pills = [...units.values()].map((u) => ({ ...u, title: u.key.endsWith('/') ? folderLabel(u.key.split('/').at(-2), u.files.length) : u.key.split('/').at(-1), lane: laneOf(u.key), folded: u.key.endsWith('/') }))
  // route.ts·page.tsx처럼 이름이 겹치면 겹치지 않을 때까지 앞 폴더를 붙인다 (works/route.ts)
  for (let k = 2; k < 8; k++) {
    const seen = new Map()
    for (const p of pills) seen.set(p.title, (seen.get(p.title) ?? 0) + 1)
    const dup = pills.filter((p) => seen.get(p.title) > 1)
    if (!dup.length) break
    for (const p of dup) p.title = p.folded ? folderLabel(p.key.split('/').slice(-k - 1, -1).join('/'), p.files.length) : p.key.split('/').slice(-k).join('/')
  }
  const at = new Map(pills.map((p, i) => [p.key, i]))
  const linkSet = new Set()
  for (const [a, b] of links) { const ua = at.get(unitKey[a]); const ub = at.get(unitKey[b]); if (ua !== ub) linkSet.add(`${ua}>${ub}`) }
  // outside pills
  const counts = new Map()
  for (const [, label] of outside) counts.set(label, (counts.get(label) ?? 0) + 1)
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const named = new Set(ranked.slice(0, MAX_OUTSIDE).map((x) => x[0]))
  const rest = ranked.length - named.size
  const outLane = outside.length ? laneNames.length : -1
  const outLabel = (l) => (named.has(l) ? l : `그 밖 ${rest}개`)
  for (const l of new Set(outside.map(([, l]) => outLabel(l)))) {
    at.set(`out:${l}`, pills.length)
    pills.push({ key: `out:${l}`, title: l, lane: outLane, outside: true, files: [], lines: 0, changed: false, folded: l.startsWith('그 밖') })
  }
  for (const [f, l] of outside) linkSet.add(`${at.get(unitKey[f])}>${at.get(`out:${outLabel(l)}`)}`)
  const ln = [...linkSet].map((s) => s.split('>').map(Number))
  const laneCount = laneNames.length + (outLane >= 0 ? 1 : 0)
  // 자동 점검 (코드에서 센 사실만): 고리, 큰 파일, 많은 파일이 기대는 파일, 안 쓰일 수도 있는 파일
  const cyc = layers(pills.length, ln).inCycle
  const internal = pills.filter((p) => !p.outside).length
  const reach = (i) => { const seen = new Set(); const q = [i]; while (q.length) { const c = q.shift(); for (const [a, b] of ln) if (b === c && a !== i && !seen.has(a)) { seen.add(a); q.push(a) } } return seen.size }
  pills.forEach((p, i) => {
    const r = []
    if (cyc[i]) r.push({ type: 'risk', by: 'auto', text: '서로 불러 쓰는 고리 안에 있어요. 한쪽을 고치면 다른 쪽도 같이 깨지기 쉬워요.' })
    const dep = p.outside ? 0 : reach(i)
    if (!p.outside && internal >= 6 && dep >= Math.max(4, Math.ceil(internal * 0.3))) r.push({ type: 'risk', by: 'auto', text: `${dep}개 파일이 (건너서라도) 기대는 파일이에요. 고칠 때 영향이 커서 테스트를 꼭 돌려 보세요.` })
    if (!p.outside && !p.folded && p.lines > BIG_LINES) r.push({ type: 'fix', by: 'auto', text: `${p.lines.toLocaleString()}줄짜리 큰 파일이에요. 하는 일별로 나누면 읽고 고치기 쉬워져요.` })
    const folder = p.key.split('/').at(-2) ?? ''
    if (!p.outside && !p.folded && !ln.some(([, b]) => b === i) && LIBRARY_DIR.test(folder) && !/(\.|_)(test|spec)\.|^test_/.test(p.title)) r.push({ type: 'fix', by: 'auto', text: `${folder}/ 안인데 이 폴더에서 불러 쓰는 곳이 없어요. 안 쓰는 파일이면 지워도 되는지 확인해 보세요.` })
    p.review = r
    p.w = pillW(p.title, p.changed) + (r.length ? 18 : 0)
  })
  const laneLabels = [...laneNames, ...(outLane >= 0 ? ['바깥'] : [])].map((n) => short(n, 15))
  const pos = placeGraph(pills, ln, laneCount, outLane)
  const nid = (i) => `f${i}`
  const nodes = pills.map((p, i) => {
    const uses = ln.filter(([a]) => a === i).map(([, b]) => pills[b])
    const usedBy = ln.filter(([, b]) => b === i).map(([a]) => pills[a])
    const where = p.outside ? (p.title.includes('/') || p.title.startsWith('그 밖') ? '폴더 밖' : '외부 패키지') : p.folded ? '접은 폴더' : dir
    const notes = []
    if (p.since) notes.push(`${code(git.since)} 이후 바뀐 파일${p.folded ? '이 들어 있어요' : '이에요'}.`)
    if (p.uncommitted) notes.push('마지막 커밋 뒤에 고친 파일이 있어요 (아직 커밋 안 함).')
    if (!p.outside && !usedBy.length) notes.push('입구 파일: 이 폴더 안에서는 아무도 불러 쓰지 않아요. 페이지·API 진입점이거나 안 쓰는 파일일 수 있어요.')
    if (p.folded && !p.outside) notes.push(`파일이 많아 폴더 하나로 접었어요: ${p.files.slice(0, 6).map(code).join(', ')}${p.files.length > 6 ? ' …' : ''}`)
    notes.push('코드에서 자동으로 뽑은 정보예요. 코드로 만든 경로의 동적 불러오기는 빠질 수 있어요.')
    return {
      id: nid(i), file: true, x: Math.round(pos.x[i]), y: Math.round(pos.y[i]), w: p.w, h: G.pillH, lane: p.lane,
      icon: 'folder', tint: p.outside ? 'orange' : LANE_LOOK[p.lane % 3][1], title: p.title, lines: [],
      what: p.outside ? `${where} ${code(p.title)}` : `${code(p.folded ? p.key : `${dir === '.' ? '' : `${dir}/`}${p.key}`)} · ${p.lines.toLocaleString()}줄${p.folded ? ` · 파일 ${p.files.length}개` : ''}${p.date ? ` · ${p.folded ? '가장 최근 수정' : '마지막 수정'} ${p.date}${git.from === 'files' ? ' (파일 시각)' : ''}` : ''}`,
      parts: [...uses.map((u) => `불러 씀 → ${code(u.title)}`), ...usedBy.map((u) => `나를 씀 ← ${code(u.title)}`)].concat(uses.length + usedBy.length ? [] : ['다른 파일과 연결이 없어요']),
      notes, ...(p.outside ? { outside: true } : {}), ...(p.changed ? { changed: true, changeNote: [p.since && `${git.since} 이후 바뀜`, p.uncommitted && '아직 커밋 안 한 변경'].filter(Boolean).join(' + ') } : {}), ...(p.review.length ? { review: p.review } : {}), ...(pos.inCycle[i] ? { cycle: true } : {}), ...(p.folded ? { folded: true } : {}),
    }
  })
  const edges = ln.map(([a, b]) => {
    const cycle = pos.inCycle[a] && pos.inCycle[b] && pos.layer[a] === pos.layer[b]
    return { d: edgePath(nodes[a], nodes[b], pills[b].outside ? 'down' : pos.layer[b] > pos.layer[a] ? 'forward' : 'loop'), step: cycle ? 6 : 1, thin: true, from: nid(a), to: nid(b), ...(cycle ? { cycle: true } : {}) }
  })
  const lanes = laneLabels.map((name, i) => {
    const [k, tint] = i === outLane ? [null, 'orange'] : LANE_LOOK[i % 3]
    return { y: pos.laneY[i], h: pos.laneH[i], name, fill: k ? `var(--lane-${k})` : 'var(--bg)', ink: k ? `var(--lane-${k}-ink)` : 'var(--warn-ink)', tint: `var(--tint-${tint})` }
  })
  const steps = lanes.map((l, i) => {
    const mine = nodes.filter((n) => n.lane === i).map((n) => n.id)
    const own = new Set(mine)
    return { n: i + 1, title: i === outLane ? '바깥에서 가져다 씀' : `${laneNames[i]} 파일`, cap: i === outLane ? '폴더 밖 파일과 외부 패키지' : `알약 ${mine.length}개와 거기서 나가는 선`, nodes: mine, edges: edges.flatMap((e, k) => (own.has(e.from) || (i === outLane && own.has(e.to)) ? [k] : [])) }
  }).filter((s) => s.nodes.length).slice(0, 6)
  const isEntry = (n) => !n.outside && !edges.some((e) => e.to === n.id)
  const isTest = (n) => /(\.|_)(test|spec)\.|^test_/.test(n.title) // 테스트 파일보다 실제 입구 파일을 먼저 보여 준다
  const entry = nodes.find((n) => isEntry(n) && !isTest(n)) ?? nodes.find(isEntry) ?? nodes[0]
  const base = dir === '.' ? '이 폴더' : dir
  return {
    id, kind: 'graph', title: title ?? `${base} 파일 그래프`, crumb: crumb ?? `${base.split('/').at(-1)} 파일`,
    lede: `${base} 안의 파일이 서로 어떻게 불러 쓰는지 코드에서 자동으로 뽑은 그림입니다. 파일에 마우스를 올리거나 눌러 보세요.`,
    meta: [git.commit ? `기준 <b>${git.date}</b> · 커밋 <b>${git.commit}</b>` : git.date ? `기준 <b>${git.date}</b> · 파일 시각 (git 없음)` : '기준: 정보 없음', `파일 <b>${files.length}</b>개 · 연결 <b>${ln.length}</b>개${git.since ? ` · <b>${esc(git.since)}</b> 이후 바뀜 <b>${files.filter((f) => sinceSet.has(f.rel)).length}</b>개` : ''}`],
    ...(git.date ? { basis: { date: git.date, ...(git.commit ? { commit: git.commit } : { from: 'files' }) } } : {}),
    badge: depth ? `파일이 많아 하위 폴더를 접었어요` : undefined,
    hint: `파란 선 = 고른 파일이 불러 쓰는 것 · 주황 선 = 고른 파일을 불러 쓰는 것 · 빨간 선 = 서로 불러 씀 · 주황 점 = ${git.since ? `${esc(git.since)} 이후 바뀐 파일·` : ''}커밋 안 한 변경 · 코드에서 자동으로 뽑음(동적 불러오기는 빠질 수 있음)`,
    heads: ['파일', '연결', '알아둘 점'], laneLabels: 'top',
    ...(changed.size ? { changedKey: git.since ? `${git.since} 이후 바뀐 파일${uncommitted.size ? '·아직 커밋 안 한 변경' : ''}` : '아직 커밋 안 한 변경' } : {}),
    storageKey: `codemap:${id}`, fileName: `${short(base.replace(/\//g, '_'), 40)}_파일그래프`, start: entry?.id,
    view: { w: Math.ceil(pos.width), h: Math.ceil(pos.height) }, lanes, nodes, edges, steps,
  }
}
