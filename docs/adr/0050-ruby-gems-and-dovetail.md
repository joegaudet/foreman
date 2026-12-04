# 0050: The Ruby gems, the Rails engine and Dovetail for Ruby

Status: accepted, 2026-12-04. Milestone M8.

## Context

The plan names two gems: `foreman-harness` (the Ruby core) and `foreman-rails` (the Rails
engine with ActiveRecord, ActionCable through Dovetail and a Pundit hook). The Node server has
the rules of the HTTP API (ADR 0027) and of the Dovetail bridge (ADR 0026). Dovetail has a Ruby
server gem (`dovetail`) and a Rails gem (`dovetail-rails`, with `Dovetail::Channel` on
ActionCable) in its repository, but they are not on rubygems.org.

## Decision

- **The core is a Rack app.** `foreman-harness` has the protocol constants, `parse_event`, the
  checks of the resources (ADR 0054), the resource service with the registry rules, the rate
  limiter, `Foreman::Harness::Api` (a Rack app of the HTTP API) and `Foreman::Harness::Bridge`.
  The order of the checks and each error are the same as in the Node server. The core needs
  only `rack` and `dovetail`, not Rails.
- **The engine sends each request to the Rack app.** `Foreman::Rails::Engine` has the Rack app
  as its `endpoint`. The host mounts the engine at `/foreman`. The engine does not use
  controllers, so the rules of the API are in one place for Rack and Rails.
- **The policy hook.** `config.authorize` is the hook of the protocol
  (`authorize(principal, action, resource)`). `config.policy` takes a Pundit-style class:
  `Policy.new(principal, resource)` with `index?`, `show?`, `create?`, `update?`, `destroy?`,
  `join?` and `write?`. A callable can give a policy class for each resource type. The method
  for the action `send` is `write?`, because `send` is a method of each Ruby object. The engine
  does not depend on the `pundit` gem.
- **Dovetail from the vendor link.** The Gemfiles take `dovetail` and `dovetail-rails` with a
  `path:` into `.vendor/src/dovetail/ruby/`. `scripts/vendor-link.mjs` fetches the pinned
  commit there before `pnpm install`. The gemspecs declare `~> 0.0`. When the Dovetail gems are
  on rubygems.org, remove the `path:` lines. This is the pattern of the npm packages (plan,
  "Dependencies that are not on npm yet").
- **ActionCable through Dovetail.** The transport is `Dovetail::Channel` of `dovetail-rails`.
  `Foreman::Rails.install_dovetail` (the engine calls it after the app starts) gives the
  session rooms to the bridge. The other rooms keep the `authorize` and `handle_write` hooks
  of the host. Dovetail uses the `authenticate` hook of Foreman when the host has none.
- **Agent turns.** Ruby has no agent loop. `run_turn(turn, session_id)` is a host hook. With no
  hook, an agent turn gets the state `error` and the bridge sends the `fail` event of the turn.
- **Approvals.** A `PATCH` of an approval keeps the answer and calls `on_answer(approval,
approved)`. A second answer gets 422.

## Consequences

The Rails engine passes the conformance cases through the Rails app. The gems cannot install
before `node scripts/vendor-link.mjs`. Ruby has no machines: the session state does not change
after a create, and the engine has no stop, no webhook tools, no hooks, no vault and no budget
checks.
