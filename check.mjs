#!/usr/bin/env node
// 사용법: node check.mjs <지도.html> [--shots <폴더>]
// 화면 없는 크롬으로 지도를 열어 겹침 검사를 돌린다(데스크톱 1440px, 폰 390px). 설치할 것 없음, 크롬만 있으면 된다.
// 끝 코드: 0 통과 · 1 고칠 곳 있음 · 2 검사 못 함(크롬 없음 등)
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const args = process.argv.slice(2)
const htmlArg = args.find((a) => !a.startsWith('--'))
const shotsAt = args.indexOf('--shots')
const shotsDir = shotsAt >= 0 ? args[shotsAt + 1] : null
if (!htmlArg || !fs.existsSync(htmlArg)) {
  console.error('사용법: node check.mjs <지도.html> [--shots <폴더>]')
  process.exit(2)
}

function findChrome() {
  if (process.env.CHROME_PATH) return fs.existsSync(process.env.CHROME_PATH) ? process.env.CHROME_PATH : null
  const local = process.env.LOCALAPPDATA ?? ''
  const fixed = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(local, 'Google\\Chrome\\Application\\chrome.exe'),
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ]
  const hit = fixed.find((p) => p && fs.existsSync(p))
  if (hit) return hit
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']) {
    try { return execFileSync('which', [name], { encoding: 'utf8' }).trim() || null } catch { /* not on PATH */ }
  }
  return null
}

const chrome = findChrome()
if (!chrome) {
  console.error('겹침 검사를 못 했어요: 크롬(또는 Chromium·Edge)을 찾지 못했어요. CHROME_PATH로 위치를 알려 주세요.')
  process.exit(2)
}

const file = path.resolve(htmlArg)
const url = pathToFileURL(file).href
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'codemap-check-'))
const base = ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', `--user-data-dir=${profile}`, '--virtual-time-budget=8000']
const run = (extra, target) => execFileSync(chrome, [...base, ...extra, target], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] })
const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')

// 눌러서 들어가기 지도면 단계(전체도·상세도·파일 그래프)마다 따로 검사한다
const levels = (() => {
  try {
    const raw = fs.readFileSync(file, 'utf8').match(/<script type="application\/json" id="codemap-data">([\s\S]*?)<\/script>/)[1]
    const data = JSON.parse(raw)
    return data.levels ? [data.root, ...Object.keys(data.levels).filter((k) => k !== data.root)].map((id, i) => ({ id, hash: i ? `#/${encodeURIComponent(id)}` : '', label: i ? `[${data.levels[id].crumb ?? data.levels[id].title}] ` : '' })) : [{ id: '', hash: '', label: '' }]
  } catch { return [{ id: '', hash: '', label: '' }] }
})()

let failed = false
try {
  for (const lv of levels) {
    for (const [name, w] of [['데스크톱', 1440], ['폰', 390]]) {
      const dom = run(['--dump-dom', `--window-size=${w},1000`], `${url}${lv.hash ? `${lv.hash}&` : '#'}layout-check`)
      const m = dom.match(/<pre id="layout-check-result">([\s\S]*?)<\/pre>/)
      if (!m) { console.error(`${lv.label}${name} ${w}px: 검사 결과를 받지 못했어요 (페이지 오류일 수 있어요)`); process.exit(2) }
      const r = JSON.parse(unescape(m[1]))
      if (r.error) { console.error(`${lv.label}${name} ${w}px: 검사 중 오류 — ${r.error}`); process.exit(2) }
      const problems = [...r.problems, ...(r.overflowX > 1 ? [`화면이 가로로 ${r.overflowX}px 밀림`] : [])]
      if (problems.length) failed = true
      console.log(problems.length ? `✗ ${lv.label}${name} ${w}px: 고칠 곳 ${problems.length}개` : `✓ ${lv.label}${name} ${w}px: 겹침 없음`)
      for (const p of problems) console.log(`   - ${p}`)
    }
  }
  if (shotsDir) {
    fs.mkdirSync(shotsDir, { recursive: true })
    const stem = path.basename(file, '.html')
    for (const lv of levels) for (const [tag, size] of [['wide', '1440,1500'], ['phone', '390,1400']]) {
      const out = path.resolve(shotsDir, `${stem}${lv.hash ? `-${lv.id}` : ''}-${tag}.png`)
      run([`--screenshot=${out}`, `--window-size=${size}`], `${url}${lv.hash}`)
      console.log(`화면 사진: ${out}`)
    }
  }
} catch (error) {
  console.error('겹침 검사를 못 했어요:', error instanceof Error ? error.message : error)
  process.exit(2)
} finally {
  fs.rmSync(profile, { recursive: true, force: true })
}
process.exit(failed ? 1 : 0)
