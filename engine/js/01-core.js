// ---- 01 core: 데이터 읽기, 공통 도우미, 기본 아이콘, 머리말 채우기 ----
// build.mjs가 engine/js/*.js를 번호 순서대로 이어 붙여 HTML 한 장에 넣는다(파일로 더블클릭해도 열리게).
// 그래서 파일끼리는 같은 스코프를 공유한다. import/export를 쓰지 않는다.
// 지도가 여러 단계(전체도 → 상세도 → 파일 그래프)면 { root, levels: { id: 지도 }, parents } 묶음으로 들어온다.
// 주소 끝 #/<단계 id> 가 지금 볼 단계. 단계를 옮기면 페이지를 다시 연다(18-drill): 엔진 전체가 지도 한 장을 전제로 짜여 있어서.
const BUNDLE = JSON.parse(document.getElementById('codemap-data').textContent)
const LEVELS = BUNDLE.levels ?? { [BUNDLE.id]: BUNDLE }
const ROOT = BUNDLE.levels ? BUNDLE.root : BUNDLE.id
const PARENTS = BUNDLE.parents ?? {}
// "#/api&layout-check" → level "api", flags ["layout-check"]
const ROUTE = (() => {
  const parts = decodeURIComponent(location.hash.slice(1)).split('&')
  return { level: (parts.find((p) => p.startsWith('/')) ?? '').slice(1), flags: parts.filter((p) => p && !p.startsWith('/')) }
})()
const LEVEL = LEVELS[ROUTE.level] ? ROUTE.level : ROOT
const ORIGINAL = LEVELS[LEVEL]
const NS = 'http://www.w3.org/2000/svg'
const BASE_KEY = LEVELS[ROOT].storageKey || `codemap:${ROOT}`
// 표시·편집·마지막 칸은 단계마다 따로, 설명 위치·패널 너비는 모든 단계가 같이 쓴다
const KEY = LEVEL === ROOT ? BASE_KEY : `${BASE_KEY}@${LEVEL}`
const keyStore = (key) => ({
  get: (k) => { try { return localStorage.getItem(`${key}:${k}`) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(`${key}:${k}`, v) } catch {} },
  del: (k) => { try { localStorage.removeItem(`${key}:${k}`) } catch {} },
})
const store = keyStore(KEY)
const shared = keyStore(BASE_KEY)
// 코드지도 편집(톱니바퀴)으로 고친 지도는 이 브라우저에 저장된다. 같은 지도(id)일 때만 원본 대신 쓴다.
const DATA = (() => {
  try {
    const saved = JSON.parse(store.get('map') || 'null')
    if (saved?.id === ORIGINAL.id && Array.isArray(saved.nodes)) return saved
  } catch { /* broken copy: fall back to the original */ }
  return structuredClone(ORIGINAL)
})()
const VIEW_W = DATA.view.w
const VIEW_H = DATA.view.h
const W = 200 // default card width; a card can set its own w in 코드지도 편집
// edits change these arrays in place, so every file keeps pointing at the live data
const LANES = DATA.lanes
const NODES = DATA.nodes
const EDGES = DATA.edges
const STEPS = DATA.steps

// 24×24 line icons, drawn for this project (모두 이 프로젝트에서 새로 그림). DATA.icons can add more.
const ICONS = {
  folder: '<path d="M3 7.5h6l2 2h10V19H3z"/><path d="M3 7.5V5h6l2 2"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  wave: '<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/>',
  speech: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  git: '<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="8" r="2"/><path d="M6 7v10M18 10c0 4-6 3-11 7"/>',
  build: '<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M3 7l9 5 9-5M12 12v10"/>',
  window: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01"/>',
  server: '<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01"/>',
  db: '<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  monster: '<path d="M5 20v-9a7 7 0 0 1 14 0v9l-2.5-2-2.3 2-2.2-2-2.2 2-2.3-2z"/><circle cx="9.5" cy="10.5" r="1.2"/><circle cx="14.5" cy="10.5" r="1.2"/>',
  game: '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 10.5v4M5 12.5h4M15.5 12h.01M18 13.5h.01"/>',
  drive: '<path d="M4 14l2.5-8h11L20 14v5H4z"/><path d="M4 14h16M8 16.5h.01"/>',
  ...(DATA.icons ?? {}),
}
const tints = { violet: 'var(--tint-violet)', blue: 'var(--tint-blue)', green: 'var(--tint-green)', orange: 'var(--tint-orange)', pink: 'var(--tint-pink)' }
const iconInk = { violet: 'var(--lane-a-ink)', blue: 'var(--s1)', green: 'var(--s5)', orange: 'var(--s2)', pink: 'var(--s6)' }
// a card line is "plain text" or { t: "text", strong: true } (굵은 소제목 줄)
const lineText = (l) => (typeof l === 'string' ? l : l.t)
// titles and names are plain text (they can be typed in 코드지도 편집), so escape them before innerHTML
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

const svg = document.getElementById('map')
const el = (tag, attrs = {}, parent = svg) => {
  const e = document.createElementNS(NS, tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
  parent.appendChild(e)
  return e
}
const text = (str, attrs, parent) => {
  const t = el('text', attrs, parent)
  t.textContent = str
  return t
}

// header text comes from the data; meta lines and node texts may carry small trusted HTML (<b>, <code>)
document.getElementById('cm-title').textContent = DATA.title
document.getElementById('cm-lede').textContent = DATA.lede ?? ''
document.getElementById('cm-meta').innerHTML = (DATA.meta ?? []).join('<br>')
document.getElementById('cm-meta').hidden = !DATA.meta?.length
const badge = document.getElementById('cm-badge')
badge.textContent = DATA.badge ?? ''
badge.hidden = !DATA.badge
document.getElementById('cm-hint').textContent = DATA.hint ?? ''
svg.setAttribute('viewBox', `0 0 ${VIEW_W} ${VIEW_H}`)
svg.setAttribute('aria-label', DATA.title)
