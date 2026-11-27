// ---- 06 anno-draw: 표시를 SVG로 그리기 (번호·말풍선·글상자·화살표·도형·형광펜·흐리게·지우개·돋보기·스포트라이트) ----
const PLACEHOLDER = { text: '말풍선', label: '글상자' }

// 말풍선 and 글상자 share one body; fs (글자 크기, 기본 14) scales it, '\n' makes more lines. Returns the body box.
function drawTextBox(g, a, i, withTail) {
  const k = (a.fs ?? 14) / 14
  const editing = editor?.i === i
  const lines = (a.text || (editing ? PLACEHOLDER[a.type] : ' ')).split('\n')
  const h = (34 + (lines.length - 1) * 20) * k
  const { fill, stroke, sw } = paintOf(a)
  // while typing, the real box stays visible and the typed text shows through the transparent editor on top
  const tg = el('text', { class: 'anno-t', 'text-anchor': 'middle', style: `font-size:${14 * k}px;fill:${inkOn(fill)}`, opacity: editing ? 0 : 1, 'data-i': i, 'data-part': 'body' }, g)
  lines.forEach((ln, j) => { el('tspan', { x: a.bx, y: a.by - h / 2 + (22 + j * 20) * k }, tg).textContent = ln || ' ' })
  const tw = Math.max(...[...tg.children].map((t) => t.getComputedTextLength()))
  const w = Math.max(40 * k, tw + 28 * k)
  const x = a.bx - w / 2
  const y = a.by - h / 2
  const shapes = [['rect', { x, y, width: w, height: h, rx: 10 * k }]]
  if (withTail) {
    const below = a.ty > a.by
    const baseY = below ? y + h - 1 : y + 1
    const baseX = Math.max(x + 16 * k, Math.min(x + w - 16 * k, a.tx))
    shapes.unshift(['path', { d: `M${baseX - 9 * k} ${baseY} L${a.tx} ${a.ty} L${baseX + 9 * k} ${baseY} Z`, part: 'tip' }])
  }
  // outline around the bubble and its tail as one shape: thick strokes underneath, fills on top hide the seam
  if (stroke !== 'none' && fill !== 'none') for (const [tag, at] of shapes) g.insertBefore(el(tag, { ...at, fill: stroke, stroke, 'stroke-width': sw * 2, 'stroke-linejoin': 'round' }), tg)
  for (const [tag, { part, ...at }] of shapes) {
    const plain = fill === 'none' ? { fill: 'none', stroke, 'stroke-width': stroke === 'none' ? 0 : sw } : { fill }
    g.insertBefore(el(tag, { ...at, ...plain, 'pointer-events': 'all', 'data-i': i, 'data-part': part ?? 'body' }), tg)
  }
  return { x, y, w, h }
}

function drawArrow(g, a, i) {
  const { stroke, sw } = paintOf(a)
  const dx = a.x1 - a.x0
  const dy = a.y1 - a.y0
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  const head = Math.min(len * 0.6, sw * 4.5)
  const bx = a.x1 - ux * head
  const by = a.y1 - uy * head
  const wing = head * 0.55
  el('line', { x1: a.x0, y1: a.y0, x2: bx + ux, y2: by + uy, stroke, 'stroke-width': sw, 'stroke-linecap': 'round' }, g)
  el('path', { d: `M${a.x1} ${a.y1} L${bx - uy * wing} ${by + ux * wing} L${bx + uy * wing} ${by - ux * wing} Z`, fill: stroke }, g)
  el('line', { x1: a.x0, y1: a.y0, x2: a.x1, y2: a.y1, stroke: 'transparent', 'stroke-width': 18 * Math.max(1, px()), 'data-i': i }, g)
}

// round 0 = 각진 네모, 1 = 동그라미 (and a full-round non-square box is an ellipse, not a pill)
function shapeGeo(r, round) {
  if (round >= 0.98) return ['ellipse', { cx: r.x + r.w / 2, cy: r.y + r.h / 2, rx: r.w / 2, ry: r.h / 2 }]
  const rad = (round * Math.min(r.w, r.h)) / 2
  return ['rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: rad, ry: rad }]
}
function drawShape(g, a, i) {
  const { fill, stroke, sw } = paintOf(a)
  const [tag, geo] = shapeGeo(rectOf(a), a.round ?? 0.12)
  el(tag, { ...geo, fill, stroke, 'stroke-width': stroke === 'none' ? 0 : sw, ...(fill === 'none' ? {} : { 'data-i': i }) }, g)
  // an empty shape is picked by its edge (a wide invisible stroke), so the cards inside stay clickable
  el(tag, { ...geo, fill: 'none', stroke: 'transparent', 'stroke-width': 18 * Math.max(1, px()), 'pointer-events': 'stroke', 'data-i': i }, g)
}

// lr (렌즈 둥글기): 1 = 원, smaller = 둥근 네모
const lensBox = (cx, cy, R, lr) => ({ x: cx - R, y: cy - R, width: R * 2, height: R * 2, rx: lr * R, ry: lr * R })
function drawMagnify(g, a, i) {
  const { stroke, sw } = paintOf(a)
  const R = a.R ?? 92
  const k = a.k ?? 2.9
  const lr = a.lr ?? 1
  const r = R / k
  const dx = a.lx - a.tx
  const dy = a.ly - a.ty
  const d = Math.hypot(dx, dy) || 1
  // distance from the centre to the edge along the connector: a circle at lr=1, a square at lr=0
  const edge = (s) => s * lr + (1 - lr) * (s / Math.max(Math.abs(dx / d), Math.abs(dy / d)))
  if (d > edge(R) + edge(r)) el('line', { x1: a.tx + (dx / d) * edge(r), y1: a.ty + (dy / d) * edge(r), x2: a.lx - (dx / d) * edge(R), y2: a.ly - (dy / d) * edge(R), stroke, 'stroke-width': sw * 0.6 }, g)
  const clip = el('clipPath', { id: `lens-${i}` }, g)
  el('rect', lensBox(a.lx, a.ly, R, lr), clip)
  const inner = el('g', { 'clip-path': `url(#lens-${i})` }, g)
  el('rect', { x: a.lx - R, y: a.ly - R, width: R * 2, height: R * 2, fill: laneFill(a.ty) }, inner)
  el('use', { href: '#content', transform: `translate(${a.lx} ${a.ly}) scale(${k}) translate(${-a.tx} ${-a.ty})` }, inner)
  el('rect', { ...lensBox(a.lx, a.ly, R, lr), fill: 'transparent', stroke, 'stroke-width': sw, 'data-i': i, 'data-part': 'lens' }, g)
  el('rect', { ...lensBox(a.tx, a.ty, r, lr), fill: 'transparent', stroke, 'stroke-width': sw * 0.6, 'data-i': i, 'data-part': 'target' }, g)
}

function drawMark(g, a, i) {
  if (a.type === 'spotlight') {
    const r = rectOf(a)
    el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: 16, fill: 'none', stroke: 'rgba(255,255,255,0.9)', 'stroke-width': 2, 'pointer-events': 'none' }, g)
    el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: 16, fill: 'none', stroke: 'transparent', 'stroke-width': 14, 'pointer-events': 'stroke', 'data-i': i }, g)
  } else if (a.type === 'blur' || a.type === 'erase') {
    const r = rectOf(a)
    const clip = el('clipPath', { id: `clip-${i}` }, g)
    el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: 6 }, clip)
    const inner = el('g', { 'clip-path': `url(#clip-${i})` }, g)
    el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, fill: laneFill(r.y + r.h / 2) }, inner)
    if (a.type === 'blur') el('use', { href: '#content', filter: 'url(#fblur)' }, inner)
    el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: 6, fill: 'transparent', 'data-i': i }, g)
  } else if (a.type === 'highlight') {
    const r = rectOf(a)
    const { fill, stroke, sw } = paintOf(a)
    el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: 3, fill, 'fill-opacity': 0.38, stroke, 'stroke-width': stroke === 'none' ? 0 : sw, 'pointer-events': 'all', 'data-i': i }, g)
  } else if (a.type === 'shape') {
    drawShape(g, a, i)
  } else if (a.type === 'arrow') {
    drawArrow(g, a, i)
  } else if (a.type === 'counter') {
    const r = a.r ?? 17
    const { fill, stroke, sw } = paintOf(a)
    el('circle', { cx: a.x, cy: a.y, r, fill, stroke, 'stroke-width': stroke === 'none' ? 0 : sw, 'pointer-events': 'all', 'data-i': i }, g)
    text(String(a.n), { x: a.x, y: a.y + (6 * r) / 17, class: 'anno-n', 'text-anchor': 'middle', style: `font-size:${(15 * r) / 17}px;fill:${inkOn(fill === 'none' ? stroke : fill)}`, 'data-i': i }, g)
  } else if (isTexty(a)) {
    return drawTextBox(g, a, i, a.type === 'text')
  } else if (a.type === 'magnify') {
    drawMagnify(g, a, i)
  }
  return null
}

// paint order: blur/erase/형광펜 → spotlight dimming → magnifier → shapes → numbers and text on top
const ORDER = { blur: 0, erase: 0, highlight: 0, spotlight: 1, magnify: 2, shape: 3, arrow: 3, counter: 4, text: 4, label: 4 }
function renderAnno() {
  annoLayer.replaceChildren()
  const list = draft ? [...annos, draft] : annos
  const under = el('g', {}, annoLayer)
  const spots = list.filter((a) => a.type === 'spotlight')
  if (spots.length) {
    const mask = el('mask', { id: 'spot-mask', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: VIEW_W, height: VIEW_H }, annoLayer)
    el('rect', { x: 0, y: 0, width: VIEW_W, height: VIEW_H, fill: '#fff' }, mask)
    spots.forEach((a) => { const r = rectOf(a); el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: 16, fill: '#000' }, mask) })
    el('rect', { x: 0, y: 0, width: VIEW_W, height: VIEW_H, fill: 'rgba(12, 16, 28, 0.58)', mask: 'url(#spot-mask)', 'pointer-events': 'none' }, annoLayer)
  }
  const over = el('g', {}, annoLayer)
  const top = el('g', {}, annoLayer) // handles always sit above every mark
  let selBody = null
  list.map((a, i) => [a, i]).sort((x, y) => ORDER[x[0].type] - ORDER[y[0].type]).forEach(([a, i]) => {
    const g = el('g', { class: 'anno-item' }, ORDER[a.type] === 0 ? under : over)
    const body = drawMark(g, a, i)
    if (i === selected && a !== draft && !exporting) { drawHandles(top, a, i, body); selBody = body }
  })
  if (editor) placeEditor(selBody)
  syncPaintButtons()
}
svg.addEventListener('codemap:zoom', () => { if (selected !== -1) renderAnno() })
