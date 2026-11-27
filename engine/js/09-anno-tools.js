// ---- 09 anno-tools: 도구 줄, 색, 되돌리기, 지우기, 단축키, 빠른 설명 풍선 ----
const toolBtns = [...document.querySelectorAll('[data-tool]')]
const toolHelp = document.getElementById('tool-help')
function setTool(t) {
  annoTool = t
  closeEditor(true)
  closePaint()
  toolBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === t)))
  toolHelp.textContent = TOOLS[t][1]
  svg.classList.toggle('drawing', t !== 'select')
  // drawing tools need the finger for drawing; the select tool keeps one-finger panning
  scroller.style.touchAction = t === 'select' ? 'pan-x pan-y' : 'none'
  syncPaintButtons()
}
toolBtns.forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)))

document.getElementById('anno-undo').addEventListener('click', undo)

function removeSelected() {
  commit()
  annos.splice(selected, 1)
  selected = -1
  persist()
  renderAnno()
}
const clearBtn = document.getElementById('anno-clear')
let clearArmed = null
clearBtn.addEventListener('click', () => {
  if (selected !== -1) return removeSelected()
  if (!annos.length) return
  if (!clearArmed) { // no confirm() in the viewer: a second tap within 3 s clears everything
    clearBtn.classList.add('armed')
    toast('한 번 더 누르면 표시를 모두 지워요')
    clearArmed = setTimeout(() => { clearArmed = null; clearBtn.classList.remove('armed') }, 3000)
    return
  }
  clearTimeout(clearArmed)
  clearArmed = null
  clearBtn.classList.remove('armed')
  commit()
  annos = []
  persist()
  renderAnno()
})

document.addEventListener('keydown', (ev) => {
  if (editor || editMode || ev.target.closest?.('input, textarea') || mode === 'tall') return
  const mod = ev.metaKey || ev.ctrlKey
  if (selected !== -1 && annos[selected]) {
    const a = annos[selected]
    if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); removeSelected(); return }
    if (ev.key === 'Enter' && isTexty(a)) { ev.preventDefault(); editText(selected, false); return }
    if (mod && ev.key.toLowerCase() === 'd') { ev.preventDefault(); duplicate(); return }
    const nudge = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]
    if (nudge) {
      ev.preventDefault()
      const k = ev.shiftKey ? 10 : 1
      commit()
      shift(a, isTexty(a) ? 'body' : a.type === 'magnify' ? 'lens' : undefined, nudge[0] * k, nudge[1] * k)
      persist(); renderAnno(); return
    }
    if (ev.key === 'Escape') { selected = -1; renderAnno(); return }
  }
  if (mod && ev.key.toLowerCase() === 'z') { ev.preventDefault(); undo() }
  if (mod || ev.altKey || ev.shiftKey) return
  const key = KEY_TOOL[ev.key.toLowerCase()]
  if (key) setTool(key)
  if (ev.key === 'Escape') setTool('select')
})

// 빠른 설명 풍선: the browser's own title tooltip waits about a second and can't be sped up,
// so the title moves into data-tip and this one shows after 150 ms (mouse hover or keyboard focus).
const tip = document.createElement('div')
tip.className = 'tip'
tip.setAttribute('role', 'tooltip')
tip.hidden = true
document.body.appendChild(tip)
let tipTimer = null
function showTip(btn) {
  tip.textContent = btn.dataset.tip
  tip.hidden = false
  const b = btn.getBoundingClientRect()
  const w = tip.offsetWidth
  tip.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, b.left + b.width / 2 - w / 2))}px`
  tip.style.top = `${b.bottom + 8}px`
}
const hideTip = () => { clearTimeout(tipTimer); tip.hidden = true }
for (const btn of document.querySelectorAll('#toolrow button, #edit-toggle')) {
  const label = btn.getAttribute('title') || btn.getAttribute('aria-label')
  if (!label) continue
  btn.dataset.tip = label
  btn.removeAttribute('title')
  btn.addEventListener('pointerenter', (ev) => {
    if (ev.pointerType !== 'mouse') return // on touch a tap is a press, not a hover
    clearTimeout(tipTimer)
    tipTimer = setTimeout(() => showTip(btn), tip.hidden ? 150 : 0)
  })
  btn.addEventListener('pointerleave', hideTip)
  btn.addEventListener('pointerdown', hideTip)
  btn.addEventListener('focus', () => { if (btn.matches(':focus-visible')) showTip(btn) })
  btn.addEventListener('blur', hideTip)
}
addEventListener('scroll', hideTip, { passive: true })
