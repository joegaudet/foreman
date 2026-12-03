# Introduction

Foreman is the agent harness of the Ember Workbench. It connects an agent to an Ember app: model
providers, open-weight models, agent protocols, agent SDKs and CLI agents. It gives the app a
turn-based chat, voice, a branded livery, a skill store, and a registry for tools, rules,
skills, agents, MCP servers, hooks and liveries.

## Status

Foreman is on the bench. This guide grows with each milestone of the
[plan](https://github.com/joegaudet/foreman/blob/main/docs/plan.md).

## The contracts

The first milestone made the contracts that the other parts use:

- `@foreman-ts/protocol`: the session events, `parseEvent`, the JSON:API resources and the
  OpenAPI document.
- `@foreman-ts/machines`: the session, turn and tool-call machines (Switchyard).
- `@foreman-ts/conformance`: the server conformance suite, as HTTP requests and JSON fixtures.
- `@foreman-ts/test-support`: `FakeProvider` and `ForemanHarness`.
