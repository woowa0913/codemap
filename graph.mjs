#!/usr/bin/env node
// 사용법: node graph.mjs <저장소 폴더> <그 안의 폴더> [--out 파일.json] [--id 이름] [--title 제목] [--crumb 길표시이름] [--exclude a,b] [--since 커밋]
// --since main 처럼 주면 그 커밋 이후 바뀐 파일에 주황 점을 찍는다 (PR이 어디를 건드렸나).
// 폴더 안 파일이 서로 어떻게 불러 쓰는지 코드에서 뽑아 "파일 그래프" 지도 JSON을 만든다.
// 위 단계 지도의 칸에 "drill": "<만든 파일>"을 달면 눌러서 들어갈 수 있다. 코드가 바뀌면 다시 돌리면 된다.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { extractGraph } from './lib/graph-extract.mjs'
import { graphToMap } from './lib/graph-map.mjs'

const args = process.argv.slice(2)
const opt = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined }
const [repo, dir = '.'] = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'))
if (!repo) {
  console.error('사용법: node graph.mjs <저장소 폴더> <그 안의 폴더> [--out 파일.json] [--id 이름] [--title 제목] [--exclude a,b] [--since 커밋]')
  process.exit(2)
}
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'root'
const id = opt('id') ?? `${slug(dir === '.' ? path.basename(path.resolve(repo)) : dir)}-files`
const out = path.resolve(opt('out') ?? `${id}.json`)

const day = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const newest = (dates) => Object.values(dates).sort().at(-1)

// git이 있으면: 기준 커밋, 파일별 마지막 커밋 날짜, 커밋 안 한 파일(주황 점), --since <커밋> 이후 바뀐 파일.
// git이 없으면 파일 시각(수정한 때)으로 대신한다. 어느 쪽이든 그래프는 만든다.
function gitInfo(files) {
  const absDir = path.resolve(repo, dir)
  const git = (...a) => execFileSync('git', ['-C', absDir, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }).trim()
  let top
  try { top = git('rev-parse', '--show-toplevel') } catch {
    const dates = Object.fromEntries(files.map((f) => [f.rel, day(fs.statSync(path.join(absDir, f.rel)).mtime)]))
    return { from: 'files', date: newest(dates), dates }
  }
  const rel = (p) => path.relative(absDir, path.join(top, p)).split(path.sep).join('/')
  const lines = (...a) => git(...a).split('\n').filter(Boolean)
  const [commit, date] = git('log', '-1', '--format=%h %cs').split(' ')
  const changed = lines('status', '--porcelain', '--untracked-files=all', '--', absDir).map((l) => rel(l.slice(3).replace(/^.* -> /, '')))
  // 로그를 최근 것부터 한 번만 훑는다: 파일마다 처음 만난 날짜가 마지막으로 고친 날
  const dates = {}
  let at = ''
  for (const l of lines('log', '--format=@%cs', '--name-only', '--', absDir)) {
    if (l.startsWith('@')) at = l.slice(1)
    else if (!(rel(l) in dates)) dates[rel(l)] = at
  }
  const since = opt('since')
  if (!since) return { from: 'git', commit, date, changed, dates }
  let sinceChanged
  try { sinceChanged = lines('diff', '--name-only', since, '--', absDir).map(rel) } catch {
    throw new Error(`--since ${since}: 그런 커밋·브랜치를 찾지 못했어요`)
  }
  return { from: 'git', commit, date, changed, dates, since, sinceChanged }
}

try {
  const graph = extractGraph({ repo, dir, exclude: (opt('exclude') ?? '').split(',').map((s) => s.trim()).filter(Boolean) })
  if (!graph.files.length) { console.error(`코드 파일을 찾지 못했어요: ${path.resolve(repo, dir)} (JS·TS·파이썬만 읽어요)`); process.exit(1) }
  const map = graphToMap({ graph, dir, id, title: opt('title'), crumb: opt('crumb'), git: gitInfo(graph.files) })
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, `${JSON.stringify(map, null, 1)}\n`)
  console.log(`파일 그래프를 만들었어요: ${out}`)
  console.log(`  파일 ${graph.files.length}개 · 알약 ${map.nodes.length}개 · 연결 ${map.edges.length}개${map.badge ? ' · 하위 폴더 접음' : ''}`)
} catch (error) {
  console.error('[graph] 만들지 못했어요:', error instanceof Error ? error.message : error)
  process.exit(1)
}
