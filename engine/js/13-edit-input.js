// ---- 13 edit-input: 코드지도 편집에서 누르기·끌기·크기 조절, 두 번 눌러 글 고치기 ----
// 칸·묶음 상자는 끌어 옮기고 손잡이로 크기를 바꾼다. 마름모·꼬리표는 끌어 옮긴다. 글은 두 번 누르면 그 자리에서 고친다.
const editLayer = el('g', { id: 'edit-layer' })
let esel = null // data-item path of the picked thing, e.g. "nodes.3"
let edrag = null
let field = null // { input, path, orig } while a text is being typed
let lastEditPress = null
const RESIZABLE = ['nodes', 'groups']

function renderEditHandles() {
  editLayer.replaceChildren()
  if (!editMode || !esel || exporting) return
  const b = itemBox(esel)
  if (!b) return
  el('rect', { x: b.x - 4 * px(), y: b.y - 4 * px(), width: b.w + 8 * px(), height: b.h + 8 * px(), rx: 6 * px(), class: 'edit-sel', 'stroke-width': 1.5 * px() }, editLayer)
  if (!RESIZABLE.includes(esel.split('.')[0])) return
  const s = 9 * px()
  const hit = 24 * px()
  for (const pos of POS8) {
    const [x, y] = at8(b.x, b.y, b.w, b.h, pos)
    el('rect', { x: x - s / 2, y: y - s / 2, width: s, height: s, rx: 1.5 * px(), class: 'anno-handle', 'stroke-width': px() }, editLayer)
    el('rect', { x: x - hit / 2, y: y - hit / 2, width: hit, height: hit, fill: 'transparent', 'data-ehandle': pos, style: `cursor:${CURSOR[pos]}` }, editLayer)
  }
}
svg.addEventListener('codemap:zoom', () => { if (editMode) renderEditHandles() })

// after any change: redraw, keep the text being typed hidden under its input, save
function afterEdit(textChanged) {
  drawMap()
  if (shownId) nodeEls[shownId]?.classList.add('on')
  if (field) content.querySelector(`[data-edit="${field.path}"]`)?.setAttribute('visibility', 'hidden')
  renderEditHandles()
  saveMap()
  if (textChanged) refreshPanels()
}

function moveItem(path, dx, dy) {
  const [kind, i] = path.split('.')
  const o = DATA[kind][i]
  if (kind === 'nodes' || kind === 'decisions') {
    const before = itemBox(path)
    if (kind === 'nodes') { o.x += dx; o.y += dy } else { o.cx += dx; o.cy += dy }
    remapEdges(before, { ...before, x: before.x + dx, y: before.y + dy })
  } else if (kind === 'groups') {
    o.x += dx; o.y += dy
    if (o.pillX !== undefined) o.pillX += dx
  } else if (kind === 'edges') { o.lx += dx; o.ly += dy }
}

function resizeItem(path, d, p) {
  const [kind, i] = path.split('.')
  const o = DATA[kind][i]
  const b = d.box0
  const dx = p.x - d.x0
  const dy = p.y - d.y0
  const min = kind === 'nodes' ? [140, 60] : [120, 60]
  let { x, y, w, h } = b
  if (d.pos.includes('w')) { x = Math.min(b.x + dx, b.x + b.w - min[0]); w = b.x + b.w - x }
  if (d.pos.includes('e')) w = Math.max(min[0], b.w + dx)
  if (d.pos.includes('n')) { y = Math.min(b.y + dy, b.y + b.h - min[1]); h = b.y + b.h - y }
  if (d.pos.includes('s')) h = Math.max(min[1], b.h + dy)
  if (kind === 'groups') {
    if (o.pillX !== undefined) o.pillX += x - o.x
    Object.assign(o, { x, y, w, h })
    return
  }
  const before = nodeBox(o)
  Object.assign(o, { x, y, w, h })
  drawMap() // the card may refuse to get shorter than its text; measure what it really became
  remapEdges(before, nodeBox(o))
}

svg.addEventListener('pointerdown', (ev) => {
  if (!editMode || !ev.isPrimary || ev.button > 0 || pinch) return
  ev.preventDefault()
  if (field) closeField(true)
  const p = toMap(ev)
  const handle = ev.target.closest?.('[data-ehandle]')
  if (handle && esel) {
    edrag = { kind: 'resize', pos: handle.dataset.ehandle, x0: p.x, y0: p.y, box0: itemBox(esel), moved: false }
    svg.setPointerCapture(ev.pointerId)
    return
  }
  const textEl = ev.target.closest?.('[data-edit]')
  const item = ev.target.closest?.('[data-item]')
  const path = textEl?.dataset.edit
  const again = path && lastEditPress?.path === path && ev.timeStamp - lastEditPress.t < 450 && Math.hypot(ev.clientX - lastEditPress.x, ev.clientY - lastEditPress.y) < 8
  lastEditPress = again ? null : path ? { path, t: ev.timeStamp, x: ev.clientX, y: ev.clientY } : null
  if (again) { openField(path); return }
  esel = item?.dataset.item ?? null
  if (esel?.startsWith('nodes.')) show(NODES[esel.split('.')[1]].id)
  if (esel) { edrag = { kind: 'move', x: p.x, y: p.y, moved: false }; svg.setPointerCapture(ev.pointerId) }
  renderEditHandles()
})

svg.addEventListener('pointermove', (ev) => {
  if (!editMode || !edrag || !ev.isPrimary) return
  const p = toMap(ev)
  if (edrag.kind === 'move') {
    const dx = p.x - edrag.x
    const dy = p.y - edrag.y
    if (Math.abs(dx) + Math.abs(dy) < 1) return
    if (!edrag.moved) editCommit()
    moveItem(esel, dx, dy)
    edrag.x = p.x
    edrag.y = p.y
  } else {
    if (!edrag.moved) editCommit()
    resizeItem(esel, edrag, p)
  }
  edrag.moved = true
  afterEdit(false)
})

function endEditDrag() {
  if (!edrag) return
  const moved = edrag.moved
  edrag = null
  if (!moved) return
  // whole pixels in the saved map
  const [kind, i] = esel.split('.')
  const o = DATA[kind][i]
  for (const k of ['x', 'y', 'w', 'h', 'cx', 'cy', 'lx', 'ly', 'pillX']) if (typeof o[k] === 'number') o[k] = Math.round(o[k])
  afterEdit(false)
  updateCheck()
}
svg.addEventListener('pointerup', endEditDrag)
svg.addEventListener('pointercancel', endEditDrag)

// 글 고치기: an input sits on the text with the same font, so it reads like the card itself
function openField(path) {
  const t = content.querySelector(`[data-edit="${path}"]`)
  if (!t) return
  const r = t.getBoundingClientRect()
  const cs = getComputedStyle(t)
  const z = svg.getScreenCTM().a
  const input = document.createElement('input')
  input.className = 'field-input'
  const cur = getPath(path)
  input.value = typeof cur === 'object' ? cur.t : String(cur ?? '')
  const w = Math.max(r.width + 60, 140)
  const middle = cs.textAnchor === 'middle'
  Object.assign(input.style, {
    left: `${middle ? r.left + r.width / 2 - w / 2 : r.left - 4}px`,
    top: `${r.top + r.height / 2}px`,
    width: `${w}px`,
    font: `${cs.fontWeight} ${parseFloat(cs.fontSize) * z}px ${cs.fontFamily}`,
    color: cs.fill,
    textAlign: middle ? 'center' : 'left',
  })
  document.body.appendChild(input)
  editCommit()
  field = { input, path, orig: input.value }
  t.setAttribute('visibility', 'hidden')
  input.focus({ preventScroll: true })
  input.select()
  input.addEventListener('input', () => { setPath(path, input.value); afterEdit(false) })
  input.addEventListener('keydown', (ev) => {
    if (ev.isComposing || ev.keyCode === 229) return
    if (ev.key === 'Enter') { ev.preventDefault(); closeField(true) }
    if (ev.key === 'Escape') { ev.preventDefault(); closeField(false) }
  })
  input.addEventListener('blur', () => closeField(true))
}
function closeField(keep) {
  if (!field) return
  const { input, path, orig } = field
  field = null
  input.remove()
  if (!keep) { setPath(path, orig); editHistory.pop() }
  afterEdit(true)
  updateCheck()
}
