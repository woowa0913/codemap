// ---- 10 anno-paint: 채우기·선(색, 두께) 버튼과 고르는 창 ----
// 고른 표시가 있으면 그 표시를, 없으면 지금 도구로 다음에 그릴 표시의 기본값을 바꾼다(이 브라우저에 기억).
// 고르기 도구에 아무것도 안 골랐으면 모든 표시의 바탕색(분홍 등)을 바꾼다.
var fillBtn = document.getElementById('fill-btn')
var strokeBtn = document.getElementById('stroke-btn')
var paintPop = document.getElementById('paint-pop')
const COLORS = [['none', '없음'], [PALETTE[0], '분홍'], [PALETTE[1], '노랑'], [PALETTE[2], '파랑'], [PALETTE[3], '초록'], ['#ffffff', '흰색'], [INK, '검정']]
const WIDTHS = [[2, '얇게'], [4, '보통'], [7, '굵게']]

function paintTarget() {
  const a = annos[selected]
  if (a) return PAINT_DEFAULTS[a.type] ? { a, type: a.type, cur: paintOf(a) } : { off: true }
  if (PAINT_DEFAULTS[annoTool]) return { tool: annoTool, type: annoTool, cur: newPaint(annoTool) }
  return { accent: true, cur: { fill: color, stroke: color, sw: 4 } }
}

function syncPaintButtons() {
  if (!fillBtn) return
  const t = paintTarget()
  const canFill = !t.off && (t.accent || HAS_FILL.includes(t.type))
  const canStroke = !t.off && (t.accent || HAS_STROKE.includes(t.type))
  fillBtn.disabled = !canFill
  strokeBtn.disabled = !canStroke
  const fill = canFill ? t.cur.fill : 'none'
  const stroke = canStroke ? t.cur.stroke : 'none'
  fillBtn.querySelector('i').style.setProperty('--c', fill === 'none' ? 'transparent' : fill)
  fillBtn.classList.toggle('is-none', fill === 'none')
  strokeBtn.querySelector('i').style.setProperty('--c', stroke === 'none' ? 'transparent' : stroke)
  strokeBtn.classList.toggle('is-none', stroke === 'none')
}

function applyPaint(role, value) {
  const t = paintTarget()
  if (t.a) {
    commit()
    t.a[role] = value
    persist()
    renderAnno()
  } else if (t.tool) {
    prefs[t.tool] = { ...(prefs[t.tool] ?? {}), [role]: value }
    store.set('prefs', JSON.stringify(prefs))
  } else if (t.accent && value !== 'none' && role !== 'sw') {
    color = value
  }
  syncPaintButtons()
  openPaint(role === 'sw' ? 'stroke' : role) // refresh the ticks
}

function openPaint(role) {
  const t = paintTarget()
  const btn = role === 'fill' ? fillBtn : strokeBtn
  // 화살표·돋보기 always need a line; the accent color can't be "none"
  const noNone = t.accent || (role === 'stroke' && (t.type === 'arrow' || t.type === 'magnify'))
  const cur = t.cur[role]
  const swatches = COLORS.filter(([c]) => !(noNone && c === 'none'))
    .map(([c, name]) => `<button class="pc${c === 'none' ? ' none' : ''}" data-v="${c}" aria-label="${name}" aria-pressed="${c === cur}" style="--c:${c === 'none' ? 'transparent' : c}"></button>`).join('')
  const widths = role === 'stroke' && !t.accent
    ? `<div class="pw">${WIDTHS.map(([w, name]) => `<button data-w="${w}" aria-label="${name}" aria-pressed="${w === t.cur.sw}"><svg viewBox="0 0 28 12"><path d="M3 6h22" stroke-width="${w * 0.7}"/></svg>${name}</button>`).join('')}</div>`
    : ''
  paintPop.innerHTML = `<p>${role === 'fill' ? '채우기' : '선'}${t.a ? '' : t.tool ? ` · 다음 ${TOOL_NAME[t.tool]} 기본값` : ' · 바탕색'}</p><div class="ps">${swatches}</div>${widths}`
  paintPop.dataset.role = role
  paintPop.hidden = false
  const b = btn.getBoundingClientRect()
  paintPop.style.left = `${Math.max(8, Math.min(innerWidth - paintPop.offsetWidth - 8, b.left))}px`
  paintPop.style.top = `${b.bottom + 8}px`
  for (const sw of paintPop.querySelectorAll('[data-v]')) sw.addEventListener('click', () => applyPaint(role, sw.dataset.v))
  for (const w of paintPop.querySelectorAll('[data-w]')) w.addEventListener('click', () => applyPaint('sw', Number(w.dataset.w)))
}
function closePaint() { if (paintPop) paintPop.hidden = true }
const TOOL_NAME = { counter: '번호', text: '말풍선', label: '글상자', arrow: '화살표', shape: '도형', highlight: '형광펜', magnify: '돋보기' }

fillBtn.addEventListener('click', () => (paintPop.hidden || paintPop.dataset.role !== 'fill' ? openPaint('fill') : closePaint()))
strokeBtn.addEventListener('click', () => (paintPop.hidden || paintPop.dataset.role !== 'stroke' ? openPaint('stroke') : closePaint()))
// the popover must not steal the selection: keep pointer presses inside it from reaching the map
paintPop.addEventListener('pointerdown', (ev) => ev.stopPropagation())
document.addEventListener('pointerdown', (ev) => { if (!paintPop.hidden && !ev.target.closest('#paint-pop, #fill-btn, #stroke-btn')) closePaint() })
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !paintPop.hidden) { ev.stopPropagation(); closePaint() } }, true)
addEventListener('resize', closePaint)
