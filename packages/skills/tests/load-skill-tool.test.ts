import { describe, expect, it } from 'vitest'
import { LOAD_SKILL_TOOL, activateSkills, loadSkillRunner, loadSkillTool } from '../src/index.ts'
import type { Skill, SkillActivation } from '../src/index.ts'

const skills: Skill[] = [
  {
    name: 'deploy',
    description: 'Deploys the app.',
    body: 'Run the deploy script.',
    files: { 'steps.md': '1. Build.' },
  },
  { name: 'secret', description: 'Hidden.', body: 'Do not read.' },
]

describe('loadSkillRunner', () => {
  const activations = activateSkills(skills, {}, { toggles: { secret: false } })

  it('is a tool with the definition of load_skill', () => {
    const tool = loadSkillRunner(activations)
    const { run: _run, ...definition } = tool
    expect(definition).toEqual(loadSkillTool())
    expect(tool.name).toBe(LOAD_SKILL_TOOL)
  })

  it('gives the text of a skill that is on, and of a file of its folder', async () => {
    const tool = loadSkillRunner(activations)
    expect(await tool.run({ name: 'deploy' })).toBe(
      '<skill name="deploy">\nRun the deploy script.\n</skill>\n\nFiles: steps.md. Call load_skill with "file" to read one.',
    )
    expect(await tool.run({ name: 'deploy', file: 'steps.md' })).toBe('1. Build.')
  })

  it('throws for a skill that is off or unknown, so the model gets an error result', async () => {
    const tool = loadSkillRunner(activations)
    await expect(async () => tool.run({ name: 'secret' })).rejects.toThrow(
      'No skill has the name "secret".',
    )
  })

  it('reads the activations on each call when it gets a function', async () => {
    let current: SkillActivation[] = []
    const tool = loadSkillRunner(() => current)
    await expect(async () => tool.run({ name: 'deploy' })).rejects.toThrow()
    current = activations
    expect(await tool.run({ name: 'deploy', file: 'steps.md' })).toBe('1. Build.')
  })
})
