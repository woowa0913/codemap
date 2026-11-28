// ---- 02 draw: 가로 줄, 묶음 상자, 갈림 마름모, 선, 칸, 꼬리표를 SVG로 그린다 ----
// drawMap() can run again at any time (코드지도 편집): it clears #content and redraws from the live data.
// data-item = 끌어 옮길 수 있는 것, data-edit = 두 번 눌러 고칠 수 있는 글 (경로는 DATA 안의 위치)

// arrowheads per step color
const defs = el('defs')
for (let s = 1; s <= 6; s++) {
  const m = el('marker', { id: `a${s}`, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs)
  el('path', { d: 'M0 0 L10 5 L0 10 z', fill: `var(--s${s})` }, m)
}
// 파일 그래프의 가는 선 화살촉: 선 굵기와 상관없이 같은 크기(userSpaceOnUse). 회색·파랑(불러 씀)·주황(나를 씀)·빨강(고리)
for (const [id, c] of [['a0', 'var(--muted)'], ['a0o', 'var(--s1)'], ['a0i', 'var(--s2)'], ['a0c', 'var(--s6)']]) {
  const m = el('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 9, markerHeight: 9, markerUnits: 'userSpaceOnUse', orient: 'auto' }, defs)
  el('path', { d: 'M0 1 L10 5 L0 9 z', fill: c }, m)
}
const f = el('filter', { id: 'sh', x: '-10%', y: '-10%', width: '120%', height: '130%' }, defs)
el('feDropShadow', { dx: 0, dy: 3, stdDeviation: 4, 'flood-color': 'var(--shadow)', 'flood-opacity': 1 }, f)

const content = el('g', { id: 'content' })
const extraEls = {} // steps light these up by id (STEPS[].extra)
const nodeEls = {}
const edgeEls = []
const nodeW = (n) => n.w ?? W

function drawLanes() {
  const top = DATA.laneLabels === 'top' // 파일 그래프: 이름을 왼쪽에 가로로 (세로 글자 칸 없이 낮게)
  LANES.forEach((l, i) => {
    el('rect', { x: 0, y: l.y, width: VIEW_W, height: l.h, fill: l.fill }, content)
    if (top) {
      if (i) el('line', { x1: 0, y1: l.y, x2: VIEW_W, y2: l.y, stroke: 'var(--line)', 'stroke-width': 1.5, 'stroke-dasharray': '5 5' }, content)
      text(l.name, { x: 20, y: l.y + l.h / 2, class: 'lane-label top', fill: l.ink, 'dominant-baseline': 'middle', 'data-edit': `lanes.${i}.name` }, content)
      return
    }
    el('rect', { x: 0, y: l.y, width: 64, height: l.h, fill: l.fill }, content)
    el('line', { x1: 64, y1: l.y, x2: 64, y2: l.y + l.h, stroke: l.ink, 'stroke-width': 2, opacity: 0.5 }, content)
    if (i) el('line', { x1: 0, y1: l.y, x2: VIEW_W, y2: l.y, stroke: 'var(--line)', 'stroke-width': 1.5, 'stroke-dasharray': '5 5' }, content)
    text(l.name, { x: 32, y: l.y + l.h / 2, class: 'lane-label', fill: l.ink, 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'data-edit': `lanes.${i}.name` }, content)
  })
}

// group box (점선 작업 구역): the pill sits on the top border; cards go in the space below it with equal gaps
function drawGroups() {
  ;(DATA.groups ?? []).forEach((gr, gi) => {
    const g = el('g', { class: 'lit-able', 'data-item': `groups.${gi}` }, content)
    const px = gr.pillX ?? gr.x + 62
    const pw = gr.pillW ?? gr.label.length * 12 + 40
    const ink = `var(--s${gr.step})`
    el('rect', { x: gr.x, y: gr.y, width: gr.w, height: gr.h, rx: 16, class: 'group-box', stroke: ink }, g)
    el('rect', { x: px, y: gr.y - 14, width: pw, height: 28, rx: 14, class: 'pill-bg', stroke: ink }, g)
    el('circle', { cx: px + 16, cy: gr.y, r: 9, fill: ink }, g)
    text(String(gr.n ?? gr.step), { x: px + 16, y: gr.y + 4, class: 'chip-n', 'text-anchor': 'middle' }, g)
    text(gr.label, { x: px + 30, y: gr.y + 5, class: 'pill-t', fill: ink, 'data-edit': `groups.${gi}.label` }, g)
    extraEls[gr.id] = g
  })
}

// decision diamond (갈림길)
function drawDecisions() {
  ;(DATA.decisions ?? []).forEach((dc, di) => {
    const g = el('g', { class: 'lit-able', 'data-item': `decisions.${di}` }, content)
    const { cx, cy, r } = dc
    el('path', { d: `M${cx} ${cy - r} L${cx + r} ${cy} L${cx} ${cy + r} L${cx - r} ${cy} Z`, class: 'diamond', filter: 'url(#sh)' }, g)
    dc.lines.forEach((line, i) => {
      text(line, { x: cx, y: cy + 5 - (dc.lines.length - 1) * 9 + i * 18, 'text-anchor': 'middle', style: 'font-size:13px;font-weight:800', fill: 'var(--ink)', 'data-edit': `decisions.${di}.lines.${i}` }, g)
    })
    extraEls[dc.id] = g
  })
}

function drawEdges() {
  EDGES.forEach((e, i) => {
    edgeEls[i] = []
    const thin = e.thin ? { stroke: e.cycle ? 'var(--s6)' : 'var(--muted)', 'marker-end': `url(#${e.cycle ? 'a0c' : 'a0'})` } : {}
    const attrs = e.pillOnly
      ? { d: e.d, class: 'flow lit-able', stroke: `var(--s${e.step})`, 'marker-end': `url(#a${e.step})` }
      : { d: e.d, class: `flow ${e.dash ? 'dash' : ''} ${e.thin ? 'thin' : ''} ${e.cycle ? 'cycle' : ''}`, stroke: `var(--s${e.step})`, 'marker-end': `url(#a${e.step})`, ...(e.both ? { 'marker-start': `url(#a${e.step})` } : {}), ...thin }
    edgeEls[i].push(el('path', attrs, content))
    edgeEls[i][0].classList.add('lit-able')
  })
}

function drawNode(n, ni) {
  if (n.file) return drawFile(n, ni) // 파일 그래프의 알약 (17-graph)
  const w = nodeW(n)
  const g = el('g', { class: 'node lit-able', tabindex: 0, role: 'button', 'data-id': n.id, 'aria-label': n.title, 'data-item': `nodes.${ni}` }, content)
  const card = el('rect', { x: n.x, y: n.y, width: w, height: n.h, rx: 12, class: 'card', filter: 'url(#sh)' }, g)
  // 4px dark band that ends on the rounded corners (y+4 meets the r12 arc 3.056px in from the side), so no tips poke out
  el('path', { d: `M${n.x + 3.056} ${n.y + 4} A12 12 0 0 1 ${n.x + 12} ${n.y} h${w - 24} A12 12 0 0 1 ${n.x + w - 3.056} ${n.y + 4} z`, class: 'edge-top' }, g)
  el('rect', { x: n.x + 14, y: n.y + 16, width: 34, height: 34, rx: 9, fill: tints[n.tint] }, g)
  const ic = el('g', { class: 'icon', stroke: iconInk[n.tint], transform: `translate(${n.x + 20} ${n.y + 22}) scale(0.92)` }, g)
  ic.innerHTML = ICONS[n.icon] ?? ''
  text(n.title, { x: n.x + 58, y: n.y + 38, class: 't', 'data-edit': `nodes.${ni}.title` }, g)
  // text flows top to bottom and the card grows to fit it, so lines never sit on top of each other
  let y = n.y + 68
  n.lines.forEach((line, i) => {
    const bold = typeof line === 'object' && line.strong
    if (bold && i > 0) y += 8 // a new 소제목 gets breathing room above it
    text(lineText(line), { x: n.x + 16, y, class: 'd', 'data-edit': `nodes.${ni}.lines.${i}`, ...(bold ? { style: 'font-weight:800;fill:var(--ink);font-size:12.5px' } : {}) }, g)
    y += bold ? 18 : 17
  })
  if (n.mono) {
    const my = y + 4
    text(n.mono, { x: n.x + 16, y: my, class: 'm', 'data-edit': `nodes.${ni}.mono` }, g)
    // 준비 중 = not built yet, 추정 = guessed from the outside (화면 흐름도). Shares the mono line's right end.
    const tag = n.pending ? '준비 중' : n.guess ? '추정' : ''
    if (tag) {
      el('rect', { x: n.x + w - 72, y: my - 13, width: 60, height: 18, rx: 9, fill: 'var(--warn-bg)' }, g)
      text(tag, { x: n.x + w - 42, y: my, class: 'tag', fill: 'var(--warn-ink)', 'text-anchor': 'middle' }, g)
    }
    y = my + 4
  }
  card.setAttribute('height', Math.max(n.h, y - n.y + 10))
  if (n.review?.length) drawReviewMark(n, w, g, Number(card.getAttribute('height'))) // 오류 위험·개선·효율 표시 (20-review)
  if (n.drill && LEVELS[n.drill]) drawDrillMark(n, w, g) // 안으로 들어가는 표시 (18-drill)
  nodeEls[n.id] = g
  g.addEventListener('click', () => { if (annoTool === 'select' && !editMode) show(n.id) })
  g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); show(n.id) } })
}

// step chips (꼬리표) on top of everything
function drawChips() {
  EDGES.forEach((e, i) => {
    if (!e.label || e.pillOnly) return
    const w = e.label.length * 12 + (e.n ? 34 : 18)
    const g = el('g', { 'data-item': `edges.${i}` }, content)
    g.classList.add('lit-able')
    edgeEls[i].push(g)
    el('rect', { x: e.lx - w / 2, y: e.ly - 12, width: w, height: 24, rx: 12, class: 'chip-bg', stroke: `var(--s${e.step})` }, g)
    if (e.n) {
      el('circle', { cx: e.lx - w / 2 + 13, cy: e.ly, r: 8.5, fill: `var(--s${e.n})` }, g)
      text(String(e.n), { x: e.lx - w / 2 + 13, y: e.ly + 4, class: 'chip-n', 'text-anchor': 'middle' }, g)
      text(e.label, { x: e.lx - w / 2 + 27, y: e.ly + 4, class: 'chip-t', 'data-edit': `edges.${i}.label` }, g)
    } else {
      text(e.label, { x: e.lx, y: e.ly + 4, class: 'chip-t', 'text-anchor': 'middle', 'data-edit': `edges.${i}.label` }, g)
    }
  })
}

function drawMap() {
  content.replaceChildren()
  for (const o of [extraEls, nodeEls]) for (const k of Object.keys(o)) delete o[k]
  edgeEls.length = 0
  drawLanes()
  drawGroups()
  drawDecisions()
  drawEdges() // edges first so cards sit on top
  NODES.forEach(drawNode)
  drawChips()
}
drawMap()
