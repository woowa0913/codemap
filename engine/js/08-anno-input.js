// ---- 08 anno-input: 누르기·끌기·손잡이, 새로 만든 표시는 손잡이가 보이게 골라 둠, 글 고치기 ----
// 어느 도구에서든 그린 표시를 누르면 골라진다.
// Double press is detected here, not with 'dblclick': renderAnno() replaces the pressed element on pointerdown,
// so the browser never fires click/dblclick on it. This also gives phones a double tap.
let lastPress = null
let editor = null // { input, i, isNew, orig } while a 말풍선·글상자 is being typed into
const DRAG_TYPES = ['blur', 'erase', 'spotlight', 'shape', 'highlight', 'arrow']
const PAINTED = ['shape', 'highlight', 'arrow', 'text', 'magnify']

function pick(ev, hitEl, p) {
  ev.preventDefault()
  const i = Number(hitEl.dataset.i)
  const part = hitEl.dataset.part
  const again = lastPress && lastPress.i === i && ev.timeStamp - lastPress.t < 450 && Math.hypot(ev.clientX - lastPress.x, ev.clientY - lastPress.y) < 8
  lastPress = again ? null : { i, t: ev.timeStamp, x: ev.clientX, y: ev.clientY }
  selected = i
  if (again && isTexty(annos[i]) && !part?.startsWith('scale:') && part !== 'tip') { renderAnno(); editText(i, false); return }
  drag = { i, part, x: p.x, y: p.y, moved: false, scale: part?.startsWith('scale:') ? beginScale(annos[i], part, p) : null, round: part?.startsWith('round:') ? beginRound(annos[i], part, p) : null }
  svg.setPointerCapture(ev.pointerId)
  renderAnno()
}

svg.addEventListener('pointerdown', (ev) => {
  if (!ev.isPrimary || ev.button > 0 || pinch || editMode) return
  const p = toMap(ev)
  const hitEl = ev.target.closest?.('[data-i]')
  if (hitEl) return pick(ev, hitEl, p)
  if (annoTool === 'select') { lastPress = null; if (selected !== -1) { selected = -1; renderAnno() } return }
  ev.preventDefault()
  svg.setPointerCapture(ev.pointerId)
  if (annoTool === 'counter' || annoTool === 'label') {
    commit()
    annos.push(annoTool === 'counter'
      ? { type: 'counter', x: p.x, y: p.y, n: nextCounter(), ...newPaint('counter') }
      : { type: 'label', bx: p.x, by: p.y, text: '', ...newPaint('label') })
    selected = annos.length - 1
    persist()
    renderAnno()
    if (annoTool === 'label') editText(selected, true)
    return
  }
  if (annoTool === 'text') draft = { type: 'text', tx: p.x, ty: p.y, bx: p.x + 70, by: p.y - 60, text: '' }
  else if (annoTool === 'magnify') draft = { type: 'magnify', tx: p.x, ty: p.y, lx: p.x + 170, ly: p.y - 40 }
  else if (DRAG_TYPES.includes(annoTool)) draft = { type: annoTool, x0: p.x, y0: p.y, x1: p.x, y1: p.y, ...(annoTool === 'shape' ? { round: 0.12 } : {}) }
  if (draft && PAINTED.includes(draft.type)) Object.assign(draft, newPaint(draft.type))
  renderAnno()
})

svg.addEventListener('pointermove', (ev) => {
  if (!ev.isPrimary) return
  const p = toMap(ev)
  if (drag) {
    const dx = p.x - drag.x
    const dy = p.y - drag.y
    if (Math.abs(dx) + Math.abs(dy) < 1) return
    if (!drag.moved) commit() // one undo step per drag
    if (drag.scale) applyScale(annos[drag.i], drag.scale, p)
    else if (drag.round) applyRound(annos[drag.i], drag.round, p)
    else shift(annos[drag.i], drag.part, dx, dy)
    drag.x = p.x
    drag.y = p.y
    drag.moved = true
    renderAnno()
    return
  }
  if (!draft) return
  if (draft.type === 'text') { draft.bx = p.x; draft.by = p.y; draft.dragged = Math.hypot(p.x - draft.tx, p.y - draft.ty) > 12 }
  else if (draft.type === 'magnify') { draft.lx = p.x; draft.ly = p.y; draft.dragged = Math.hypot(p.x - draft.tx, p.y - draft.ty) > 12 }
  else { const q = ev.shiftKey ? constrain(draft, p) : p; draft.x1 = q.x; draft.y1 = q.y }
  renderAnno()
})

function endPointer() {
  if (drag) {
    const a = annos[drag.i]
    if (a && isBox(a)) normalise(a)
    if (drag.moved) persist()
    drag = null
    renderAnno()
    return
  }
  if (!draft) return
  const a = draft
  draft = null
  if (a.type === 'text' || a.type === 'magnify') {
    if (!a.dragged && a.type === 'text') { a.bx = a.tx + 70; a.by = a.ty - 60 }
    if (!a.dragged && a.type === 'magnify') { a.lx = a.tx + 170; a.ly = a.ty - 40 }
    delete a.dragged
  } else if (a.type === 'arrow') {
    if (Math.hypot(a.x1 - a.x0, a.y1 - a.y0) < 10) { renderAnno(); return } // a tap, not a drag
  } else {
    const r = rectOf(a)
    if (r.w < 8 || r.h < 8) { renderAnno(); return }
    normalise(a)
  }
  commit()
  annos.push(a)
  selected = annos.length - 1 // stays picked with its handles showing, so it can be moved or resized right away
  persist()
  renderAnno()
  if (a.type === 'text') editText(selected, true)
}
svg.addEventListener('pointerup', endPointer)
svg.addEventListener('pointercancel', () => { draft = null; drag = null; renderAnno() })

// 말풍선·글상자 글쓰기: a transparent textarea sits exactly on the real box, so typing looks like the finished mark.
// Enter 끝, Shift+Enter 줄바꿈, Esc 취소. Enter while a Korean syllable is still being composed does nothing.
function editText(i, isNew) {
  closeEditor(true)
  const a = annos[i]
  if (!isNew) commit()
  selected = i
  const input = document.createElement('textarea')
  input.className = 'anno-input'
  input.value = a.text
  input.wrap = 'off'
  input.rows = 1
  input.placeholder = PLACEHOLDER[a.type]
  input.setAttribute('aria-label', PLACEHOLDER[a.type])
  document.body.appendChild(input)
  editor = { input, i, isNew, orig: a.text }
  renderAnno() // hides the svg text and places the textarea
  input.focus({ preventScroll: true }) // the textarea is position:fixed over the box; never let focus scroll the page
  input.setSelectionRange(input.value.length, input.value.length)
  input.addEventListener('keydown', (ev) => {
    if (ev.isComposing || ev.keyCode === 229) return
    if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); closeEditor(true) }
    if (ev.key === 'Escape') { ev.preventDefault(); closeEditor(false) }
  })
  input.addEventListener('input', () => { a.text = input.value; renderAnno() })
  input.addEventListener('blur', () => closeEditor(true))
}
// called from renderAnno with the box just drawn, in map units
function placeEditor(body) {
  const a = annos[editor.i]
  if (!body || !a) return
  const m = svg.getScreenCTM()
  const z = m.a
  const k = (a.fs ?? 14) / 14
  Object.assign(editor.input.style, {
    left: `${m.e + body.x * z}px`,
    top: `${m.f + body.y * z}px`,
    width: `${body.w * z}px`,
    height: `${body.h * z}px`,
    fontSize: `${14 * k * z}px`,
    lineHeight: `${20 * k * z}px`,
    paddingTop: `${7 * k * z}px`,
    color: inkOn(paintOf(a).fill),
  })
}
function closeEditor(keep) {
  if (!editor) return
  const { input, i, isNew, orig } = editor
  editor = null
  input.remove()
  const a = annos[i]
  if (a && !keep) { if (isNew) a.text = ''; else a.text = orig }
  if (a) a.text = a.text.replace(/\s+$/, '')
  if (a && !a.text.trim()) { annos.splice(i, 1); selected = -1 }
  persist()
  renderAnno()
}
