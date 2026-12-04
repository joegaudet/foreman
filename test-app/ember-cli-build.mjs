import EmberApp from 'ember-cli/lib/broccoli/ember-app.js'
import { compatBuild } from '@embroider/compat'

export default async function (defaults) {
  const { buildOnce } = await import('@embroider/vite')
  const { setConfig } = await import('@warp-drive/core/build-config')
  const app = new EmberApp(defaults, {})
  // The WarpDrive build config, for the render test with a real store (ADR 0142).
  setConfig(app, import.meta.dirname, { compatWith: '5.9', deprecations: {} })
  return compatBuild(app, buildOnce)
}
