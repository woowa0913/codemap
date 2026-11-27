// ---- 14 edit-bar: 톱니바퀴(코드지도 편집 켜기/끄기), 편집 막대, 겹침 검사 표시, JSON 저장, 원래대로 ----
const editToggle = document.getElementById('edit-toggle')
const editBar = document.getElementById('editbar')
const editCheck = document.getElementById('edit-check')
const annoBar = document.querySelector('.annotools')
const EDIT_HELP = '칸·묶음 상자를 끌어 옮기고 손잡이로 크기를 바꿔요. 꼬리표·마름모도 끌어 옮겨요. 글은 두 번 눌러 고치고 Enter. 이어진 선 끝은 칸을 따라와요.'
// the page shows this browser's edited copy instead of the file's map
const markEdited = () => editToggle.classList.toggle('has-edits', store.get('map') !== null)

function enterEdit() {
  if (mode !== 'one') setMode('one')
  closeEditor(true)
  closePaint()
  selected = -1
  renderAnno()
  editMode = true
  svg.classList.add('editing')
  editToggle.setAttribute('aria-pressed', 'true')
  annoBar.hidden = true
  editBar.hidden = false
  toolHelp.textContent = EDIT_HELP
  scroller.style.touchAction = 'none' // one finger drags cards here; the zoom buttons and two fingers still work
  updateCheck()
}
function exitEdit() {
  if (field) closeField(true)
  editMode = false
  esel = null
  renderEditHandles()
  svg.classList.remove('editing')
  editToggle.setAttribute('aria-pressed', 'false')
  annoBar.hidden = false
  editBar.hidden = true
  setTool(annoTool)
  markEdited()
}
editToggle.addEventListener('click', () => (editMode ? exitEdit() : enterEdit()))
document.getElementById('edit-done').addEventListener('click', exitEdit)

// the same overlap check the skill must pass before it hands over a map (checks/layout-check.js, built in)
function updateCheck() {
  if (!editMode) return
  let problems = []
  try { problems = layoutCheck() } catch (error) { console.warn('[layout-check]', error instanceof Error ? error.message : error) }
  editCheck.textContent = problems.length ? `겹침 ${problems.length}곳` : '겹침 없음'
  editCheck.classList.toggle('warn', problems.length > 0)
  editCheck.title = problems.join('\n')
}

function editUndo() {
  if (!editHistory.length) return toast('되돌릴 게 없어요')
  if (field) closeField(true)
  replaceData(editHistory.pop())
  afterEdit(true)
  updateCheck()
}
document.getElementById('edit-undo').addEventListener('click', editUndo)

document.getElementById('edit-json').addEventListener('click', async () => {
  try {
    const blob = new Blob([`${JSON.stringify(DATA, null, 2)}\n`], { type: 'application/json' })
    const saved = await saveFile(`${DATA.id}.json`, blob)
    toast(saved === 'saved' ? '지도 데이터(JSON)를 저장했어요. node build.mjs로 다시 만들 수 있어요' : saved === 'declined' ? '저장을 취소했어요' : '여기서는 저장할 수 없어요')
  } catch (error) {
    console.error('[edit-json]', error)
    toast('저장하지 못했어요. 다시 해 주세요.')
  }
})

const resetBtn = document.getElementById('edit-reset')
let resetArmed = null
resetBtn.addEventListener('click', () => {
  if (!resetArmed) { // no confirm() in the viewer: a second tap within 3 s resets
    resetBtn.classList.add('armed')
    toast('한 번 더 누르면 처음 지도로 돌아가요 (되돌리기로 다시 살릴 수 있어요)')
    resetArmed = setTimeout(() => { resetArmed = null; resetBtn.classList.remove('armed') }, 3000)
    return
  }
  clearTimeout(resetArmed)
  resetArmed = null
  resetBtn.classList.remove('armed')
  editCommit()
  replaceData(JSON.stringify(ORIGINAL))
  esel = null
  afterEdit(true)
  store.del('map')
  updateCheck()
})

document.addEventListener('keydown', (ev) => {
  if (!editMode || field || ev.target.closest?.('input, textarea')) return
  if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); editUndo(); return }
  if (ev.key === 'Escape') { esel = null; renderEditHandles(); return }
  const nudge = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]
  if (nudge && esel) {
    ev.preventDefault()
    const k = ev.shiftKey ? 10 : 1
    editCommit()
    moveItem(esel, nudge[0] * k, nudge[1] * k)
    afterEdit(false)
    updateCheck()
  }
})
markEdited()
