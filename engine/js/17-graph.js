// ---- 17 graph: 파일 그래프(graph.mjs가 코드에서 뽑은 지도)의 알약 그리기와 "누가 누구를 불러 쓰나" 따라가기 ----
// 자리는 빌드 때 이미 계산돼 들어온다. 여기서는 그리기와 마우스 반응만 한다.
// drawFile은 02-draw의 drawMap()이 처음 돌 때 불린다. 그래서 이 파일의 const를 쓰지 않는 함수 선언으로 둔다.

function drawFile(n, ni) {
  const w = nodeW(n)
  const g = el('g', { class: `node file lit-able${n.cycle ? ' in-cycle' : ''}${n.folded ? ' folded' : ''}`, tabindex: 0, role: 'button', 'data-id': n.id, 'aria-label': n.title, 'data-item': `nodes.${ni}` }, content)
  el('rect', { x: n.x, y: n.y, width: w, height: n.h, rx: n.h / 2, class: 'card pill' }, g)
  const dot = n.changed ? 14 : 0 // 바뀐 파일은 앞에 주황 점
  if (dot) el('circle', { cx: n.x + 16, cy: n.y + n.h / 2, r: 4, class: 'changed-dot' }, g)
  text(n.title, { x: n.x + (w + dot) / 2, y: n.y + n.h / 2 + 4.5, class: 'fname', 'text-anchor': 'middle', 'data-edit': `nodes.${ni}.title` }, g)
  nodeEls[n.id] = g
  g.addEventListener('click', () => { if (annoTool === 'select' && !editMode) { show(n.id); traceFile(n.id) } })
  g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); show(n.id); traceFile(n.id) } })
}

// 한 파일을 고르면: 그 파일이 불러 쓰는 선은 파랑(.out), 그 파일을 불러 쓰는 선은 주황(.in), 나머지는 흐리게
function traceFile(id) {
  svg.classList.toggle('trace', Boolean(id))
  for (const g of Object.values(nodeEls)) g.classList.remove('near', 'self')
  EDGES.forEach((e, i) => {
    const line = edgeEls[i]?.[0]
    if (!line) return
    const out = id && e.from === id
    const inn = id && e.to === id
    line.classList.toggle('out', Boolean(out))
    line.classList.toggle('in', Boolean(inn))
    if (out) nodeEls[e.to]?.classList.add('near')
    if (inn) nodeEls[e.from]?.classList.add('near')
  })
  if (id) nodeEls[id]?.classList.add('self')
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
