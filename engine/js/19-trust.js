// ---- 19 trust: 지도를 믿고 쓰게 돕는 것 — "N일 전 기준" 표시, 칸마다 "AI에게 물어볼 글 복사" ----
// askButton은 03-panels의 show()가 이 파일보다 먼저 부르므로 함수 선언으로 두고 이 파일의 const를 쓰지 않는다.

// 기준일: basis.date, 없으면 예전 지도처럼 meta 글 속 첫 날짜. HTML은 멈춘 파일이라 "며칠 전"은 여는 순간 계산한다.
function basisDate() {
  return DATA.basis?.date ?? (DATA.meta ?? []).join(' ').match(/\d{4}-\d{2}-\d{2}/)?.[0]
}
{
  const date = basisDate()
  const meta = document.getElementById('cm-meta')
  if (date) {
    const [y, m, d] = date.split('-').map(Number)
    const now = new Date()
    const days = Math.max(0, Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(y, m - 1, d)) / 864e5))
    const age = document.createElement('span')
    age.className = `age${days > 30 ? ' old' : ''}`
    age.textContent = days === 0 ? '오늘 기준' : days === 1 ? '어제 기준' : `${days}일 전 기준`
    if (days > 30) age.textContent += ' · 코드가 바뀌었을 수 있어요'
    age.title = `이 지도는 ${date}${DATA.basis?.commit ? ` (커밋 ${DATA.basis.commit})` : ''} 코드 기준으로 그렸어요. 지금 코드와 다를 수 있어요.`
    meta.prepend(age)
    meta.hidden = false
  }
}

function askButton(n) {
  return `<button type="button" class="ask-ai" data-ask="${esc(n.id)}" title="이 칸에 대해 AI에게 물어볼 글을 복사해요. ChatGPT·Claude·Gemini 채팅창에 붙여 넣으세요.">AI에게 물어볼 글 복사</button>`
}

const plain = (html) => { const t = document.createElement('div'); t.innerHTML = html; return t.textContent.replace(/\s+/g, ' ').trim() }
const pathsIn = (htmls) => [...new Set(htmls.flatMap((h) => [...h.matchAll(/<code>([^<]+)<\/code>/g)].map((m) => plain(m[1]))))]
  .filter((p) => /^[\w.@~\/*-]+$/.test(p) && (p.includes('/') || /\.\w{1,5}$/.test(p)))

function askPrompt(n) {
  const date = basisDate()
  const basis = date ? `${date}${DATA.basis?.commit ? ` · 커밋 ${DATA.basis.commit}` : ''}` : '모름'
  const list = (xs) => xs.map((x) => `- ${plain(x)}`).join('\n')
  const out = [
    `코드지도 "${DATA.title}"에서 "${n.title}"(${LANES[n.lane]?.name ?? ''}) 부분을 이해하고 싶어요.`,
    `지도 기준: ${basis} (지금 코드와 다를 수 있어요)`, '',
    `[${HEADS[0]}]`, plain(n.what), '', `[${HEADS[1]}]`, list(n.parts), '', `[${HEADS[2]}]`, list(n.notes),
  ]
  if (DATA.kind === 'graph' && n.file) {
    const { direct, far } = impactOf(n.id)
    const nm = (s) => [...s].map((x) => byId[x]?.title ?? x).join(', ') || '없음'
    out.push('', '[영향 범위] 이 파일을 고치면 영향 받을 수 있는 파일', `- 직접: ${nm(direct)}`, `- 건너서: ${nm(far)}`)
  }
  // 파일 그래프: 이 파일과 바로 이어진 파일의 경로(설명 첫 줄의 <code>). 손으로 그린 칸: 설명 속 경로와 mono 줄
  const near = n.file ? [n, ...EDGES.filter((e) => e.from === n.id || e.to === n.id).map((e) => byId[e.from === n.id ? e.to : e.from])].filter((x) => x && !x.outside) : []
  const files = n.file ? pathsIn(near.map((x) => x.what)) : pathsIn([n.what, ...n.parts, ...n.notes, n.mono?.includes('/') ? `<code>${esc(n.mono)}</code>` : ''])
  if (files.length) out.push('', '[먼저 읽을 파일]', ...files.map((f) => `- ${f}`))
  out.push('', '부탁: 위 파일을 먼저 읽고, 이 부분이 무엇을 하는지 쉬운 말로 설명해 주세요. 그다음 이 부분을 고칠 때 같이 확인해야 할 곳과 조심할 점을 알려 주세요.')
  return out.join('\n')
}

async function copyText(s) {
  try { await navigator.clipboard.writeText(s); return true } catch { /* file:// 등에서 막히면 옛 방식으로 */ }
  const t = document.createElement('textarea')
  t.value = s
  t.style.cssText = 'position:fixed;opacity:0'
  document.body.appendChild(t)
  t.select()
  let ok = false
  try { ok = document.execCommand('copy') } catch {}
  t.remove()
  return ok
}

spec.addEventListener('click', async (ev) => {
  const b = ev.target.closest('.ask-ai')
  if (!b || !byId[b.dataset.ask]) return
  const ok = await copyText(askPrompt(byId[b.dataset.ask]))
  toast(ok ? '복사했어요. AI 채팅창에 붙여 넣으세요.' : '복사하지 못했어요. 브라우저가 클립보드를 막았어요.')
})
