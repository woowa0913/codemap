// 파일 그래프 1/3: 폴더 안 파일을 읽어 "누가 누구를 불러 쓰나"를 뽑는다. 외부 패키지 없이 정규식으로.
// 지원: JS·TS(tsconfig·jsconfig의 paths 별명 포함), 파이썬. 코드로 만든 경로의 동적 불러오기는 놓칠 수 있다.
import fs from 'node:fs'
import path from 'node:path'
import { builtinModules } from 'node:module'

const JS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.vue', '.svelte']
const PY = ['.py']
export const CODE_EXT = new Set([...JS, ...PY])
export const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'out', 'coverage', '__pycache__', '.venv', 'venv', 'vendor', '.turbo', '.cache', 'target', '.svelte-kit', '.nuxt'])
const NODE_BUILTIN = new Set(builtinModules)
// 흔한 파이썬 표준 라이브러리. 바깥 칸이 이것들로 가득 차지 않게 뺀다.
const PY_STD = new Set('os sys re json typing time datetime pathlib collections itertools functools logging subprocess math random asyncio dataclasses enum abc io uuid hashlib base64 copy shutil tempfile glob argparse unittest contextlib threading queue socket http urllib csv sqlite3 decimal string textwrap traceback types warnings weakref inspect operator pickle pprint statistics struct signal platform getpass secrets zipfile gzip __future__'.split(' '))

/** All code files under absDir (absolute paths), skipping build output and anything in `exclude` (names or relative paths). */
export function listFiles(absDir, exclude = []) {
  const out = []
  const skip = (rel, name) => SKIP_DIRS.has(name) || name.startsWith('.') || exclude.some((x) => rel === x || rel.startsWith(`${x}/`) || name === x)
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const abs = path.join(dir, ent.name)
      const rel = path.relative(absDir, abs).split(path.sep).join('/')
      if (skip(rel, ent.name)) continue
      if (ent.isDirectory()) walk(abs)
      else if (CODE_EXT.has(path.extname(ent.name)) && !ent.name.endsWith('.d.ts')) out.push(abs)
    }
  }
  walk(absDir)
  return out
}

/** Import specifiers written in one file. Python ones come back as { py: 'a.b', names: [...] }. */
export function findImports(src, ext) {
  if (PY.includes(ext)) {
    const out = []
    for (const m of src.matchAll(/^[ \t]*from[ \t]+(\.*[\w.]*)[ \t]+import[ \t]+\(?([\w ,\t]+)/gm)) out.push({ py: m[1], names: m[2].split(',').map((s) => s.trim().split(/\s+/)[0]).filter(Boolean) })
    for (const m of src.matchAll(/^[ \t]*import[ \t]+([\w., \t]+)/gm)) for (const part of m[1].split(',')) out.push({ py: part.trim().split(/\s+/)[0], names: [] })
    return out
  }
  // 띄어쓰기가 든 문자열은 불러오기 경로일 수 없다(예: 테스트 안의 "import a from './a'" 같은 글). 그 안은 지우고 찾는다
  src = src.replace(/(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g, (m, q, body) => (/\s/.test(body) ? q + q : m))
  const specs = new Set()
  const pats = [/(?:import|export)\s[^'"`;]*?\sfrom\s*['"]([^'"]+)['"]/g, /import\s*['"]([^'"]+)['"]/g, /require\(\s*['"]([^'"]+)['"]\s*\)/g, /import\(\s*['"]([^'"]+)['"]\s*\)/g]
  for (const re of pats) for (const m of src.matchAll(re)) specs.add(m[1])
  return [...specs]
}

// tsconfig/jsconfig are JSON with comments and trailing commas
const readJsonc = (file) => {
  try {
    const raw = fs.readFileSync(file, 'utf8').replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m, str) => str ?? '').replace(/,(\s*[}\]])/g, '$1')
    return JSON.parse(raw)
  } catch { return null }
}
/** "@/lib/x" → absolute base paths to try, from compilerOptions.paths / baseUrl. */
export function aliasResolver(repo) {
  const cfg = readJsonc(path.join(repo, 'tsconfig.json')) ?? readJsonc(path.join(repo, 'jsconfig.json'))
  const opt = cfg?.compilerOptions ?? {}
  const base = path.resolve(repo, opt.baseUrl ?? '.')
  const rules = Object.entries(opt.paths ?? {}).map(([k, v]) => ({ star: k.endsWith('*'), key: k.replace(/\*$/, ''), to: v.map((t) => t.replace(/\*$/, '')) }))
  return (spec) => {
    for (const r of rules) {
      if (r.star ? spec.startsWith(r.key) : spec === r.key) return r.to.map((t) => path.resolve(base, t + (r.star ? spec.slice(r.key.length) : '')))
    }
    return opt.baseUrl ? [path.resolve(base, spec)] : []
  }
}

const isFile = (p) => { try { return fs.statSync(p).isFile() } catch { return false } }
function tryJs(base) {
  const cands = [base, ...JS.map((e) => base + e), ...JS.map((e) => path.join(base, `index${e}`))]
  if (/\.(m|c)?js$/.test(base)) cands.push(base.replace(/\.(m|c)?js$/, '.ts'), base.replace(/\.(m|c)?js$/, '.tsx'))
  return cands.find(isFile) ?? null
}
function tryPy(base) {
  return [`${base}.py`, path.join(base, '__init__.py')].find(isFile) ?? null
}
const pkgName = (spec) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0])

/** One import → { file: absolute path } | { pkg: name } | null (built-in, skip). */
export function resolveImport(spec, fromFile, repo, alias) {
  if (typeof spec === 'object') {
    const { py, names } = spec
    const dots = py.match(/^\.*/)[0].length
    const mod = py.slice(dots).split('.').filter(Boolean)
    const roots = dots ? [path.resolve(path.dirname(fromFile), ...Array(dots - 1).fill('..'))] : [repo, path.join(repo, 'src')]
    for (const root of roots) {
      for (const n of names) { const f = tryPy(path.join(root, ...mod, n)); if (f) return { file: f } }
      const f = mod.length ? tryPy(path.join(root, ...mod)) : null
      if (f) return { file: f }
    }
    if (dots || !mod.length || PY_STD.has(mod[0])) return null
    return { pkg: mod[0] }
  }
  if (spec.startsWith('.')) { const f = tryJs(path.resolve(path.dirname(fromFile), spec)); return f ? { file: f } : null }
  for (const base of alias(spec)) { const f = tryJs(base); if (f) return { file: f } }
  if (spec.startsWith('node:') || NODE_BUILTIN.has(pkgName(spec))) return null
  return { pkg: pkgName(spec) }
}

/** Graph of `dir` inside `repo`: files (relative to dir), links between them, and what they use outside dir. */
export function extractGraph({ repo, dir = '.', exclude = [] }) {
  const absRepo = path.resolve(repo)
  const absDir = path.resolve(absRepo, dir)
  if (!fs.existsSync(absDir)) throw new Error(`폴더가 없어요: ${absDir}`)
  const alias = aliasResolver(absRepo)
  const abs = listFiles(absDir, exclude)
  const index = new Map(abs.map((f, i) => [f, i]))
  const files = abs.map((f) => ({ rel: path.relative(absDir, f).split(path.sep).join('/'), lines: 0 }))
  const links = new Set()
  const outside = [] // [fileIndex, label]
  abs.forEach((f, i) => {
    let src = ''
    try { src = fs.statSync(f).size < 1_000_000 ? fs.readFileSync(f, 'utf8') : '' } catch { return }
    files[i].lines = src ? src.split('\n').length : 0
    for (const spec of findImports(src, path.extname(f))) {
      const r = resolveImport(spec, f, absRepo, alias)
      if (!r || (r.file && !CODE_EXT.has(path.extname(r.file)))) continue // css·그림 불러오기는 빼기
      if (r.file && index.has(r.file)) { if (index.get(r.file) !== i) links.add(`${i}>${index.get(r.file)}`) }
      else if (r.file) outside.push([i, path.relative(absRepo, r.file).split(path.sep).join('/').replace(/(\/index)?\.[a-z]+$/, '').replace(/\/__init__$/, '')])
      else outside.push([i, r.pkg])
    }
  })
  return { files, links: [...links].map((s) => s.split('>').map(Number)), outside }
}
