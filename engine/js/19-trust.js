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

// 설명 카드 제목 아래 눈에 띄는 버튼 + ? 설명. 처음 한 번은 "새 기능" 표시(누르면 사라짐, 모든 단계가 같이 기억)
function askButton(n) {
  const fresh = shared.get('ask-seen') ? '' : ' fresh'
  return `<span class="ask-wrap"><button type="button" class="ask-ai${fresh}" data-ask="${esc(n.id)}" aria-haspopup="menu" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>AI에게 묻기<span class="caret" aria-hidden="true">▾</span></button>
    <span class="ask-help" tabindex="0" aria-label="AI에게 묻기 설명">?<span class="ask-tip" role="tooltip">이 칸의 설명·관련 파일·영향 범위를 질문 글로 만들어 Claude·ChatGPT·Gemini에 보내요. 답은 그 AI 화면에서 나와요.</span></span></span>`
}

const plain = (html) => { const t = document.createElement('div'); t.innerHTML = html; return t.textContent.replace(/\s+/g, ' ').trim() }
const pathsIn = (htmls) => [...new Set(htmls.flatMap((h) => [...h.matchAll(/<code>([^<]+)<\/code>/g)].map((m) => plain(m[1]))))]
  .filter((p) => /^[\w.@~\/*-]+$/.test(p) && (p.includes('/') || /\.\w{1,5}$/.test(p)))

// 줄 이름이 이미 괄호로 싸여 있으면((바로 안)) 다시 싸지 않는다
const laneTag = (name) => (!name ? '' : /^\(.*\)$/.test(name) ? ` ${name}` : `(${name})`)

function askPrompt(n) {
  const date = basisDate()
  const basis = date ? `${date}${DATA.basis?.commit ? ` · 커밋 ${DATA.basis.commit}` : ''}` : '모름'
  const list = (xs) => xs.map((x) => `- ${plain(x)}`).join('\n')
  const out = [
    `코드지도 "${DATA.title}"에서 "${n.title}"${laneTag(LANES[n.lane]?.name)} 부분을 이해하고 싶어요.`,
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

// AI 고르기 메뉴. 주소에 질문을 실어 여는 방식은 각 서비스가 공식으로 약속한 기능이 아니라서, 언제나 클립보드에도 같이 넣어 둔다.
const AI_SITES = [
  { id: 'claude', name: 'Claude', url: (q) => `https://claude.ai/new?q=${q}`, home: 'https://claude.ai/new' },
  { id: 'chatgpt', name: 'ChatGPT', url: (q) => `https://chatgpt.com/?q=${q}`, home: 'https://chatgpt.com/' },
  { id: 'gemini', name: 'Gemini', home: 'https://gemini.google.com/app' }, // 질문을 실어 여는 주소가 없음 → 복사 후 열기
]
const askMenu = document.createElement('div')
askMenu.className = 'ask-menu'
askMenu.setAttribute('role', 'menu')
askMenu.hidden = true
askMenu.innerHTML = `${AI_SITES.map((a) => `<button type="button" role="menuitem" data-ai="${a.id}"><b>${a.name}</b><small>${a.url ? '질문을 채워서 열기' : '복사해 두고 열기 · ⌘V로 붙여 넣기'}</small></button>`).join('')}
  <button type="button" role="menuitem" data-ai="copy"><b>복사만 하기</b><small>원하는 곳에 붙여 넣기</small></button>
  <p>칸 설명과 파일 경로가 그 AI 서비스로 보내져요. 회사 코드라면 괜찮은지 먼저 확인하세요. 로그인은 그 사이트에서 해요.</p>`
document.body.appendChild(askMenu)
let askFor = null
const closeAsk = () => { askMenu.hidden = true; spec.querySelector('.ask-ai')?.setAttribute('aria-expanded', 'false') }
function openAsk(btn) {
  askFor = btn.dataset.ask
  shared.set('ask-seen', '1')
  btn.classList.remove('fresh')
  const r = btn.getBoundingClientRect()
  askMenu.hidden = false
  askMenu.style.left = `${Math.max(8, Math.min(r.left + scrollX, scrollX + innerWidth - askMenu.offsetWidth - 8))}px`
  askMenu.style.top = `${r.bottom + scrollY + 6}px`
  btn.setAttribute('aria-expanded', 'true')
  askMenu.querySelector('button').focus()
}
spec.addEventListener('click', (ev) => {
  const b = ev.target.closest('.ask-ai')
  if (!b || !byId[b.dataset.ask]) return
  if (askMenu.hidden) openAsk(b)
  else closeAsk()
})
askMenu.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-ai]')
  if (!b || !byId[askFor]) return
  const prompt = askPrompt(byId[askFor])
  const site = AI_SITES.find((a) => a.id === b.dataset.ai)
  closeAsk()
  const copied = copyText(prompt) // 새 탭이 앞으로 오기 전에 복사를 시작한다
  if (!site) return toast((await copied) ? '복사했어요. AI 채팅창에 붙여 넣으세요.' : '복사하지 못했어요. 브라우저가 클립보드를 막았어요.')
  const q = encodeURIComponent(prompt)
  const inUrl = site.url && q.length < 7000 // 너무 긴 주소는 사이트가 거절할 수 있어 붙여 넣기로
  window.open(inUrl ? site.url(q) : site.home, '_blank', 'noopener')
  const ok = await copied
  toast(inUrl ? `${site.name}를 열었어요. 질문이 안 채워져 있으면 ⌘V로 붙여 넣으세요.` : ok ? `${site.name}를 열었어요. ⌘V(붙여 넣기) 하면 질문이 들어가요.` : `${site.name}를 열었어요. 복사는 막혔어요.`)
})
document.addEventListener('click', (ev) => { if (!askMenu.hidden && !ev.target.closest('.ask-menu, .ask-ai')) closeAsk() })
window.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !askMenu.hidden) { ev.stopPropagation(); closeAsk() } }, true)
window.addEventListener('resize', closeAsk)
