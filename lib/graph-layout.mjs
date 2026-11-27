// 파일 그래프 2/3: 자리 잡기. 브라우저가 계산하지 않도록 빌드 전에 좌표를 정한다(열 때 가볍게).
// 왼쪽 → 오른쪽으로 층(입구 파일 → 바닥 파일), 위 → 아래로 폴더 줄. 같은 칸 안 순서는 이웃 평균으로 몇 번 다듬어 선 엇갈림을 줄인다.

/** Strongly connected groups (Tarjan). Returns comp[i] = group number; groups with 2+ members are cycles. */
export function sccs(n, links) {
  const adj = Array.from({ length: n }, () => [])
  for (const [a, b] of links) adj[a].push(b)
  const comp = Array(n).fill(-1)
  const low = Array(n).fill(0)
  const num = Array(n).fill(-1)
  const stack = []
  const on = Array(n).fill(false)
  let counter = 0
  let groups = 0
  const visit = (v) => {
    num[v] = low[v] = counter++
    stack.push(v)
    on[v] = true
    for (const w of adj[v]) {
      if (num[w] < 0) { visit(w); low[v] = Math.min(low[v], low[w]) } else if (on[w]) low[v] = Math.min(low[v], num[w])
    }
    if (low[v] === num[v]) {
      let w
      do { w = stack.pop(); on[w] = false; comp[w] = groups } while (w !== v)
      groups++
    }
  }
  for (let v = 0; v < n; v++) if (num[v] < 0) visit(v)
  return comp
}

/** layer[i]: longest path from an entry file. Files in one cycle share a layer. */
export function layers(n, links) {
  const comp = sccs(n, links)
  const k = Math.max(-1, ...comp) + 1
  const out = Array.from({ length: k }, () => new Set())
  const indeg = Array(k).fill(0)
  for (const [a, b] of links) if (comp[a] !== comp[b] && !out[comp[a]].has(comp[b])) { out[comp[a]].add(comp[b]); indeg[comp[b]]++ }
  const depth = Array(k).fill(0)
  const queue = indeg.flatMap((d, c) => (d ? [] : [c]))
  while (queue.length) {
    const c = queue.shift()
    for (const d of out[c]) { depth[d] = Math.max(depth[d], depth[c] + 1); if (--indeg[d] === 0) queue.push(d) }
  }
  const size = Array(k).fill(0)
  comp.forEach((c) => size[c]++)
  return { layer: comp.map((c) => depth[c]), comp, inCycle: comp.map((c) => size[c] > 1) }
}

// 줄 이름은 왼쪽 150px 안에 가로로 쓴다(세로 글자 칸 없이, 이름 줄을 따로 두지 않아 낮게)
export const G = { left: 150, gapX: 64, rowH: 42, pillH: 30, padTop: 14, padBottom: 14, right: 32, targetW: 1290 }

/**
 * nodes: [{ w, lane }] (lane = row band index), links: [[a, b]].
 * flowLane: this row band (바깥) is laid out left to right with wrapping instead of in columns.
 * Columns spread out to fill G.targetW so the map uses the whole box instead of leaving the right side empty.
 * Returns { x[], y[], laneY[], laneH[], width, height, layer[], inCycle[] }.
 */
export function placeGraph(nodes, links, laneCount, flowLane = -1) {
  const { layer, inCycle } = layers(nodes.length, links)
  const inFlow = (i) => nodes[i].lane === flowLane
  const hasFlow = nodes.some((_, i) => inFlow(i))
  const L = Math.max(0, ...layer.filter((_, i) => !inFlow(i))) + 1
  const colW = Array(L).fill(0)
  nodes.forEach((nd, i) => { if (!inFlow(i)) colW[layer[i]] = Math.max(colW[layer[i]], nd.w) })
  // 바깥 칸 자리 (파일 열 오른쪽): 알약이 실제로 차지하는 만큼, 많아도 520px에서 줄을 바꾼다
  const flowW = hasFlow ? Math.min(520, nodes.reduce((s, nd, i) => s + (inFlow(i) ? nd.w + 20 : 0), -20)) : 0
  const colsW = colW.reduce((s, w) => s + w, 0)
  // 파일 열만으로도 넓으면(단계가 깊은 폴더): 바깥 칸은 맨 아래 줄 왼쪽부터, 열 간격은 40px로 좁혀 글자가 너무 작아지지 않게
  const wide = colsW + (L - 1) * G.gapX + G.left + G.right + (hasFlow ? flowW + G.gapX : 0) > G.targetW
  const flowRight = hasFlow && !wide
  const used = colsW + (flowRight ? flowW : 0)
  const gaps = L - 1 + (flowRight ? 1 : 0)
  const gapX = wide ? 40 : gaps ? Math.min(220, Math.max(G.gapX, (G.targetW - G.left - G.right - used) / gaps)) : G.gapX
  const colX = []
  colW.reduce((x, w, i) => { colX[i] = x; return x + w + gapX }, G.left)
  const cells = Array.from({ length: laneCount }, () => Array.from({ length: L }, () => []))
  nodes.forEach((nd, i) => { if (!inFlow(i)) cells[nd.lane][layer[i]].push(i) })
  const colsRight = (colX[L - 1] ?? G.left) + (colW[L - 1] ?? 0)
  // 바깥 줄: 파일 열들의 오른쪽 아래에 가로로 흘려 놓는다(선이 파일 알약을 가로지르지 않게). 넘치면 다음 줄
  const fx0 = flowRight ? colsRight + gapX : G.left
  const width = Math.max(G.targetW, (flowRight ? fx0 + flowW : colsRight) + G.right)
  const flowRow = new Map()
  const flowX = new Map()
  let fx = fx0
  let frow = 0
  nodes.forEach((nd, i) => {
    if (!inFlow(i)) return
    if (fx > fx0 && fx + nd.w > width - G.right) { fx = fx0; frow++ }
    flowRow.set(i, frow)
    flowX.set(i, fx)
    fx += nd.w + 20
  })
  const rows = cells.map((row, ln) => (ln === flowLane ? frow + 1 : Math.max(1, ...row.map((c) => c.length))))
  const laneH = rows.map((n) => G.padTop + n * G.rowH - (G.rowH - G.pillH) + G.padBottom)
  const laneY = []
  laneH.reduce((y, h, i) => { laneY[i] = y; return y + h }, 0)
  const y = Array(nodes.length).fill(0)
  const place = () => cells.forEach((row, ln) => row.forEach((cell) => {
    const top = laneY[ln] + G.padTop + ((rows[ln] - cell.length) * G.rowH) / 2 // 가장 긴 칸에 맞춰 세로 가운데
    cell.forEach((i, k) => { y[i] = top + k * G.rowH })
  }))
  for (const [i, row] of flowRow) y[i] = laneY[flowLane] + G.padTop + row * G.rowH
  place()
  const preds = nodes.map(() => [])
  const succs = nodes.map(() => [])
  for (const [a, b] of links) { preds[b].push(a); succs[a].push(b) }
  const avg = (list, fallback) => (list.length ? list.reduce((s, j) => s + y[j], 0) / list.length : fallback)
  for (let pass = 0; pass < 4; pass++) {
    const near = pass % 2 ? succs : preds // left-to-right, then right-to-left
    for (const row of cells) for (const cell of row) cell.sort((a, b) => avg(near[a], y[a]) - avg(near[b], y[b]))
    place()
  }
  const x = nodes.map((nd, i) => (inFlow(i) ? flowX.get(i) : colX[layer[i]] + (colW[layer[i]] - nd.w) / 2))
  return { x, y, laneY, laneH, width, height: laneY.at(-1) + laneH.at(-1), layer, inCycle }
}

/** Curved line between two pills (ends 2px short so the arrowhead does not sit on the pill). forward = right side → left side; down = into the top of a 바깥 pill; else loops around the right side. */
export function edgePath(a, b, kind) {
  const ay = a.y + a.h / 2
  const by = b.y + b.h / 2
  if (kind === 'down') {
    const x1 = a.x + a.w
    const bx = b.x + b.w / 2
    return `M${r(x1)} ${r(ay)} C${r(x1 + 40)} ${r(ay)} ${r(bx)} ${r(b.y - 60)} ${r(bx)} ${r(b.y - 2)}`
  }
  if (kind === 'forward') {
    const x1 = a.x + a.w
    const dx = Math.max(28, (b.x - x1) / 2)
    return `M${r(x1)} ${r(ay)} C${r(x1 + dx)} ${r(ay)} ${r(b.x - dx)} ${r(by)} ${r(b.x - 2)} ${r(by)}`
  }
  const x1 = a.x + a.w
  const x2 = b.x + b.w
  const out = Math.max(x1, x2) + (ay < by ? 30 : 54) // A→B and B→A take different loops
  return `M${r(x1)} ${r(ay)} C${r(out)} ${r(ay)} ${r(out)} ${r(by)} ${r(x2 + 2)} ${r(by)}`
}
const r = (v) => Math.round(v * 10) / 10
