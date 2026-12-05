import { module, test } from 'qunit'
import { holds, linesOf, samplesOf, testsOf, untested } from 'docs-app/tests/helpers/samples'

/** The markdown of each guide page, as `<section>/<page>.md`. */
const PAGES = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../../app/templates/**/*.md', {
      query: '?raw',
      import: 'default',
      eager: true,
    }),
  ).map(([path, text]) => [path.replace('../../app/templates/', ''), text]),
)

/** The source of each guide test, as `<section>/<file>`. */
const GUIDE_TESTS = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>(['../guide/**/*.ts', '../guide/**/*.gts', '../guide/**/*.mts'], {
      query: '?raw',
      import: 'default',
      eager: true,
    }),
  ).map(([path, text]) => [path.replace('../guide/', ''), text]),
)

module('Unit | guide samples', function () {
  test('reads the fenced samples of a page', function (assert) {
    const page = [
      '# A',
      '',
      '```ts',
      "import x from 'x'",
      '',
      '  x()',
      '```',
      '```bash',
      'ls',
      '```',
    ]
    assert.deepEqual(samplesOf(page.join('\n')), [
      { language: 'ts', lines: ["import x from 'x'", 'x()'] },
      { language: 'bash', lines: ['ls'] },
    ])
  })

  test('a source holds a sample when it has its lines in order', function (assert) {
    const source = linesOf("import x from 'x'\ntest('t', () => {\n  const y = 1\n  x(y)\n})")
    assert.true(holds(source, ["import x from 'x'", 'x(y)']))
    assert.false(holds(source, ['x(y)', 'const y = 1']), 'the order counts')
    assert.false(holds(source, ['x(z)']))
  })

  test('an import of a sample matches the names that the test imports', function (assert) {
    const source = linesOf("import { a, b } from 'm'\nimport type { T } from 'm'\nimport 'r'")
    assert.true(holds(source, ["import { b } from 'm'"]))
    assert.true(holds(source, ["import type { T } from 'm'", "import 'r'"]))
    assert.false(holds(source, ["import { c } from 'm'"]))
    assert.false(holds(source, ["import { a } from 'n'"]))
  })

  test('the guide tests of a page start with its path', function (assert) {
    const files = { 'a/b-test.ts': '', 'a/b.node.mts': '', 'a/bc-test.ts': '', 'c/b-test.ts': '' }
    assert.deepEqual(testsOf('a/b.md', files), ['a/b-test.ts', 'a/b.node.mts'])
  })

  for (const [page, markdown] of Object.entries(PAGES).sort()) {
    test(`each sample of ${page} is in a guide test`, function (assert) {
      const missing = untested(page, markdown, GUIDE_TESTS).map(sample => sample.lines[0])
      assert.deepEqual(missing, [], 'the first line of each sample that no guide test holds')
    })
  }
})
