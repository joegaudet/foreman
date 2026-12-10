'use strict'

const { existsSync, readdirSync } = require('node:fs')
const { join } = require('node:path')

// CI runs the suite in the Chrome of the runner. Elsewhere, CHROME_BIN names a Chrome or
// Chromium. With no CHROME_BIN, a Playwright Chromium in /opt/pw-browsers (cloud containers
// often have one) is used when it is there.
function playwrightChromium() {
  const root = '/opt/pw-browsers'
  if (!existsSync(root)) return null
  for (const folder of readdirSync(root)
    .filter(name => name.startsWith('chromium'))
    .sort()
    .reverse()) {
    for (const binary of ['chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome']) {
      const path = join(root, folder, binary)
      if (existsSync(path)) return path
    }
  }
  return null
}

const chrome = process.env.CHROME_BIN || (!process.env.CI ? playwrightChromium() : null)

// The sandbox of Chrome cannot start in a container, or as root.
const noSandbox = process.env.CI || process.getuid?.() === 0

if (typeof module !== 'undefined') {
  module.exports = {
    test_page: 'tests/index.html?hidepassed',
    cwd: 'dist',
    disable_watching: true,
    launch_in_ci: ['Chrome'],
    launch_in_dev: ['Chrome'],
    browser_start_timeout: 120,
    browser_disconnect_timeout: 30,
    ...(chrome && { browser_paths: { Chrome: chrome } }),
    browser_args: {
      Chrome: {
        ci: [
          noSandbox ? '--no-sandbox' : null,
          '--headless',
          '--disable-dev-shm-usage',
          '--disable-software-rasterizer',
          '--mute-audio',
          '--remote-debugging-port=0',
          '--window-size=1440,900',
        ].filter(Boolean),
      },
    },
  }
}
