// ---- 17 graph: 파일 그래프(graph.mjs가 코드에서 뽑은 지도)의 알약 그리기와 "누가 누구를 불러 쓰나" 따라가기 ----
// 자리는 빌드 때 이미 계산돼 들어온다. 여기서는 그리기와 마우스 반응만 한다.
// drawFile은 02-draw의 drawMap()이 처음 돌 때 불린다. 그래서 이 파일의 const를 쓰지 않는 함수 선언으로 둔다.

function drawFile(n, ni) {
  const w = nodeW(n)
  const g = el('g', { class: `node file lit-able${n.cycle ? ' in-cycle' : ''}${n.folded ? ' folded' : ''}${n.changed ? ' changed' : ''}`, tabindex: 0, role: 'button', 'data-id': n.id, 'aria-label': n.title, 'data-item': `nodes.${ni}` }, content)
  el('rect', { x: n.x, y: n.y, width: w, height: n.h, rx: n.h / 2, class: 'card pill' }, g)
  const dot = n.changed ? 14 : 0 // 바뀐 파일은 앞에 주황 점
  if (dot) el('circle', { cx: n.x + 16, cy: n.y + n.h / 2, r: 5, class: 'changed-dot' }, g)
  const mark = n.review?.length ? 18 : 0 // 점검 표시는 알약 오른쪽 끝 안에
  text(n.title, { x: n.x + (w + dot - mark) / 2, y: n.y + n.h / 2 + 4.5, class: 'fname', 'text-anchor': 'middle', 'data-edit': `nodes.${ni}.title` }, g)
  if (mark) drawReviewMark(n, w, g, n.h)
  // 마우스를 올리면 뜨는 짧은 설명: 주황 점·점검 표시가 무슨 뜻인지
  const tip = [n.title, n.changeNote && `주황 점: ${n.changeNote}`, ...(n.review ?? []).map((r) => `${reviewLook()[r.type].label}: ${r.text}`)].filter(Boolean)
  el('title', {}, g).textContent = tip.join('\n')
  nodeEls[n.id] = g
  g.addEventListener('click', () => { if (annoTool === 'select' && !editMode) { show(n.id); traceFile(n.id) } })
  g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); show(n.id); traceFile(n.id) } })
}

// 영향 범위: 이 파일을 고치면 영향 받을 수 있는 파일 = 이 파일을 불러 쓰는 파일, 그 파일을 불러 쓰는 파일 … (거꾸로 끝까지)
// 고리(A→B→A)가 있어도 한 번 본 파일은 다시 보지 않으니 멈춘다.
function impactOf(id) {
  const direct = new Set(EDGES.filter((e) => e.to === id && e.from !== id).map((e) => e.from))
  const all = new Set(direct)
  const queue = [...direct]
  while (queue.length) {
    const cur = queue.shift()
    for (const e of EDGES) if (e.to === cur && e.from !== id && !all.has(e.from)) { all.add(e.from); queue.push(e.from) }
  }
  return { direct, far: new Set([...all].filter((x) => !direct.has(x))), all }
}

// 한 파일을 고르면: 불러 쓰는 선은 파랑(.out), 나를 불러 쓰는 선은 주황(.in), 그 위로 이어지는 영향 범위는 옅은 주황 점선(.in-far)
function traceFile(id) {
  svg.classList.toggle('trace', Boolean(id))
  for (const g of Object.values(nodeEls)) g.classList.remove('near', 'self', 'far')
  const hit = id ? impactOf(id) : { all: new Set(), far: new Set() }
  EDGES.forEach((e, i) => {
    const line = edgeEls[i]?.[0]
    if (!line) return
    const out = id && e.from === id
    const inn = id && e.to === id
    line.classList.toggle('out', Boolean(out))
    line.classList.toggle('in', Boolean(inn))
    line.classList.toggle('in-far', Boolean(id && !inn && hit.all.has(e.from) && hit.all.has(e.to)))
    if (out) nodeEls[e.to]?.classList.add('near')
    if (inn) nodeEls[e.from]?.classList.add('near')
  })
  for (const f of hit.far) nodeEls[f]?.classList.add('far')
  if (id) nodeEls[id]?.classList.add('self')
}

// 설명 카드 아래 "영향 범위" 한 줄 (파일 그래프만)
function impactBlock(n) {
  if (DATA.kind !== 'graph' || !n.file) return ''
  const { direct, far } = impactOf(n.id)
  if (!direct.size) return '<div class="impact"><h3>영향 범위</h3><p>이 파일을 불러 쓰는 파일이 없어요. 고쳐도 이 폴더 안 다른 파일에는 바로 번지지 않아요.</p></div>'
  const names = (set) => [...set].slice(0, 12).map((x) => `<code>${esc(byId[x]?.title ?? x)}</code>`).join(' ') + (set.size > 12 ? ' …' : '')
  return `<div class="impact"><h3>영향 범위</h3><p>이 파일을 고치면 <b>${direct.size + far.size}개</b> 파일이 영향을 받을 수 있어요 (직접 ${direct.size} · 건너서 ${far.size}).</p>
    <p class="imp-list"><span class="imp-d">직접</span> ${names(direct)}</p>${far.size ? `<p class="imp-list"><span class="imp-f">건너서</span> ${names(far)}</p>` : ''}</div>`
}

if (DATA.kind === 'graph') {
  // 마우스를 올린 파일을 따라가고, 떼면 설명에 떠 있는 파일로 돌아간다
  svg.addEventListener('pointerover', (ev) => {
    if (annoTool !== 'select' || editMode) return
    const g = ev.target.closest?.('.node.file')
    if (g) traceFile(g.dataset.id)
  })
  svg.addEventListener('pointerleave', () => traceFile(byId[shownId]?.file ? shownId : null))
  if (byId[shownId]?.file) traceFile(shownId)
}
