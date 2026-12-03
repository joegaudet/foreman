import { PageNav } from 'kolay/components'
import { title } from '../titles.ts'

const SITE = 'https://joegaudet.com/foreman/'

/** On phones the contents start collapsed, so the page is not pushed below the fold. */
const WIDE = typeof matchMedia === 'function' && matchMedia('(min-width: 861px)').matches

/**
 * The chrome of the guide: header, contents and footer. Wave 6 adds the Foreman gem as the
 * logo and the shared Workbench footer (docs/plan.md, "Brand").
 */
<template>
  <header class='guide-header'>
    <a class='guide-brand' href={{SITE}}>
      <strong>Foreman</strong>
      <span class='guide-tag'>Guide</span>
    </a>
    <nav aria-label='Site'>
      <a href={{SITE}}>Home</a>
      <a href='https://github.com/joegaudet/foreman'>GitHub</a>
    </nav>
  </header>

  <div class='guide-layout'>
    <details class='guide-sidebar' open={{WIDE}}>
      <summary>Contents</summary>
      <PageNav aria-label='Guide'>
        <:page as |x|>
          <x.Link>{{title x.page.name}}</x.Link>
        </:page>
        <:collection as |x|>
          {{title x.collection.name}}
        </:collection>
      </PageNav>
    </details>

    <main class='guide-main'>
      {{outlet}}
    </main>
  </div>

  <footer class='guide-footer'>
    <p>
      Foreman is part of
      <a href='https://joegaudet.com/ember-workbench/'>Ember Workbench</a>. MIT licence.
    </p>
  </footer>
</template>
