// ---- 07 anno-handles: 고른 표시의 하얀 손잡이(편집점), 옮기기, 크기 바꾸기, 둥글리기 ----
// 손잡이 이름(data-part)
//   edge:<nw|n|ne|e|se|s|sw|w>  네모 모양(흐리게·지우개·스포트라이트·도형·형광펜)의 변과 모서리
//   round:<nw|ne|se|sw>          모서리 손잡이 바로 바깥: 도형·돋보기의 모서리를 둥글게 / 각지게
//   end:0 / end:1                화살표 양 끝,  tip  말풍선이 가리키는 끝
//   scale:<r|fs|R|k>             가운데를 기준으로 키우고 줄이기 (번호 크기, 글자 크기, 렌즈 크기, 돋보기 배율)
const POS8 = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
const CORNERS = ['nw', 'ne', 'se', 'sw']
const CURSOR = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize' }
// a small rounded-corner arc as the cursor, so it is clear that dragging here rounds the corner
const ROUND_CURSOR = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22"><path d="M4 18V11a7 7 0 0 1 7-7h7" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M4 18V11a7 7 0 0 1 7-7h7" fill="none" stroke="#1b2233" stroke-width="2" stroke-linecap="round"/></svg>')}") 11 11, pointer`
const at8 = (x, y, w, h, pos) => [x + (pos.includes('w') ? 0 : pos.includes('e') ? w : w / 2), y + (pos.includes('n') ? 0 : pos.includes('s') ? h : h / 2)]
const outward = (pos) => [pos.includes('w') ? -1 : 1, pos.includes('n') ? -1 : 1]

/** Where the handles go for one mark: [{ x, y, part, cursor, round, zone }] */
function handleSpots(a, body) {
  const ring = (x, y, w, h, part, list = POS8) => list.map((pos) => { const [hx, hy] = at8(x, y, w, h, pos); return { x: hx, y: hy, part, cursor: CURSOR[pos] } })
  const rounders = (x, y, w, h) => CORNERS.map((pos) => { const [hx, hy] = at8(x, y, w, h, pos); const [ox, oy] = outward(pos); return { x: hx + ox * 15 * px(), y: hy + oy * 15 * px(), part: `round:${pos}`, cursor: ROUND_CURSOR, zone: true } })
  if (isBox(a)) {
    const r = rectOf(a)
    const edges = POS8.map((pos) => { const [x, y] = at8(r.x, r.y, r.w, r.h, pos); return { x, y, part: `edge:${pos}`, cursor: CURSOR[pos] } })
    return a.type === 'shape' ? [...rounders(r.x, r.y, r.w, r.h), ...edges] : edges
  }
  if (a.type === 'arrow') return [{ x: a.x0, y: a.y0, part: 'end:0', cursor: 'move', round: true }, { x: a.x1, y: a.y1, part: 'end:1', cursor: 'move', round: true }]
  if (a.type === 'counter') { const r = (a.r ?? 17) + 4; return ring(a.x - r, a.y - r, r * 2, r * 2, 'scale:r') }
  if (isTexty(a) && body) {
    const spots = ring(body.x, body.y, body.w, body.h, 'scale:fs')
    return a.type === 'text' ? [...spots, { x: a.tx, y: a.ty, part: 'tip', cursor: 'move', round: true }] : spots
  }
  if (a.type === 'magnify') {
    const R = a.R ?? 92
    const t = R / (a.k ?? 2.9)
    return [...rounders(a.lx - R, a.ly - R, R * 2, R * 2), ...ring(a.lx - R, a.ly - R, R * 2, R * 2, 'scale:R'), ...ring(a.tx - t, a.ty - t, t * 2, t * 2, 'scale:k', ['n', 'e', 's', 'w'])]
  }
  return []
}

function drawHandles(parent, a, i, body) {
  const s = 9 * px() // visible size: 9 screen px at any zoom
  const hit = 24 * px() // finger-sized grab area
  const g = el('g', { class: 'anno-handles' }, parent)
  for (const h of handleSpots(a, body)) {
    // 둥글리기 영역 has no mark of its own: only the cursor changes there (drawn first, so size handles win)
    if (h.zone) { el('rect', { x: h.x - hit * 0.6, y: h.y - hit * 0.6, width: hit * 1.2, height: hit * 1.2, fill: 'transparent', 'data-i': i, 'data-part': h.part, style: `cursor:${h.cursor}` }, g); continue }
    if (h.round) el('circle', { cx: h.x, cy: h.y, r: s * 0.62, class: 'anno-handle', 'stroke-width': px() }, g)
    else el('rect', { x: h.x - s / 2, y: h.y - s / 2, width: s, height: s, rx: 1.5 * px(), class: 'anno-handle', 'stroke-width': px() }, g)
    el('rect', { x: h.x - hit / 2, y: h.y - hit / 2, width: hit, height: hit, fill: 'transparent', 'data-i': i, 'data-part': h.part, style: `cursor:${h.cursor}` }, g)
  }
}

// moving a whole mark, one part of a two-part one (말풍선 꼬리 / 돋보기 대상), a box edge or an arrow end
function shift(a, part, dx, dy) {
  if (part?.startsWith('edge:')) {
    const pos = part.slice(5)
    if (pos.includes('w')) a.x0 += dx
    if (pos.includes('e')) a.x1 += dx
    if (pos.includes('n')) a.y0 += dy
    if (pos.includes('s')) a.y1 += dy
    return
  }
  if (part === 'end:0') { a.x0 += dx; a.y0 += dy; return }
  if (part === 'end:1') { a.x1 += dx; a.y1 += dy; return }
  const move = (kx, ky) => { a[kx] += dx; a[ky] += dy }
  if (a.type === 'counter') move('x', 'y')
  else if (isTexty(a)) a.type === 'text' && part === 'tip' ? move('tx', 'ty') : move('bx', 'by')
  else if (a.type === 'magnify') part === 'target' ? move('tx', 'ty') : move('lx', 'ly')
  else { move('x0', 'y0'); move('x1', 'y1') }
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
// scale handles: size follows the pointer's distance from the centre, relative to where the drag began
const SCALE = {
  r: { centre: (a) => [a.x, a.y], get: (a) => a.r ?? 17, set: (a, v) => { a.r = clamp(v, 10, 70) } },
  fs: { centre: (a) => [a.bx, a.by], get: (a) => a.fs ?? 14, set: (a, v) => { a.fs = clamp(v, 9, 56) } },
  R: { centre: (a) => [a.lx, a.ly], get: (a) => a.R ?? 92, set: (a, v) => { a.R = clamp(v, 40, 260) } },
  // the small target box sets the zoom: a smaller box means a stronger magnifier
  k: { centre: (a) => [a.tx, a.ty], get: (a) => (a.R ?? 92) / (a.k ?? 2.9), set: (a, v) => { const R = a.R ?? 92; a.k = R / clamp(v, R / 6, R / 1.5) } },
}
function beginScale(a, part, p) {
  const s = SCALE[part.slice(6)]
  const [cx, cy] = s.centre(a)
  return { s, cx, cy, base: s.get(a), d0: Math.max(4, Math.hypot(p.x - cx, p.y - cy)) }
}
function applyScale(a, sc, p) {
  sc.s.set(a, sc.base * (Math.hypot(p.x - sc.cx, p.y - sc.cy) / sc.d0))
}

// 둥글리기: dragging toward the inside rounds the corner more, toward the outside makes it squarer
function beginRound(a, part, p) {
  const [ox, oy] = outward(part.slice(6))
  const key = a.type === 'magnify' ? 'lr' : 'round'
  const span = a.type === 'magnify' ? a.R ?? 92 : Math.max(8, Math.min(rectOf(a).w, rectOf(a).h) / 2)
  return { key, ux: -ox / Math.SQRT2, uy: -oy / Math.SQRT2, x0: p.x, y0: p.y, base: a[key] ?? (key === 'lr' ? 1 : 0.12), span }
}
function applyRound(a, rd, p) {
  const along = (p.x - rd.x0) * rd.ux + (p.y - rd.y0) * rd.uy
  a[rd.key] = clamp(rd.base + along / rd.span, rd.key === 'lr' ? 0.08 : 0, 1)
}

// Shift while drawing: 정사각형·정원, 화살표는 45°씩
function constrain(d, p) {
  const dx = p.x - d.x0
  const dy = p.y - d.y0
  if (d.type === 'arrow') {
    const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
    const len = Math.hypot(dx, dy)
    return { x: d.x0 + Math.cos(ang) * len, y: d.y0 + Math.sin(ang) * len }
  }
  const side = Math.max(Math.abs(dx), Math.abs(dy))
  return { x: d.x0 + Math.sign(dx || 1) * side, y: d.y0 + Math.sign(dy || 1) * side }
}
