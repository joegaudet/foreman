// The layout of <Launcher>. The colors, the radius and the fonts come from the Joinery tokens
// (and so from <Livery>). The rules are not in a layer, so they win over the Joinery layer.
// The launcher writes them in a style element: the shared build of the addon has no type for
// a CSS import (see ADR 0038).
export const LAUNCHER_CSS = `
.foreman-launcher {
  --foreman-launcher-gap: var(--foreman-space, 1rem);
  font-family: var(--font-sans, inherit);
}

.foreman-launcher__panel[hidden] {
  display: none;
}

.foreman-launcher__panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border: 1px solid var(--border);
}

.foreman-launcher__panel:focus-visible {
  outline: 2px solid var(--ring);
  outline-offset: 2px;
}

.foreman-launcher__title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 1rem;
}

.foreman-launcher__logo {
  width: 1.5rem;
  height: 1.5rem;
  border-radius: calc(var(--radius, 0.625rem) * 0.6);
}

.foreman-launcher__content {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
}

/* A bubble: a round trigger at the bottom corner of the viewport, and the panel above it. */
.foreman-launcher[data-mode='bubble'] {
  position: fixed;
  inset-block-end: var(--foreman-launcher-gap);
  inset-inline-end: var(--foreman-launcher-gap);
  z-index: 50;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.75rem;
}

.foreman-launcher[data-mode='bubble'] .foreman-launcher__panel {
  width: min(24rem, calc(100vw - 2 * var(--foreman-launcher-gap)));
  height: min(36rem, calc(100vh - 6rem));
}

.foreman-launcher[data-mode='bubble'] .foreman-launcher__trigger {
  border-radius: 9999px;
}

/* A side panel: the panel along the inline end of the viewport, at full height. */
.foreman-launcher[data-mode='side-panel'] .foreman-launcher__panel {
  position: fixed;
  inset-block: 0;
  inset-inline-end: 0;
  z-index: 50;
  width: min(26rem, 100vw);
  border-radius: 0;
}

.foreman-launcher[data-mode='side-panel'] .foreman-launcher__trigger {
  position: fixed;
  inset-block-end: var(--foreman-launcher-gap);
  inset-inline-end: var(--foreman-launcher-gap);
  z-index: 40;
}

/* A full page: the panel fills the viewport. */
.foreman-launcher[data-mode='full-page'] {
  position: fixed;
  inset: 0;
  display: flex;
}

.foreman-launcher[data-mode='full-page'] .foreman-launcher__panel {
  flex: 1 1 auto;
  border: 0;
  border-radius: 0;
}

/* Inline: the panel fills the box that the host gives it. */
.foreman-launcher[data-mode='inline'] {
  display: flex;
  height: 100%;
}

.foreman-launcher[data-mode='inline'] .foreman-launcher__panel {
  flex: 1 1 auto;
}
`
