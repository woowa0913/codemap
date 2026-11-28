// ---- 18 drill: 눌러서 들어가기 — 전체도 → 상세도 → 파일 그래프. 길 표시, 들어가는 움직임, Esc·뒤로 가기 ----
// 단계는 주소 끝 #/<단계 id>로 정한다. 단계가 바뀌면 페이지를 다시 연다(01-core 참고).
// drawDrillMark·drillButton은 이 파일이 돌기 전(02·03)에 불리므로 함수 선언으로 두고 이 파일의 const를 쓰지 않는다.

// 칸 오른쪽 위 모서리에 걸친 작은 "안으로" 동그라미. 누르면 바로 들어간다.
function drawDrillMark(n, w, g) {
  const m = el('g', { class: 'drill-mark', role: 'button', 'aria-label': `${n.title} 안으로 들어가기` }, g)
  el('title', {}, m).textContent = '안으로 들어가기'
  el('circle', { cx: n.x + w - 2, cy: n.y + 2, r: 13 }, m)
  el('path', { d: `M${n.x + w - 7} ${n.y - 3} l9 9 M${n.x + w + 2} ${n.y + 1} v5 h-5` }, m)
  m.addEventListener('click', (ev) => {
    if (annoTool !== 'select' || editMode) return
    ev.stopPropagation()
    goLevel(n.drill, n.id)
  })
}

function drillButton(n) {
  const to = n.drill && LEVELS[n.drill]
  if (!to) return ''
  const what = to.kind === 'graph' ? '파일 그래프 보기' : '안으로 들어가기'
  return `<button class="drill-go" data-drill="${esc(n.drill)}" data-from="${esc(n.id)}">${what}<span aria-hidden="true">↘</span></button>`
}

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// 누른 칸 쪽으로 확대되며 사라진 뒤 새 단계를 연다. 새 페이지는 살짝 나타난다(sessionStorage 표시).
function goLevel(level, fromId) {
  if (!LEVELS[level] || level === LEVEL) return
  const target = level === ROOT ? '' : `#/${encodeURIComponent(level)}`
  const card = fromId && nodeEls[fromId]?.querySelector('.card')
  try { sessionStorage.setItem('codemap:enter', level) } catch {}
  if (card && !reduceMotion()) {
    const box = card.getBoundingClientRect()
    const area = scroller.getBoundingClientRect()
    scroller.style.transformOrigin = `${box.left + box.width / 2 - area.left}px ${box.top + box.height / 2 - area.top}px`
    scroller.classList.add('zooming-in')
    setTimeout(() => navigate(target), 260)
  } else navigate(target)
}
function navigate(hash) {
  if (hash) location.hash = hash
  else window.history.pushState(null, '', location.pathname + location.search)
  location.reload()
}

// 브라우저 뒤로·앞으로: 주소의 단계가 지금과 다르면 다시 연다
window.addEventListener('hashchange', () => {
  const lv = (decodeURIComponent(location.hash.slice(1)).split('&').find((p) => p.startsWith('/')) ?? '').slice(1)
  if ((LEVELS[lv] ? lv : ROOT) !== LEVEL) location.reload()
})
window.addEventListener('popstate', () => { if (!location.hash && LEVEL !== ROOT) location.reload() })

spec.addEventListener('click', (ev) => {
  const b = ev.target.closest('.drill-go')
  if (b) goLevel(b.dataset.drill, b.dataset.from)
})
// 칸을 두 번 누르면 들어간다 (편집 중에는 글 고치기라서 제외)
svg.addEventListener('dblclick', (ev) => {
  if (annoTool !== 'select' || editMode) return
  const n = byId[ev.target.closest?.('.node')?.dataset.id]
  if (n?.drill) goLevel(n.drill, n.id)
})
// Esc = 한 단계 위로. 표시를 고르고 있거나, 도구·편집·글 입력 중이면 그쪽 Esc가 먼저다(그래서 capture로 먼저 살핀다).
window.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape' || !PARENTS[LEVEL]) return
  if (editMode || annoTool !== 'select' || selected !== -1 || !paintPop.hidden) return
  if (ev.target.closest?.('input, textarea, [contenteditable="true"]')) return
  if (document.querySelector('.ask-menu:not([hidden])')) return // AI 메뉴가 열려 있으면 Esc는 메뉴 닫기
  goLevel(PARENTS[LEVEL].parent)
}, true)

if (BUNDLE.levels) document.title = DATA.title
const goUp = () => PARENTS[LEVEL] && goLevel(PARENTS[LEVEL].parent)
const levelLink = (lv, from) => {
  const a = document.createElement('a')
  a.href = lv === ROOT ? '#' : `#/${encodeURIComponent(lv)}`
  a.textContent = LEVELS[lv].crumb ?? LEVELS[lv].title
  a.addEventListener('click', (ev) => { ev.preventDefault(); goLevel(lv, from) })
  return a
}
// 제목 앞 파비콘: 하위 단계에서는 누르면 한 단계 위로 (Esc와 같음)
{
  const title = document.getElementById('cm-title')
  const icon = document.createElement(PARENTS[LEVEL] ? 'button' : 'span')
  icon.className = 'title-icon'
  icon.innerHTML = `<img src="${esc(document.querySelector('link[rel="icon"]')?.href ?? '')}" alt="">`
  if (PARENTS[LEVEL]) {
    icon.type = 'button'
    icon.title = '한 단계 위로 (Esc)'
    icon.setAttribute('aria-label', '한 단계 위로')
    icon.addEventListener('click', goUp)
  }
  title.prepend(icon)
}
// 제목 옆 작은 ?: 마우스를 올리거나 누르면 지도 설명(lede)이 뜬다. 설명 문단이 차지하던 줄을 아낀다
{
  const lede = document.getElementById('cm-lede')
  if (lede.textContent.trim()) {
    const help = document.createElement('span')
    help.className = 'lede-help'
    help.innerHTML = `<button type="button" aria-label="이 지도 설명" aria-describedby="lede-pop">?</button><span role="tooltip" id="lede-pop" class="lede-pop">${esc(lede.textContent)}</span>`
    document.getElementById('cm-title').appendChild(help)
    lede.hidden = true
  }
}
// 제목 옆: 더 깊게 볼 수 있는 하위 단계 링크
const children = Object.keys(PARENTS).filter((lv) => PARENTS[lv].parent === LEVEL)
if (children.length) {
  const deeper = document.createElement('span')
  deeper.className = 'deeper'
  deeper.innerHTML = '<span class="deeper-label">더 깊게 보기</span>'
  for (const lv of children) {
    const a = levelLink(lv, PARENTS[lv].node)
    a.insertAdjacentHTML('beforeend', '<span aria-hidden="true"> ↘</span>')
    deeper.appendChild(a)
  }
  document.getElementById('cm-title').appendChild(deeper)
}
// 제목 위 한 줄 (하위 단계만): 길 표시 › 지금 단계 · [Esc 한 단계 위로] 버튼
if (PARENTS[LEVEL]) {
  const nav = document.createElement('nav')
  nav.className = 'crumbs'
  nav.setAttribute('aria-label', '지도 단계')
  const chain = [LEVEL]
  while (PARENTS[chain[0]] && chain.length < 20) chain.unshift(PARENTS[chain[0]].parent)
  chain.forEach((lv, i) => {
    if (i) nav.insertAdjacentHTML('beforeend', '<span class="sep" aria-hidden="true">›</span>')
    if (lv === LEVEL) nav.insertAdjacentHTML('beforeend', `<b aria-current="page">${esc(LEVELS[lv].crumb ?? LEVELS[lv].title)}</b>`)
    else nav.appendChild(levelLink(lv))
  })
  const up = document.createElement('button')
  up.type = 'button'
  up.className = 'esc-btn'
  up.innerHTML = '<kbd>Esc</kbd> 한 단계 위로'
  up.addEventListener('click', goUp)
  nav.appendChild(up)
  document.getElementById('cm-title').before(nav)
}
try {
  if (sessionStorage.getItem('codemap:enter') === LEVEL && !reduceMotion()) {
    scroller.classList.add('arriving')
    requestAnimationFrame(() => requestAnimationFrame(() => scroller.classList.remove('arriving')))
  }
  sessionStorage.removeItem('codemap:enter')
} catch {}
