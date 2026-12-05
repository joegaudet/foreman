import { module, test } from 'qunit'
import { title } from 'docs-app/titles'

module('Unit | title', function () {
  test('names read in title case, as in the sibling guides', function (assert) {
    assert.strictEqual(title('getting-started'), 'Getting Started')
    assert.strictEqual(title('browser-client'), 'Browser Client')
    assert.strictEqual(title('audit-log.md'), 'Audit Log')
  })

  test('some names keep their own spelling', function (assert) {
    assert.strictEqual(title('next.md'), 'Next.js')
    assert.strictEqual(title('nestjs'), 'NestJS')
    assert.strictEqual(title('openfeature'), 'OpenFeature')
    assert.strictEqual(title('admin-api'), 'Admin API')
    assert.strictEqual(title('fastapi.md'), 'FastAPI')
    assert.strictEqual(title('generative-ui.md'), 'Generative UI')
    assert.strictEqual(title('ag-ui.md'), 'AG-UI')
    assert.strictEqual(title('a2a.md'), 'A2A')
    assert.strictEqual(title('mcp.md'), 'MCP')
    assert.strictEqual(title('openai.md'), 'OpenAI')
    assert.strictEqual(title('webllm.md'), 'WebLLM')
    assert.strictEqual(title('agent-sdks.md'), 'Agent SDKs')
  })

  test("a section's index page is its overview", function (assert) {
    assert.strictEqual(title('index.md'), 'Overview')
  })
})
