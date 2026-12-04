// The names of the Jig stories (ADR 0090): `<Package>/<Component>/<Variant>`. The package is
// the folder of the story file, the component is the name of its export, and the variant is a
// state in sentence case. Each component of the plan has one story at least. These checks read
// plain data (the names), not a component, so they use the QUnit `assert`.
import { module, test } from 'qunit'
import { allStories } from '../../jig/stories.ts'

interface StoryModule {
  story: { name: string }
}

const PATTERN = /^[A-Z][A-Za-z]*\/[A-Z][A-Za-z]*\/[A-Z][^/]*$/

/** The package of each story folder, as the first part of a story name. */
const PACKAGES: Record<string, string> = {
  ember: 'Ember',
  inspector: 'Inspector',
  machines: 'Machines',
}

/** The components of the plan ("Components"), the exported parts of the inspector, and the machines. */
const COMPONENTS = [
  'Ember/Chat',
  'Ember/Thread',
  'Ember/Turn',
  'Ember/Composer',
  'Ember/TurnBar',
  'Ember/AgentPicker',
  'Ember/SkillsPanel',
  'Ember/ToolCall',
  'Ember/Approval',
  'Ember/VoiceButton',
  'Ember/SpeechIndicator',
  'Ember/Launcher',
  'Ember/Livery',
  'Ember/Presence',
  'Inspector/Inspector',
  'Inspector/InspectorSummary',
  'Inspector/InspectorTurns',
  'Inspector/InspectorTurn',
  'Inspector/InspectorMachines',
  'Inspector/InspectorEvents',
  'Machines/TurnMachine',
  'Machines/ToolCallMachine',
  'Machines/SessionMachine',
]

const stories = Object.entries(allStories).map(([file, module]) => ({
  file,
  name: (module as StoryModule).story.name,
}))

/** The folder of a story file: `../app/stories/ember/turn.story.gts` gives `ember`. */
const folderOf = (file: string) => file.split('/').at(-2) ?? ''

module('Jig stories | names', function () {
  test('each name is <Package>/<Component>/<Variant>', function (assert) {
    const wrong = stories.filter(({ name }) => !PATTERN.test(name)).map(({ name }) => name)
    assert.deepEqual(wrong, [])
  })

  test('the package of each name is the folder of its file', function (assert) {
    const wrong = stories
      .filter(({ file, name }) => PACKAGES[folderOf(file)] !== name.split('/')[0])
      .map(({ file }) => file)
    assert.deepEqual(wrong, [])
  })

  test('each component of the plan has a story', function (assert) {
    const missing = COMPONENTS.filter(
      component => !stories.some(({ name }) => name.startsWith(`${component}/`)),
    )
    assert.deepEqual(missing, [])
  })
})
