// ---- 20 review: 오류 위험(!) · 고치면 좋음(+) · 더 빠르게(번개) 표시, 지도 위 "기호 설명" 줄 ----
// review: [{ type: 'risk' | 'fix' | 'speed', text, by: 'auto'(코드에서 센 사실) | 'ai'(AI 의견, 틀릴 수 있음) }]
// drawReviewMark·reviewBlock은 02·03이 이 파일보다 먼저 부르므로, 표까지 모두 함수 선언으로 둔다(const·var는 그때 아직 비어 있음).
function reviewLook() { return {
  risk: { label: '오류 위험', color: 'var(--s6)', glyph: 'M0 -4.2v4.6M0 3.4v.4' },
  fix: { label: '고치면 좋음', color: 'var(--s1)', glyph: 'M-3.6 0h7.2M0 -3.6v7.2' },
  speed: { label: '더 빠르게', color: 'var(--s2)', glyph: 'M1 -4.5L-2.6 .6H.4L-.8 4.5L2.8 -.6H-.2z' },
} }
function reviewOrder() { return ['risk', 'fix', 'speed'] }

// 칸: 오른쪽 아래 모서리에 걸친 작은 동그라미들 / 알약: 오른쪽 끝 안에 가장 급한 것 하나 (글자가 아니라 그림이라 겹침 검사의 글자 넘침과 무관)
function drawReviewMark(n, w, g, h) {
  const types = reviewOrder().filter((t) => n.review.some((r) => r.type === t))
  const shown = n.file ? types.slice(0, 1) : types
  const m = el('g', { class: 'review-mark' }, g)
  shown.forEach((t, i) => {
    const cx = n.file ? n.x + w - 15 : n.x + w - 16 - i * 22
    const cy = n.file ? n.y + h / 2 : n.y + h
    el('circle', { cx, cy, r: n.file ? 8 : 9.5, fill: reviewLook()[t].color, class: 'rv-dot' }, m)
    el('path', { d: reviewLook()[t].glyph, transform: `translate(${cx} ${cy})`, class: `rv-glyph${t === 'speed' ? ' fill' : ''}` }, m)
  })
  if (!n.file) el('title', {}, m).textContent = n.review.map((r) => `${reviewLook()[r.type].label}: ${plainText(r.text)}`).join('\n')
}
function plainText(html) { const t = document.createElement('div'); t.innerHTML = html; return t.textContent }

function reviewBlock(n) {
  if (!n.review?.length) return ''
  const ai = n.review.some((r) => r.by !== 'auto')
  const items = [...n.review].sort((a, b) => reviewOrder().indexOf(a.type) - reviewOrder().indexOf(b.type))
    .map((r) => `<li><span class="rv-tag rv-${r.type}">${reviewLook()[r.type].label}</span>${r.text}${r.by === 'auto' ? '' : ' <small class="rv-ai">AI 의견</small>'}</li>`).join('')
  const head = ai ? '점검 <small>AI가 코드를 읽고 낸 의견이 섞여 있어요. 틀릴 수 있어요.</small>' : '점검 <small>코드에서 자동으로 센 것</small>'
  return `<div class="review"><h3>${head}</h3><ul>${items}</ul></div>`
}

// 지도 위 한 줄 기호 설명: 이 지도에 실제로 나오는 것만
{
  const keys = []
  const types = reviewOrder().filter((t) => NODES.some((n) => n.review?.some((r) => r.type === t)))
  if (DATA.kind === 'graph') {
    keys.push('<span class="k-line k-out"></span>불러 씀', '<span class="k-line k-in"></span>나를 불러 씀', '<span class="k-line k-far"></span>건너서 영향')
    if (EDGES.some((e) => e.cycle)) keys.push('<span class="k-line k-cyc"></span>서로 불러 쓰는 고리')
    if (DATA.changedKey) keys.push(`<span class="k-dot"></span>${esc(DATA.changedKey)}`)
  }
  for (const t of types) keys.push(`<svg class="k-rv" viewBox="-10 -10 20 20" aria-hidden="true"><circle r="9" fill="${reviewLook()[t].color}"/><path d="${reviewLook()[t].glyph}" class="rv-glyph${t === 'speed' ? ' fill' : ''}"/></svg>${reviewLook()[t].label}`)
  if (keys.length) {
    const row = document.createElement('p')
    row.className = 'map-key'
    row.innerHTML = `<b>기호</b>${keys.map((k) => `<span>${k}</span>`).join('')}`
    document.querySelector('.diagram-wrap').before(row)
  }
}
