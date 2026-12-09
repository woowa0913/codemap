# Folded-folder label edge cases

When a project has more than 60 files, `graphToMap()` in [`lib/graph-map.mjs`](../../lib/graph-map.mjs) folds each sub-folder into one pill and labels it with the folder name and file count:

```js
export const folderLabel = (name, count) => `${name}/ (${count})`   // components/ (5)
```

The label also sets the pill's size: `pillW(s)` measures the label with `textW(s)` (7.4 px per ASCII character, 12.5 px otherwise, at least 84 px). A wrong label is a wrongly sized pill too.

## What was broken

Three edge cases produced wrong or confusing labels:

| # | Input | Before | Expected |
|---|---|---|---|
| ① Same folder name twice | `web/components/` and `mobile/components/`, 5 files each | Two pills both called `components/ (5)` | `web/components/ (5)` and `mobile/components/ (5)`; a unique `utils/ (3)` stays short |
| ② Name already has parentheses | Next.js route group `(marketing)`, or `api (v2)` | `(marketing)/ (5)`: the count reads like part of the name | `(marketing)/ · 5`, `api (v2)/ · 5`; plain names keep `components/ (5)` |
| ③ Empty or missing values | name `''` or `undefined`; count `undefined` | `/ (5)`, `undefined/ (5)`, `src/ (undefined)` | `./ (5)`, `./ (5)`, `src/` |

## Reproduce

The tests live in `tests/label-edge-cases/`, a subfolder that `npm test` (`tests/*.test.mjs`) does not pick up, so the main suite stays green on every commit. Run them with their own script:

```bash
git checkout label-edge-cases-failing   # the commit that adds the tests, before the fix
npm run test:labels
```

Output on that commit (stack frames trimmed):

```text
✖ ① plain names: `components/ (5)`, and two folders with the same name are told apart
✖ ② names that already contain parentheses do not get a second pair
✖ ③ empty or missing values never print "undefined" or a bare "/"
ℹ tests 3
ℹ pass 0
ℹ fail 3

AssertionError: got components/ (5) | components/ (5)
AssertionError: '(marketing)/ (5)' !== '(marketing)/ · 5'
AssertionError: empty name = the folder itself (directly under the root)  '/ (5)' !== './ (5)'
```

## Root cause

1. **①** The duplicate-title loop in `graphToMap()` filters with `!p.folded`, so folded pills are never renamed. Two folders with the same last name keep the same title.
2. **②** `folderLabel` always wraps the count in `( )`, even when the name already contains parentheses.
3. **③** `folderLabel` puts `name` and `count` straight into the template, so empty and missing values become `/` and `undefined`.

## Fix

The change stays inside `lib/graph-map.mjs` (8 lines):

- `folderLabel`: an empty name becomes `./`; a missing or non-positive count is left out; a name that already contains `(` or `)` gets `· count` instead of `(count)`.
- The duplicate-title loop no longer skips folded pills. It renames them with `folderLabel` and their parent folders (`web/components/ (5)`).

No test file was edited and no dependency was added.

## Verification

```bash
git checkout label-edge-cases-fixed
npm run test:labels   # 3 pass, 0 fail
npm test              # 23 pass, 0 fail
```

Checked on Node 20 and Node 24. Expected results:

- `npm run test:labels`: 3 pass, 0 fail
- `npm test`: 23 pass, 0 fail (no regressions)
- Plain folders still read `components/ (5)` (test ① checks `utils/ (3)`)

## Further cases: counts 0 and 1000

These follow from the fix without further code changes:

```js
test('counts 0 and 1000', () => {
  assert.equal(folderLabel('src', 0), 'src/')             // nothing to count: no "(0)"
  assert.equal(folderLabel('src', 1000), 'src/ (1000)')   // big counts stay plain digits
  const w = (n) => bigMap(folder('web/many', n)).nodes.find((p) => p.title.startsWith('many/')).w
  assert.ok(w(1000) > w(5), 'a longer label gets a wider pill')
})
```

`0` falls into the "missing or non-positive count" branch, and `1000` is a normal positive integer. On a real map the 1000-file pill is 119 px wide against 97 px for 5 files. A thousands separator (`1,000`) would be a product decision, not a bug fix, and would need the test expectations changed on purpose.

## How this was debugged (Codex-assisted)

The failing output was given to Codex with a request to diagnose before editing: one root cause per test, with the exact line. Its answer matched the three causes above. The fix was then requested as the smallest change inside `lib/graph-map.mjs`, with the tests left as the spec.

## Reference

- Branch: [`test/label-edge-cases`](https://github.com/woowa0913/codemap/tree/test/label-edge-cases)
- Failing tests: tag [`label-edge-cases-failing`](https://github.com/woowa0913/codemap/tree/label-edge-cases-failing)
- Fix: tag [`label-edge-cases-fixed`](https://github.com/woowa0913/codemap/tree/label-edge-cases-fixed)
- `git log --oneline main..test/label-edge-cases`: refactor → failing tests → fix → docs
