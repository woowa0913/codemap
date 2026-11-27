// ---- 07 export: 캡처(PNG + 클립보드)와 PDF(A4 가로 한 장) ----
let exporting = false
const toastEl = document.getElementById('toast')
let toastTimer = null
function toast(msg) {
  toastEl.textContent = msg
  toastEl.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toastEl.hidden = true }, 2600)
}

const STYLE_PROPS = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'font-family', 'font-size', 'font-weight', 'letter-spacing', 'writing-mode', 'text-anchor', 'dominant-baseline', 'display', 'visibility']
/** The map as a standalone SVG: CSS variables and classes resolved into inline styles, so it draws the same as an image. */
function standaloneSvg(scale) {
  exporting = true
  const keepSel = selected
  selected = -1
  renderAnno()
  const clone = svg.cloneNode(true)
  const src = [svg, ...svg.querySelectorAll('*')]
  const dst = [clone, ...clone.querySelectorAll('*')]
  src.forEach((node, i) => {
    const cs = getComputedStyle(node)
    const style = STYLE_PROPS.map((k) => `${k}:${cs.getPropertyValue(k)}`).join(';')
    dst[i].setAttribute('style', `${style};animation:none;transition:none`)
    dst[i].removeAttribute('class')
  })
  clone.querySelector('#edit-layer')?.replaceChildren() // 편집 손잡이는 캡처에 넣지 않음
  clone.setAttribute('xmlns', NS)
  clone.setAttribute('width', String(VIEW_W * scale))
  clone.setAttribute('height', String(VIEW_H * scale))
  selected = keepSel
  exporting = false
  renderAnno()
  return new XMLSerializer().serializeToString(clone)
}
async function renderPng(scale = 2) {
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(standaloneSvg(scale))}`
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = VIEW_W * scale
  canvas.height = VIEW_H * scale
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = getComputedStyle(document.body).backgroundColor
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0)
  return canvas
}
/** claude.ai viewer: ask through the downloads capability; a plain file on disk: an ordinary download link. */
async function saveFile(filename, blob) {
  const dl = window.claude?.use ? await window.claude.use('downloads') : null
  if (dl) {
    try {
      await dl.save({ filename, data: blob })
      return 'saved'
    } catch (error) {
      if (error?.code === 'declined') return 'declined'
      console.warn('[save]', error?.code, error?.message)
      return 'failed'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
  return 'saved'
}
const toBlob = (canvas, type) => new Promise((ok) => canvas.toBlob(ok, type))

document.getElementById('cap-png').addEventListener('click', async () => {
  closeEditor(true)
  try {
    const canvas = await renderPng(2)
    const blob = await toBlob(canvas, 'image/png')
    let copied = false
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      copied = true
    } catch { /* some viewers refuse image clipboard writes; the file save still works */ }
    const saved = await saveFile(`${DATA.fileName || DATA.title}.png`, blob)
    toast(copied && saved === 'saved' ? '이미지를 복사하고 저장했어요' : copied ? '이미지를 복사했어요' : saved === 'saved' ? '이미지를 저장했어요' : saved === 'declined' ? '저장을 취소했어요' : '여기서는 저장할 수 없어요')
  } catch (error) {
    console.error('[capture]', error)
    toast('캡처하지 못했어요. 다시 해 주세요.')
  }
})

let jspdfReady = null
const loadJsPdf = () =>
  (jspdfReady ??= new Promise((ok, fail) => {
    const s = document.createElement('script')
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
    s.onload = () => ok(window.jspdf.jsPDF)
    s.onerror = () => { jspdfReady = null; fail(new Error('jsPDF load failed')) }
    document.head.appendChild(s)
  }))
document.getElementById('cap-pdf').addEventListener('click', async () => {
  closeEditor(true)
  toast('PDF를 만드는 중…')
  try {
    const [JsPDF, canvas] = await Promise.all([loadJsPdf(), renderPng(2)])
    // A4 landscape with a small margin, the map scaled to fit
    const pdf = new JsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' })
    const pw = pdf.internal.pageSize.getWidth()
    const ph = pdf.internal.pageSize.getHeight()
    const m = 24
    const k = Math.min((pw - m * 2) / canvas.width, (ph - m * 2) / canvas.height)
    const w = canvas.width * k
    const h = canvas.height * k
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', (pw - w) / 2, (ph - h) / 2, w, h)
    const saved = await saveFile(`${DATA.fileName || DATA.title}.pdf`, pdf.output('blob'))
    toast(saved === 'saved' ? 'PDF를 저장했어요' : saved === 'declined' ? '저장을 취소했어요' : '여기서는 저장할 수 없어요')
  } catch (error) {
    console.error('[pdf]', error)
    toast('PDF를 만들지 못했어요. 인터넷 연결을 확인해 주세요.')
  }
})
