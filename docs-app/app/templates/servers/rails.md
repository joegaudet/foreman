# Rails

`foreman-rails` is the Rails engine of Foreman. It has the JSON:API on ActiveRecord, the session
events over ActionCable through Dovetail, and a Pundit-style policy hook. It uses
`foreman-harness`, the Ruby core, for the rules of the API. Neither gem is on rubygems.org yet.

```ruby
# config/initializers/foreman.rb
Foreman::Rails.configure do |config|
  config.authenticate = ->(token) { User.find_by(api_token: token) } # the principal, or nil
  config.policy = ForemanPolicy
end

# app/policies/foreman_policy.rb
class ForemanPolicy < Foreman::Rails::Policy
  def destroy? = principal.admin?
end

# config/routes.rb
mount Foreman::Rails::Engine => "/foreman"
mount ActionCable.server => "/cable"
```

```bash
bin/rails foreman:install:migrations
bin/rails db:migrate
```

The migration makes one table, `foreman_records` (type, id, JSON payload).

## The options

| Option                  | What it does                                                                             |
| ----------------------- | ---------------------------------------------------------------------------------------- |
| `authenticate`          | The principal of a bearer token, or nil. Required.                                       |
| `policy`                | A policy class (`index?`, `show?`, `create?`, `update?`, `destroy?`, `join?`, `write?`). |
| `authorize`             | Or a plain hook: `authorize(principal, action, resource)`.                               |
| `rate_limiter`          | A `Foreman::Harness::RateLimiter`.                                                       |
| `run_turn`              | `run_turn(turn, session_id)` starts an agent turn. With no hook, the turn fails.         |
| `on_answer`, `on_error` | `on_answer(approval, approved)` and `on_error(error)`.                                   |
| `tracer`                | An OpenTelemetry tracer, as `OpenTelemetry.tracer_provider.tracer("foreman-rails")`.     |

`Foreman::Rails.bridge.emit(session_id, event)` sends a session event to the room of a session.
Your `run_turn` code sends the events of the turn this way.

## Not done

Ruby has no agent loop: `run_turn` is a host hook. The Rails engine has no machines (no busy
session 409), no stop, no webhook tools, no hooks, no vault and no budgets. An approval answer
does not resume a tool call. Lists filter in Ruby, with no SQL filters or pages.

The engine passes the conformance suite in process. See [the protocol](protocol.md).
