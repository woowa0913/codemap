// 코드지도 겹침 검사. 지도 HTML을 브라우저로 연 뒤 개발자 도구 콘솔에 붙여 넣거나,
// Playwright에서 page.evaluate(<이 파일 내용>)으로 돌린다. 빈 배열이면 통과.
// 검사: 칸 안 글자끼리 / 칸 밖으로 넘친 글자 / 꼬리표와 칸 / 칸끼리 / 꼬리표를 스치는 선(지나가거나 6px 이상 떨어져야 함)
// / 서로 다른 선이 같은 줄 위를 겹쳐 지나감(끝점에서 만나는 것은 괜찮음)
// 항상 100% 크기로 잰다: 폰처럼 많이 줄인 화면에서는 아주 작은 글자의 높이가 크게 잡혀 거짓 겹침이 나오기 때문.
(() => {
  const map = document.getElementById('map')
  const keepWidth = map.style.width
  map.style.width = `${map.viewBox.baseVal.width}px`
  try {
  const box = (e) => { const b = e.getBBox(); return { x: b.x, y: b.y, r: b.x + b.width, b: b.y + b.height } }
  const hit = (a, b) => a.x < b.r - 0.5 && b.x < a.r - 0.5 && a.y < b.b - 0.5 && b.y < a.b - 0.5
  const out = []
  const cards = [...document.querySelectorAll('#content .node')].map((g) => ({
    id: g.dataset.id,
    card: box(g.querySelector('.card')),
    texts: [...g.querySelectorAll('text')],
  }))
  for (const c of cards) {
    const tb = c.texts.map((t) => ({ s: t.textContent, ...box(t) }))
    tb.forEach((t, i) => {
      if (t.x < c.card.x + 4 || t.r > c.card.r - 4 || t.b > c.card.b - 2) out.push(`${c.id}: "${t.s}" 칸 밖으로 넘침`)
      for (let j = i + 1; j < tb.length; j++) if (hit(t, tb[j])) out.push(`${c.id}: "${t.s}" × "${tb[j].s}" 글자 겹침`)
    })
  }
  const chips = [...document.querySelectorAll('#content .chip-bg, #content .pill-bg')].map((r) => ({ s: r.parentNode.textContent, ...box(r) }))
  for (const ch of chips) for (const c of cards) if (hit(ch, c.card)) out.push(`꼬리표 "${ch.s}"가 칸 ${c.id}에 겹침`)
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) if (hit(cards[i].card, cards[j].card)) out.push(`칸 ${cards[i].id} × ${cards[j].id}`)
  for (const ch of chips) for (const p of document.querySelectorAll('#content path.flow')) {
    const L = p.getTotalLength()
    let inside = false
    let near = false
    for (let d = 0; d <= L; d += 2) {
      const pt = p.getPointAtLength(d)
      if (pt.x > ch.x && pt.x < ch.r && pt.y > ch.y && pt.y < ch.b) inside = true
      else if (pt.x > ch.x - 6 && pt.x < ch.r + 6 && pt.y > ch.y - 6 && pt.y < ch.b + 6) near = true
    }
    if (near && !inside) out.push(`선이 꼬리표 "${ch.s}"를 스침`)
  }
  // straight runs of each edge (paths are M/H/V/L); two edges on the same line for more than 4px read as one line
  const runs = [...document.querySelectorAll('#content path.flow')].flatMap((p, i) => {
    const segs = []
    let x = 0
    let y = 0
    for (const [, c, a, b] of p.getAttribute('d').matchAll(/([MLHV])\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+))?/g)) {
      const [nx, ny] = c === 'H' ? [+a, y] : c === 'V' ? [x, +a] : [+a, +b]
      if (c !== 'M') segs.push({ i, x1: Math.min(x, nx), x2: Math.max(x, nx), y1: Math.min(y, ny), y2: Math.max(y, ny), h: Math.abs(ny - y) < 0.5, v: Math.abs(nx - x) < 0.5 })
      x = nx
      y = ny
    }
    return segs
  })
  const seen = new Set()
  for (const a of runs) for (const b of runs) {
    if (a.i >= b.i) continue
    const shared = a.h && b.h && Math.abs(a.y1 - b.y1) < 2 ? Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)
      : a.v && b.v && Math.abs(a.x1 - b.x1) < 2 ? Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1) : 0
    const key = `${a.i}-${b.i}`
    if (shared > 4 && !seen.has(key)) { seen.add(key); out.push(`선 #${a.i} × 선 #${b.i}가 같은 자리를 겹쳐 지나감`) }
  }
  return out
  } finally {
    map.style.width = keepWidth
  }
})()
