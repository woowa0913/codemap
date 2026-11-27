import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { validateMap, jsonForScript, buildHtml, engineIconNames, faviconUrl } from '../lib/build-lib.mjs'

const sample = JSON.parse(fs.readFileSync(new URL('../examples/codemap-self.json', import.meta.url), 'utf8'))
const icons = engineIconNames(fs.readFileSync(new URL('../engine/js/01-core.js', import.meta.url), 'utf8'))
const clone = () => structuredClone(sample)

test('engine icon list is read from 01-core.js', () => {
  assert.equal(icons.length, 15)
  assert.ok(icons.includes('folder') && icons.includes('drive'))
})

test('the example map is valid', () => {
  assert.deepEqual(validateMap(sample, icons), [])
})

test('broken references are reported', () => {
  const d = clone()
  d.steps[0].nodes.push('nope')
  d.steps[1].edges.push(99)
  d.steps[0].extra = ['ghost']
  d.nodes[0].icon = 'unknown'
  d.nodes[1].id = d.nodes[0].id
  const p = validateMap(d, icons).join('\n')
  for (const s of ['없는 칸 "nope"', '없는 선 #99', '없는 묶음/갈림 "ghost"', '아이콘 "unknown"', 'id가 겹쳐요']) assert.match(p, new RegExp(s))
})

test('a guess tag without a mono line is flagged', () => {
  const d = clone()
  d.nodes[0].guess = true
  d.nodes[0].mono = ''
  assert.match(validateMap(d, icons).join(), /mono/)
})

test('data cannot close the script tag', () => {
  const s = jsonForScript({ t: '</script><b>x</b>\u2028' })
  assert.ok(!s.includes('</'))
  assert.equal(JSON.parse(s).t, '</script><b>x</b>\u2028')
})

test('buildHtml fills every slot and keeps $ patterns literal', () => {
  const html = buildHtml({ template: '<title>{{TITLE}}</title>/*{{CSS}}*/{{DATA}}{{ENGINE}}', css: 'a{}', js: 'go()', data: { title: 'A & B $& <x>' } })
  assert.ok(!/\{\{|\*\{\{/.test(html))
  assert.match(html, /<title>A &amp; B \$&amp; &lt;x&gt;<\/title>/)
})

test('the favicon is inlined as a data: URL that is safe inside href="…"', () => {
  const svg = fs.readFileSync(new URL('../engine/favicon.svg', import.meta.url), 'utf8')
  const url = faviconUrl(svg)
  assert.match(url, /^data:image\/svg\+xml,/)
  assert.doesNotMatch(url, /["<>#\n]/)
  assert.equal(decodeURIComponent(url.slice(url.indexOf(',') + 1)).replace(/'/g, '"'), svg.trim())
  const html = buildHtml({ template: '<link rel="icon" href="{{FAVICON}}">', css: '', js: '', data: { title: 't' }, favicon: url })
  assert.equal(html, `<link rel="icon" href="${url}">`)
})
