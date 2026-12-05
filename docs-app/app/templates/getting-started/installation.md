# Installation

Foreman needs Node 24 or later, Ember 6.12 or later, and Joinery.

> The packages are not on npm yet. The names on this page are the names that Foreman will
> publish. Until then, use the packages of the repository. See "The release" at the end of
> this page.

## The Ember app

```bash
pnpm add @foreman-ts/ember @foreman-ts/livery @foreman-ts/voice @ember-joinery/ember
```

`@foreman-ts/ember` is a v2 addon. Import the Joinery styles once, for example in `app/app.ts`:

```ts
import '@ember-joinery/ember/tokens.css'
import '@ember-joinery/ember/joinery.css'
```

Add `@foreman-ts/inspector` for the inspector panel.

## The Node server

```bash
pnpm add @foreman-ts/server @foreman-ts/core @foreman-ts/provider-anthropic
```

Add the provider packages and the agent adapters that you use:

| Package                          | Use it for                                                 |
| -------------------------------- | ---------------------------------------------------------- |
| `@foreman-ts/provider-anthropic` | The Anthropic Messages API                                 |
| `@foreman-ts/provider-openai`    | OpenAI and each OpenAI-compatible endpoint                 |
| `@foreman-ts/provider-ollama`    | The native Ollama API                                      |
| `@foreman-ts/provider-webllm`    | WebLLM in the browser                                      |
| `@foreman-ts/agent-ag-ui`        | Remote agents over AG-UI                                   |
| `@foreman-ts/agent-a2a`          | Remote agents over A2A                                     |
| `@foreman-ts/agent-mcp`          | MCP tools, prompts and resources, and an agent over MCP    |
| `@foreman-ts/agent-sdk`          | The Claude Agent SDK, the AI SDK, LangGraph, OpenAI Agents |
| `@foreman-ts/agent-acp`          | CLI agents over ACP or stdio                               |

## Rails and FastAPI

The Rails engine is the gem `foreman-rails`. The FastAPI package is `foreman-fastapi`. See
[Rails](../servers/rails.md) and [FastAPI](../servers/fastapi.md).

## The CLI

```bash
npm install --global @foreman-ts/cli
```

See [the CLI](../cli/index.md).

## The release

Foreman is not on npm, RubyGems or PyPI. Foreman uses Dovetail for the realtime traffic, and
Dovetail is not on npm either. `@foreman-ts/server`, `@foreman-ts/ember` and `@foreman-ts/cli`
install Dovetail packages, so the first release of Foreman comes after the release of
Dovetail. `scripts/release-check.mjs` stops a release until then.

To use Foreman today, build it from the repository:

```bash
git clone https://github.com/joegaudet/foreman.git
cd foreman
node scripts/vendor-link.mjs
pnpm install
pnpm build
```

`node scripts/vendor-link.mjs` builds Dovetail from a pinned commit into `.vendor/`. It needs
git and the network. `pnpm install` fails until `.vendor/` has the packages. Then add the
packages to your app from their folders, for example with `pnpm add <path>/packages/ember`.
[docs/gate.md](https://github.com/joegaudet/foreman/blob/main/docs/gate.md) has the steps for
the Ruby and Python packages.
