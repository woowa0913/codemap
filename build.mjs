#!/usr/bin/env node
// 사용법: node build.mjs <지도.json> [결과.html]
// 결과 이름을 안 주면 같은 폴더에 같은 이름의 .html을 만든다.
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildFile } from './lib/bundle.mjs'

const [mapPath, outArg] = process.argv.slice(2)
if (!mapPath) {
  console.error('사용법: node build.mjs <지도.json> [결과.html]')
  process.exit(2)
}
const outPath = outArg ?? mapPath.replace(/\.json$/, '') + '.html'
const engineDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'engine')

try {
  const r = buildFile(mapPath, outPath, engineDir)
  if (!r.ok) {
    console.error(`지도 데이터에 고칠 곳이 ${r.problems.length}개 있어요:`)
    for (const p of r.problems) console.error(`  - ${p}`)
    process.exit(1)
  }
  for (const w of r.warnings ?? []) console.warn(`  알림: ${w}`)
  console.log(`만들었어요: ${r.outPath} (${Math.round(r.bytes / 1024)}KB${r.levels > 1 ? `, 단계 ${r.levels}개` : ''})`)
} catch (error) {
  console.error('[build] 만들지 못했어요:', error instanceof Error ? error.message : error)
  process.exit(1)
}
