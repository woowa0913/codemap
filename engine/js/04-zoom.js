// ---- 04 zoom: − + 버튼, 막대, 폰 핀치, 트랙패드 핀치(ctrl+휠) ----
const scroller = document.getElementById('diagram')
const range = document.getElementById('zoom-range')
const zoomVal = document.getElementById('zoom-val')
let zoom = 1
let fitted = true // follows the box width until the viewer zooms by hand
// 맞춤: 상자 너비를 꽉 채운다 (넓은 화면에서도 양옆이 비지 않게 1.5배까지)
const fitZoom = () => Math.max(0.2, Math.min(1.5, (scroller.clientWidth || VIEW_W) / VIEW_W))

/** z: 1 = natural size. (ax, ay): point inside the box that stays put while zooming. */
function setZoom(z, ax = scroller.clientWidth / 2, ay = scroller.clientHeight / 2) {
  z = Math.max(0.2, Math.min(2, z))
  const ratio = z / zoom
  const sx = (scroller.scrollLeft + ax) * ratio - ax
  const sy = (scroller.scrollTop + ay) * ratio - ay
  zoom = z
  svg.style.width = `${Math.round(VIEW_W * z)}px`
  scroller.scrollLeft = sx
  scroller.scrollTop = sy
  range.value = String(Math.round(z * 100))
  zoomVal.textContent = `${Math.round(z * 100)}%`
  svg.dispatchEvent(new Event('codemap:zoom')) // handles keep their on-screen size
}
const fit = () => { fitted = true; setZoom(fitZoom()); scroller.scrollLeft = 0; scroller.scrollTop = 0 }
document.getElementById('zoom-in').addEventListener('click', () => { fitted = false; setZoom(zoom * 1.2) })
document.getElementById('zoom-out').addEventListener('click', () => { fitted = false; setZoom(zoom / 1.2) })
document.getElementById('zoom-fit').addEventListener('click', fit)
range.addEventListener('input', () => { fitted = false; setZoom(Number(range.value) / 100) })
window.addEventListener('resize', () => { if (fitted) fit() })

const local = (x, y) => { const r = scroller.getBoundingClientRect(); return [x - r.left, y - r.top] }
scroller.addEventListener('wheel', (ev) => {
  if (!ev.ctrlKey) return // plain wheel scrolls; trackpad pinch arrives as ctrl+wheel
  ev.preventDefault()
  fitted = false
  setZoom(zoom * Math.exp(-ev.deltaY * 0.01), ...local(ev.clientX, ev.clientY))
}, { passive: false })

let pinch = null
const gap = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
scroller.addEventListener('touchstart', (ev) => {
  if (ev.touches.length === 2) pinch = { d: gap(ev.touches), z: zoom }
}, { passive: true })
scroller.addEventListener('touchmove', (ev) => {
  if (!pinch || ev.touches.length !== 2) return
  ev.preventDefault() // keep the page itself from zooming
  fitted = false
  const [a, b] = ev.touches
  setZoom(pinch.z * (gap(ev.touches) / pinch.d), ...local((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2))
}, { passive: false })
scroller.addEventListener('touchend', (ev) => { if (ev.touches.length < 2) pinch = null })
// iOS Safari: stop its own page zoom gesture over the map
scroller.addEventListener('gesturestart', (ev) => ev.preventDefault())
fit()
