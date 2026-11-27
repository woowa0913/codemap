// ---- 08 boot: 첫 도구와 마지막 보기 방식으로 시작 ----
setTool('select')
renderAnno()

const startMode = store.get('mode') || 'one'
setMode(['one', 'step', 'tall'].includes(startMode) ? startMode : 'one')
// 화면 없는 크롬 검사용 (check.mjs): 주소 끝이 #layout-check면 겹침 검사 결과를 페이지에 적어 둔다
if (ROUTE.flags.includes('layout-check')) {
  const report = () => {
    const pre = document.createElement('pre')
    pre.id = 'layout-check-result'
    try { pre.textContent = JSON.stringify({ problems: layoutCheck(), overflowX: document.documentElement.scrollWidth - innerWidth }) } catch (error) { pre.textContent = JSON.stringify({ error: error instanceof Error ? error.message : String(error) }) }
    document.body.appendChild(pre)
  }
  document.fonts.ready.then(() => setTimeout(report, 200))
}
