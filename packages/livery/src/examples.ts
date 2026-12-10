// One example livery for each launcher mode. The stories and the demo use them. Each text
// color has a contrast of 4.5:1 or more on its background, in light and in dark (a unit test
// checks it).
import type { LauncherMode, Livery } from './model'

const harbor: Livery = {
  name: 'harbor',
  tokens: {
    light: {
      background: '#ffffff',
      foreground: '#0c1a2b',
      primary: '#0f766e',
      primaryForeground: '#ffffff',
      muted: '#f0fdfa',
      mutedForeground: '#3f5f5b',
      accent: '#ccfbf1',
      accentForeground: '#134e4a',
      border: '#cbd5e1',
      ring: '#0d9488',
    },
    dark: {
      background: '#04131a',
      foreground: '#e6fffb',
      primary: '#5eead4',
      primaryForeground: '#042f2e',
      muted: '#0b2a30',
      mutedForeground: '#9cc9c3',
      accent: '#134e4a',
      accentForeground: '#ccfbf1',
      border: '#1e3a40',
      ring: '#2dd4bf',
    },
    radius: 'large',
    density: 'comfortable',
  },
  personas: [
    {
      agent: 'concierge',
      name: 'Harbor Desk',
      accent: '#0d9488',
      greeting: 'Welcome aboard. What can I help you find?',
      voice: 'alloy',
      indicator: 'orb',
    },
  ],
  launcher: { mode: 'bubble', header: 'Harbor Desk' },
}

const greenhouse: Livery = {
  name: 'greenhouse',
  tokens: {
    light: {
      background: '#fbfdf8',
      foreground: '#142112',
      primary: '#3f6212',
      primaryForeground: '#ffffff',
      muted: '#ecfccb',
      mutedForeground: '#4d5a3f',
      accent: '#d9f99d',
      accentForeground: '#1a2e05',
      border: '#d9e3cc',
      ring: '#65a30d',
    },
    dark: {
      background: '#0d140b',
      foreground: '#ecfccb',
      primary: '#a3e635',
      primaryForeground: '#1a2e05',
      muted: '#1a2614',
      mutedForeground: '#a8b89a',
      accent: '#365314',
      accentForeground: '#ecfccb',
      border: '#2b3a24',
      ring: '#84cc16',
    },
    radius: 'medium',
    density: 'comfortable',
  },
  personas: [
    {
      agent: 'gardener',
      name: 'Fern',
      accent: '#65a30d',
      greeting: 'Hello. Ask me about your plants.',
      indicator: 'bars',
    },
    { agent: 'botanist', name: 'Doctor Moss', accent: '#4d7c0f', indicator: 'ring' },
  ],
  launcher: { mode: 'side-panel', header: 'Greenhouse help' },
}

const nightShift: Livery = {
  name: 'night-shift',
  tokens: {
    light: {
      background: '#f5f7ff',
      foreground: '#111827',
      primary: '#4338ca',
      primaryForeground: '#ffffff',
      muted: '#e8ebfb',
      mutedForeground: '#4b5563',
      accent: '#e0e7ff',
      accentForeground: '#312e81',
      border: '#d1d5f0',
      ring: '#6366f1',
    },
    dark: {
      background: '#070b1a',
      foreground: '#e5e9ff',
      primary: '#a5b4fc',
      primaryForeground: '#1e1b4b',
      muted: '#141a33',
      mutedForeground: '#a1a8c8',
      accent: '#312e81',
      accentForeground: '#e0e7ff',
      border: '#252c4d',
      ring: '#818cf8',
    },
    fonts: {
      body: "'IBM Plex Sans', system-ui, sans-serif",
      heading: "'IBM Plex Mono', ui-monospace, monospace",
      mono: "'IBM Plex Mono', ui-monospace, monospace",
    },
    radius: 'small',
    density: 'spacious',
  },
  personas: [
    {
      agent: 'on-call',
      name: 'Night Shift',
      accent: '#6366f1',
      greeting: 'The pager is quiet. What do you want to check?',
      voice: 'onyx',
      indicator: 'waveform',
    },
  ],
  launcher: { mode: 'full-page', header: 'Night Shift console' },
}

const paper: Livery = {
  name: 'paper',
  tokens: {
    light: {
      background: '#fffdf7',
      foreground: '#292524',
      primary: '#9a3412',
      primaryForeground: '#ffffff',
      muted: '#f5f0e6',
      mutedForeground: '#57534e',
      accent: '#ffedd5',
      accentForeground: '#7c2d12',
      border: '#e7dfd0',
      ring: '#c2410c',
    },
    dark: {
      background: '#1c1917',
      foreground: '#f5f5f4',
      primary: '#fdba74',
      primaryForeground: '#431407',
      muted: '#292524',
      mutedForeground: '#b5aea8',
      accent: '#431407',
      accentForeground: '#fed7aa',
      border: '#3a3330',
      ring: '#fb923c',
    },
    fonts: { body: "Georgia, 'Times New Roman', serif", heading: 'Georgia, serif' },
    radius: 'none',
    density: 'compact',
  },
  personas: [
    {
      agent: 'editor',
      name: 'The Editor',
      accent: '#c2410c',
      greeting: 'Paste a paragraph, and I will make it shorter.',
      indicator: 'ring',
    },
  ],
  launcher: { mode: 'inline', header: 'Ask the editor' },
}

/** One example livery for each launcher mode, in the order of `LAUNCHER_MODES`. */
export const exampleLiveries: Readonly<Record<LauncherMode, Livery>> = {
  bubble: harbor,
  'side-panel': greenhouse,
  'full-page': nightShift,
  inline: paper,
}
