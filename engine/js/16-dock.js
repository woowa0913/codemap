// ---- 16 dock: 설명 카드 위치 — 아래(기본) / 오른쪽 패널 / 접은 패널, 패널 너비 끌어 조절 ----
// 버튼은 설명 카드 오른쪽 위(03-panels의 SPEC_TOOLS). 카드 내용은 칸을 누를 때마다 새로 그려지므로 누르기는 spec에서 한꺼번에 받는다.
// 넓은 화면(1100px 이상)에서만 바뀐다. 좁으면 CSS가 버튼을 숨기고 늘 아래에 둔다.
const wrapEl = document.querySelector('.wrap')
const DOCKS = ['below', 'side', 'folded']
const wideScreen = matchMedia('(min-width: 1100px)')

function setDock(d) {
  const dock = DOCKS.includes(d) ? d : 'below'
  wrapEl.classList.toggle('side', dock !== 'below')
  wrapEl.classList.toggle('folded', dock === 'folded')
  shared.set('dock', dock)
  if (fitted) fit() // the map box just got narrower or wider
}
spec.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-dock]')
  if (b) setDock(b.dataset.dock)
})

// 패널 왼쪽 가장자리를 끌면 너비가 바뀐다. 두 번 누르면 처음 너비.
const clampSide = (w) => Math.round(Math.min(Math.max(w, 280), Math.max(280, innerWidth * 0.55)))
const setSideW = (w) => wrapEl.style.setProperty('--side-w', `${clampSide(w)}px`)
let grip = null
spec.addEventListener('pointerdown', (ev) => {
  if (!ev.target.closest('.spec-grip') || !wideScreen.matches) return
  ev.preventDefault()
  grip = { x0: ev.clientX, w0: spec.getBoundingClientRect().width }
  spec.setPointerCapture(ev.pointerId)
  wrapEl.classList.add('resizing')
})
spec.addEventListener('pointermove', (ev) => {
  if (!grip) return
  setSideW(grip.w0 + grip.x0 - ev.clientX)
  if (fitted) fit()
})
// Double press is counted here: pointer capture sends dblclick to #spec, not to the grip.
let lastGripTap = 0
const endGrip = (ev) => {
  if (!grip) return
  const still = Math.abs(ev.clientX - grip.x0) < 3
  grip = null
  wrapEl.classList.remove('resizing')
  if (still && ev.timeStamp - lastGripTap < 400) {
    wrapEl.style.removeProperty('--side-w')
    shared.del('side-w')
    if (fitted) fit()
    lastGripTap = 0
    return
  }
  lastGripTap = still ? ev.timeStamp : 0
  if (!still) shared.set('side-w', String(Math.round(spec.getBoundingClientRect().width)))
}
spec.addEventListener('pointerup', endGrip)
spec.addEventListener('pointercancel', endGrip)

const savedSideW = Number(shared.get('side-w'))
if (savedSideW > 0) setSideW(savedSideW)
setDock(shared.get('dock'))
