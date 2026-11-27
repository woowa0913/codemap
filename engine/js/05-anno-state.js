// ---- 05 anno-state: 표시 도구의 상태, 도구 목록, 되돌리기 기록, 공통 도우미 ----
// Everything drawn lives in the map's own coordinates (viewBox), so it zooms with the map and goes into the capture.
const annoLayer = el('g', { id: 'anno' })
el('feGaussianBlur', { stdDeviation: 3.2 }, el('filter', { id: 'fblur', x: '-5%', y: '-5%', width: '110%', height: '110%' }, defs))

const PALETTE = ['#FF7BAC', '#FFC83D', '#5B9BFF', '#34C995'] // first = default (분홍)
// tool → [단축키, 도움말]
const TOOLS = {
  select: ['v', '표시를 누르면 하얀 손잡이가 생겨요. 끌어서 옮기고, 손잡이로 크기를 바꾸고, Delete로 지워요. 글은 두 번 누르거나 Enter로 고쳐요. ⌘D 복제.'],
  counter: ['n', '누르는 곳마다 1, 2, 3… 번호가 붙어요. 손잡이로 크기를 바꿔요.'],
  text: ['t', '가리킬 곳을 누른 채 말풍선 놓을 곳까지 끌고, 글을 써요. Enter 끝, Shift+Enter 줄바꿈. 꼬리 끝 손잡이로 가리키는 곳을 옮겨요.'],
  label: ['l', '누른 곳에 글상자를 놓고 글을 써요. Enter 끝, Shift+Enter 줄바꿈.'],
  arrow: ['a', '끌어서 화살표를 그려요. Shift를 누르면 45°씩 반듯하게.'],
  shape: ['r', '끌어서 도형을 그려요. Shift는 정사각형. 모서리 손잡이 바로 바깥을 끌면 둥글게, 끝까지 둥글리면 동그라미.'],
  highlight: ['h', '끌어서 형광펜처럼 칠해요. 밑의 글자는 그대로 보여요.'],
  blur: ['b', '끌어서 흐리게 할 곳을 고르세요.'],
  erase: ['e', '끌어서 지울 곳을 고르세요. 배경색으로 덮어요.'],
  magnify: ['m', '크게 볼 곳을 누른 채 돋보기 놓을 곳까지 끌어요. 작은 원 손잡이로 배율, 모서리 손잡이 바깥을 끌면 네모나게.'],
  spotlight: ['s', '끌어서 비출 곳을 고르면 나머지가 어두워져요.'],
}
const KEY_TOOL = { ...Object.fromEntries(Object.entries(TOOLS).map(([t, [k]]) => [k, t])), o: 'shape' }
const BOX_TYPES = ['blur', 'erase', 'spotlight', 'shape', 'highlight'] // stored as x0<x1, y0<y1
const TEXT_TYPES = ['text', 'label']
const isBox = (a) => BOX_TYPES.includes(a.type)
const isTexty = (a) => TEXT_TYPES.includes(a?.type)

let annos = []
let selected = -1
let color = PALETTE[0]
var annoTool = 'select'
let draft = null
let drag = null
try { annos = JSON.parse(store.get('anno') || '[]') } catch { annos = [] }
// 네모·동그라미 were two tools before; they are one 도형 now (round: 0 = 각진 네모 … 1 = 동그라미)
for (const a of annos) {
  if (a.type === 'rect') Object.assign(a, { type: 'shape', round: Math.min(1, 16 / Math.max(1, Math.min(a.x1 - a.x0, a.y1 - a.y0))) })
  if (a.type === 'ellipse') Object.assign(a, { type: 'shape', round: 1 })
}
const persist = () => store.set('anno', JSON.stringify(annos))

// 채우기·선: each kind keeps its usual look by default (도형 = 선만, 번호 = 흰 테두리, 형광펜 = 테두리 없음),
// and every mark can change it. 'none' = 없음. Marks saved before this keep using their old single color.
const INK = '#1b2233'
const PAINT_DEFAULTS = {
  shape: (c) => ({ fill: 'none', stroke: c, sw: 4 }),
  counter: (c) => ({ fill: c, stroke: '#fff', sw: 2.5 }),
  text: (c) => ({ fill: c, stroke: 'none', sw: 2 }),
  label: (c) => ({ fill: c, stroke: 'none', sw: 2 }),
  highlight: (c) => ({ fill: c, stroke: 'none', sw: 2 }),
  arrow: (c) => ({ stroke: c, sw: 4 }),
  magnify: (c) => ({ stroke: c, sw: 5 }),
}
const HAS_FILL = ['shape', 'counter', 'text', 'label', 'highlight']
const HAS_STROKE = Object.keys(PAINT_DEFAULTS)
let prefs = {} // per tool, what this viewer picked last time with nothing selected
try { prefs = JSON.parse(store.get('prefs') || '{}') } catch { prefs = {} }
function paintOf(a) {
  const d = PAINT_DEFAULTS[a.type]?.(a.color ?? color) ?? {}
  return { fill: a.fill ?? d.fill, stroke: a.stroke ?? d.stroke, sw: a.sw ?? d.sw }
}
const newPaint = (type) => ({ ...(PAINT_DEFAULTS[type]?.(color) ?? {}), ...(prefs[type] ?? {}) })
// dark text on light fills, white text on dark ones
function inkOn(fill) {
  const m = /^#([0-9a-f]{6})$/i.exec(fill ?? '')
  if (!m) return INK
  const n = parseInt(m[1], 16)
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return lum < 0.55 ? '#fff' : INK
}

// 되돌리기: a snapshot before every change (만들기·옮기기·크기·색·글·지우기). Marks saved before this visit have no
// snapshot, so with an empty history undo falls back to removing the newest mark, as before.
const history = []
function commit() {
  history.push(JSON.stringify(annos))
  if (history.length > 80) history.shift()
}
function undo() {
  if (history.length) annos = JSON.parse(history.pop())
  else annos.pop()
  selected = -1
  persist()
  renderAnno()
}

const toMap = (ev) => {
  const p = svg.createSVGPoint()
  p.x = ev.clientX
  p.y = ev.clientY
  return p.matrixTransform(svg.getScreenCTM().inverse())
}
const laneFill = (y) => (LANES.find((l) => y >= l.y && y < l.y + l.h) ?? LANES[LANES.length - 1]).fill
const rectOf = (a) => ({ x: Math.min(a.x0, a.x1), y: Math.min(a.y0, a.y1), w: Math.abs(a.x1 - a.x0), h: Math.abs(a.y1 - a.y0) })
const normalise = (a) => { const r = rectOf(a); Object.assign(a, { x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h }) }
// one screen pixel in map units, so handles keep the same on-screen size at any zoom
const px = () => 1 / zoom

// every coordinate pair a mark can have; used to move a whole mark (복제, 통째로 옮기기)
const POINT_KEYS = [['x', 'y'], ['x0', 'y0'], ['x1', 'y1'], ['tx', 'ty'], ['bx', 'by'], ['lx', 'ly']]
function moveAll(a, dx, dy) {
  for (const [kx, ky] of POINT_KEYS) if (a[kx] !== undefined) { a[kx] += dx; a[ky] += dy }
}
const nextCounter = () => annos.filter((a) => a.type === 'counter').reduce((m, a) => Math.max(m, a.n), 0) + 1

function duplicate() {
  const a = annos[selected]
  if (!a) return
  commit()
  const copy = structuredClone(a)
  moveAll(copy, 16, 16)
  if (copy.type === 'counter') copy.n = nextCounter()
  annos.push(copy)
  selected = annos.length - 1
  persist()
  renderAnno()
}
