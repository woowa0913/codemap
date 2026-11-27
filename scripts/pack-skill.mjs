#!/usr/bin/env node
// 사용법: node scripts/pack-skill.mjs [대상 폴더]   (기본: ~/.claude/skills/code-map)
// 스킬 설명(skill/)과 엔진·빌드·검사 도구를 대상 폴더에 복사한다. 엔진을 고칠 때마다 다시 돌린다.
// 대상 폴더는 통째로 지우고 새로 만든다. 그래서 code-map이 아닌 폴더 이름은 거부한다.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dest = path.resolve(process.argv[2] ?? path.join(os.homedir(), '.claude', 'skills', 'code-map'))
if (path.basename(dest) !== 'code-map') {
  console.error(`대상 폴더 이름은 code-map이어야 해요 (지금: ${dest})`)
  process.exit(2)
}

const items = [
  ['skill/SKILL.md', 'SKILL.md'],
  ['LICENSE', 'LICENSE'], // Apache-2.0: 나눌 때 LICENSE·NOTICE를 같이 넣어야 한다
  ['NOTICE', 'NOTICE'],
  ['skill/reference', 'reference'],
  ['engine', 'engine'],
  ['lib', 'lib'],
  ['checks', 'checks'],
  ['build.mjs', 'build.mjs'],
  ['check.mjs', 'check.mjs'],
  ['graph.mjs', 'graph.mjs'],
  ['examples/codemap-self.json', 'examples/codemap-self.json'],
  ['examples/codemap-engine.json', 'examples/codemap-engine.json'], // 예시의 들어가기 단계 (손으로 그린 상세도)
  ['examples/codemap-tools-files.json', 'examples/codemap-tools-files.json'], // (자동 파일 그래프)
]

try {
  fs.rmSync(dest, { recursive: true, force: true })
  for (const [from, to] of items) {
    const src = path.join(root, from)
    if (!fs.existsSync(src)) throw new Error(`없는 파일: ${from}`)
    fs.mkdirSync(path.dirname(path.join(dest, to)), { recursive: true })
    fs.cpSync(src, path.join(dest, to), { recursive: true, filter: (p) => !p.endsWith('.DS_Store') })
  }
  console.log(`스킬을 넣었어요: ${dest}`)
} catch (error) {
  console.error('[pack-skill] 복사하지 못했어요:', error instanceof Error ? error.message : error)
  process.exit(1)
}
