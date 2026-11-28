// ---- 03 panels: 아래 설명 카드, 모든 칸 목록, 단계 꼬리표, 보기 방식 3가지 ----
const spec = document.getElementById('spec')
const byId = {}
const indexById = () => { for (const k of Object.keys(byId)) delete byId[k]; NODES.forEach((n) => { byId[n.id] = n }) }
indexById()
let shownId = null
// 설명 위치 버튼(카드 오른쪽 위)·펼치기 띠·너비 손잡이. 어느 것이 보일지는 CSS가 .wrap 클래스로 정하고, 누르기는 16-dock이 받는다
const DOCK_ICON = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
const SPEC_TOOLS = `<div class="spec-tools">
  <button data-dock="side" class="d-side" title="오른쪽 패널로" aria-label="설명을 오른쪽 패널로">${DOCK_ICON('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M14.5 4.5v15"/>')}</button>
  <button data-dock="folded" class="d-fold" title="패널 접기" aria-label="설명 패널 접기">${DOCK_ICON('<path d="M6 6l6 6-6 6M12 6l6 6-6 6"/>')}</button>
  <button data-dock="below" class="d-below" title="설명을 아래로" aria-label="설명을 지도 아래로">${DOCK_ICON('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 14.5h17"/>')}</button></div>`
const SPEC_EDGE = `<button data-dock="side" class="spec-open" title="설명 펼치기" aria-label="설명 패널 펼치기">${DOCK_ICON('<path d="M18 6l-6 6 6 6M12 6l-6 6 6 6"/>')}</button><div class="spec-grip" title="끌어서 너비 조절 · 두 번 눌러 처음 너비"></div>`
// 설명 칸 제목 세 개. 파일 그래프는 "파일 / 연결 / 알아둘 점"처럼 지도가 바꿔 쓴다
const HEADS = DATA.heads ?? ['하는 일', '들어 있는 것', '알아둘 점']
const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')

function show(id) {
  const n = byId[id]
  if (!n) return
  const lane = LANES[n.lane]
  shownId = id
  document.querySelectorAll('.node').forEach((g) => g.classList.toggle('on', g.dataset.id === id))
  spec.innerHTML = `
    <header>
      <h2>${esc(n.title)}</h2>
      <span class="where" style="background:${lane.tint};color:${lane.ink}">${esc(lane.name)}</span>
      ${n.pending ? '<span class="state">준비 중</span>' : ''}
      ${n.guess ? '<span class="state">추정</span>' : ''}
      ${n.owner ? `<span class="owner">담당 ${esc(n.owner)}</span>` : ''}
      ${askButton(n)}
      ${SPEC_TOOLS}
    </header>
    ${SPEC_EDGE}
    ${drillButton(n)}
    <div><h3>${HEADS[0]}</h3><p>${n.what}</p></div>
    <div><h3>${HEADS[1]}</h3><ul>${n.parts.map((p) => `<li>${p}</li>`).join('')}</ul>
      <h3>${HEADS[2]}</h3><ul>${n.notes.map((p) => `<li>${p}</li>`).join('')}</ul></div>
    ${reviewBlock(n)}
    ${impactBlock(n)}`
  store.set('last', id)
}

const index = document.getElementById('index')
function renderIndex() {
  index.replaceChildren()
  NODES.forEach((n) => {
    const li = document.createElement('li')
    const b = document.createElement('button')
    b.innerHTML = `<b>${esc(n.title)}</b><small>${esc(LANES[n.lane].name)}</small>`
    b.addEventListener('click', () => {
      show(n.id)
      spec.scrollIntoView({ behavior: smooth(), block: 'nearest' })
    })
    li.appendChild(b)
    index.appendChild(li)
  })
}
renderIndex()

let mode = 'one'
let step = 0

const legend = document.getElementById('legend')
STEPS.forEach((st, i) => {
  const b = document.createElement('button')
  b.innerHTML = `<i class="dot" style="background:var(--s${st.n})">${st.n}</i>${st.title}`
  b.addEventListener('click', () => { step = i; setMode('step') })
  legend.appendChild(b)
})

function paintStep() {
  const st = STEPS[step]
  svg.classList.toggle('focus', mode === 'step')
  svg.querySelectorAll('.lit').forEach((x) => x.classList.remove('lit'))
  legend.querySelectorAll('button').forEach((b) => b.removeAttribute('aria-current'))
  legend.querySelectorAll('button').forEach((b, i) => { if (mode === 'step' && i === step) b.setAttribute('aria-current', 'step') })
  if (mode !== 'step') return
  st.nodes.forEach((id) => nodeEls[id].classList.add('lit'))
  st.edges.forEach((i) => edgeEls[i].forEach((x) => x.classList.add('lit')))
  ;(st.extra ?? []).forEach((id) => extraEls[id]?.classList.add('lit'))
  document.getElementById('stepcap').innerHTML = `<i class="dot" style="background:var(--s${st.n})">${st.n}</i> <b>${st.title}</b>${st.cap}<small>${step + 1} / ${STEPS.length}</small>`
  document.getElementById('prev').disabled = step === 0
  document.getElementById('next').disabled = step === STEPS.length - 1
  show(st.nodes[st.nodes.length - 1])
}

// 세로로 길게: one band per step, top to bottom (폰용)
const tall = document.getElementById('tall')
function renderTall() {
  tall.replaceChildren()
  STEPS.forEach((st, i) => {
    if (i) {
      const link = document.createElement('div')
      link.className = 'vlink'
      link.innerHTML = `<i style="--c:var(--s${st.n})"></i>`
      tall.appendChild(link)
    }
    const box = document.createElement('article')
    box.className = 'vstep'
    box.innerHTML = `<h3><i class="dot" style="background:var(--s${st.n})">${st.n}</i>${st.title}</h3><p>${st.cap}</p><div class="vcards"></div>`
    const cards = box.querySelector('.vcards')
    st.nodes.forEach((id) => {
      const n = byId[id]
      const c = document.createElement('button')
      c.className = 'vcard'
      c.innerHTML = `<span class="vi" style="background:${tints[n.tint]}"><svg viewBox="0 0 24 24" style="stroke:${iconInk[n.tint]}">${ICONS[n.icon] ?? ''}</svg></span><b>${esc(n.title)}</b>${n.drill && LEVELS[n.drill] ? '<span class="vdrill">안으로 ↘</span>' : ''}<span class="vd">${esc(n.lines.map(lineText).join(' · '))}</span>`
      c.addEventListener('click', () => {
        show(id)
        spec.scrollIntoView({ behavior: smooth(), block: 'nearest' })
      })
      cards.appendChild(c)
    })
    tall.appendChild(box)
  })
}
renderTall()
// after 코드지도 편집: titles and lines may have changed
function refreshPanels() {
  indexById()
  renderIndex()
  renderTall()
  if (shownId) show(shownId)
}

function setMode(m) {
  if (m !== 'one' && editMode) exitEdit() // 편집은 한 장 보기에서만
  mode = m
  document.querySelectorAll('.modes button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === m)))
  document.querySelector('.view-map').hidden = m === 'tall'
  document.getElementById('toolrow').hidden = m === 'tall'
  if (m !== 'tall' && typeof fit === 'function' && fitted) fit()
  tall.hidden = m !== 'tall'
  document.getElementById('stepbar').hidden = m !== 'step'
  paintStep()
  if (m !== 'tall') renderAnno() // text widths need the map on screen
  store.set('mode', m)
}
document.querySelectorAll('.modes button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)))
document.getElementById('prev').addEventListener('click', () => { step = Math.max(0, step - 1); paintStep() })
document.getElementById('next').addEventListener('click', () => { step = Math.min(STEPS.length - 1, step + 1); paintStep() })
document.addEventListener('keydown', (ev) => {
  if (mode !== 'step' || ev.target.closest?.('input, textarea') || selected !== -1) return // arrows nudge a selected mark instead
  if (ev.key === 'ArrowRight') document.getElementById('next').click()
  if (ev.key === 'ArrowLeft') document.getElementById('prev').click()
})

const lastNode = store.get('last')
show(byId[lastNode] ? lastNode : byId[DATA.start] ? DATA.start : NODES[0].id)
