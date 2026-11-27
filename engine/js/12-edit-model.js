// ---- 12 edit-model: 코드지도 편집(톱니바퀴)의 데이터 쪽: 되돌리기, 저장, 경로로 글 읽고 쓰기, 칸을 옮길 때 선 끝 따라가기 ----
var editMode = false
const editHistory = []
function editCommit() {
  editHistory.push(JSON.stringify(DATA))
  if (editHistory.length > 60) editHistory.shift()
}
// put a snapshot back without replacing the arrays every other file holds on to
function replaceData(json) {
  const d = JSON.parse(json)
  for (const k of ['lanes', 'nodes', 'edges', 'steps', 'groups', 'decisions']) {
    if (!d[k] && !DATA[k]) continue
    DATA[k] ??= []
    DATA[k].splice(0, DATA[k].length, ...(d[k] ?? []))
  }
}
const saveMap = () => store.set('map', JSON.stringify(DATA))

// "nodes.3.lines.1" → the value at that place in DATA (a card line may be { t, strong })
const getPath = (path) => path.split('.').reduce((o, k) => o?.[k], DATA)
function setPath(path, value) {
  const keys = path.split('.')
  const last = keys.pop()
  const o = keys.reduce((x, k) => x[k], DATA)
  if (o[last] && typeof o[last] === 'object') o[last].t = value
  else o[last] = value
}

// ---- 선 끝 따라가기 ----
// Edges are orthogonal SVG paths (M/H/V/L). When a card moves or changes size, any edge end that sat on it is
// moved with it, and the next corner is adjusted so the line stays made of straight horizontal/vertical runs.
function parsePath(d) {
  const pts = []
  let x = 0
  let y = 0
  for (const [, cmd, a, b] of d.matchAll(/([MLHV])\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+))?/g)) {
    if (cmd === 'H') x = +a
    else if (cmd === 'V') y = +a
    else { x = +a; y = +b }
    pts.push([x, y])
  }
  return pts
}
function toPath(pts) {
  const r = (v) => Math.round(v * 10) / 10
  return pts.map(([x, y], i) => {
    if (!i) return `M${r(x)} ${r(y)}`
    const [px, py] = pts[i - 1]
    if (Math.abs(py - y) < 0.05) return `H${r(x)}`
    if (Math.abs(px - x) < 0.05) return `V${r(y)}`
    return `L${r(x)} ${r(y)}`
  }).join(' ')
}
const inBox = ([x, y], b, m = 8) => x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m
// a point near a side keeps its distance to that side; one in between keeps its relative place
function remapAxis(v, o0, olen, n0, nlen) {
  if (Math.abs(v - o0) < 8) return n0 + (v - o0)
  if (Math.abs(v - (o0 + olen)) < 8) return n0 + nlen + (v - o0 - olen)
  return n0 + ((v - o0) * nlen) / (olen || 1)
}
function moveEnd(pts, idx, np) {
  const ni = idx === 0 ? 1 : pts.length - 2
  const [px, py] = pts[idx]
  const q = pts[ni]
  const horiz = Math.abs(py - q[1]) < 0.5
  const vert = Math.abs(px - q[0]) < 0.5
  pts[idx] = np
  if (pts.length === 2) {
    const [a, b] = pts
    if (horiz && Math.abs(a[1] - b[1]) >= 0.5) { const mx = (a[0] + b[0]) / 2; pts.splice(1, 0, [mx, a[1]], [mx, b[1]]) }
    else if (vert && Math.abs(a[0] - b[0]) >= 0.5) { const my = (a[1] + b[1]) / 2; pts.splice(1, 0, [a[0], my], [b[0], my]) }
  } else if (horiz) q[1] = np[1]
  else if (vert) q[0] = np[0]
}
function remapEdges(o, n) {
  for (const e of EDGES) {
    const pts = parsePath(e.d)
    if (pts.length < 2) continue
    let changed = false
    for (const end of ['start', 'end']) {
      const idx = end === 'start' ? 0 : pts.length - 1
      if (!inBox(pts[idx], o)) continue
      moveEnd(pts, idx, [remapAxis(pts[idx][0], o.x, o.w, n.x, n.w), remapAxis(pts[idx][1], o.y, o.h, n.y, n.h)])
      changed = true
    }
    if (changed) e.d = toPath(pts)
  }
}

// the box a card really takes on screen (it may be taller than n.h when its text needs room)
function nodeBox(n) {
  const card = nodeEls[n.id]?.querySelector('.card')
  return { x: n.x, y: n.y, w: nodeW(n), h: card ? Number(card.getAttribute('height')) : n.h }
}
// what can be picked in 편집, by data-item path
function itemBox(path) {
  const [kind, i] = path.split('.')
  const o = DATA[kind]?.[i]
  if (!o) return null
  if (kind === 'nodes') return nodeBox(o)
  if (kind === 'groups') return { x: o.x, y: o.y, w: o.w, h: o.h }
  if (kind === 'decisions') return { x: o.cx - o.r, y: o.cy - o.r, w: o.r * 2, h: o.r * 2 }
  const chip = content.querySelector(`[data-item="${path}"] .chip-bg`)
  if (!chip) return null
  const b = chip.getBBox()
  return { x: b.x, y: b.y, w: b.width, h: b.height }
}
