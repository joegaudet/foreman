import type { Skill } from '../src/index.ts'

/** A skill with every field. */
export const fullSkill: Skill = {
  name: 'pdf-forms',
  description: 'Fill PDF forms. Use it when the user gives a PDF form.',
  license: 'MIT',
  compatibility: 'Needs Python 3.11',
  metadata: { author: 'acme', version: '1.0' },
  'allowed-tools': 'Read Bash',
  tools: ['read_pdf'],
  rules: ['no-secrets'],
  livery: 'workbench',
  model: { prefer: ['claude-sonnet'], minContextTokens: 32000 },
  triggers: [{ glob: '**/*.pdf' }, { keyword: 'form' }],
  pinned: true,
  body: '# PDF forms\n\nRead the form first.\n',
  files: { 'scripts/fill.py': 'print("fill")\n' },
}
