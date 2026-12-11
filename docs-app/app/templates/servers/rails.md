# Rails

`foreman-rails` is the Rails engine of Foreman. It has the JSON:API on ActiveRecord, the session
events over ActionCable through Dovetail, a Pundit-style policy hook, and an agent runtime. It
uses `foreman-harness`, the Ruby core, for the rules of the API and the runtime. Both gems are
on RubyGems.org. Install the engine with `bundle add foreman-rails`.

```ruby
# config/initializers/foreman.rb
Foreman::Rails.configure do |config|
  config.authenticate = ->(token) { User.find_by(api_token: token) } # the principal, or nil
  config.policy = ForemanPolicy
  config.vault = Foreman::Harness::Vault.new(key: Rails.application.credentials.foreman_key)
  config.webhooks = Foreman::Harness::Webhooks.new(allow: ["tools.example.com"], secret: webhook_secret)
  config.tools = { "add" => ->(arguments) { arguments["a"] + arguments["b"] } }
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

The migrations make two tables: `foreman_records` (type, id, JSON payload) and `foreman_links`
(one row for each related id, for the filters of the lists).

## The options

| Option                  | What it does                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ |
| `authenticate`          | The principal of a bearer token, or nil. Required.                                                           |
| `policy`                | A policy class (`index?`, `show?`, `create?`, `update?`, `destroy?`, `join?`, `write?`).                     |
| `authorize`             | Or a plain hook: `authorize(principal, action, resource)`.                                                   |
| `rate_limiter`          | A `Foreman::Harness::RateLimiter`.                                                                           |
| `provider_for`          | `provider_for(agent, provider)` gives the provider of an agent for the runtime.                              |
| `vault`                 | A `Foreman::Harness::Vault`. With no `provider_for`, the `provider` resource and its `credentialRef` choose. |
| `tools`                 | `{ name => callable(arguments) }` for the tools with `execution: server`.                                    |
| `webhooks`              | A `Foreman::Harness::Webhooks` for the webhook tools and the hooks of the registry.                          |
| `prices`                | `{ model => { "input", "output", "cacheRead", "cacheWrite" } }`, in USD for each million tokens.             |
| `spawn`                 | Runs a turn in the background. Default: a thread in the Rails executor.                                      |
| `contents`              | The store of the attachment bytes (`get`, `put`, `delete`). Default: memory, for one process.                |
| `run_turn`              | `run_turn(turn, session_id)` replaces the runtime.                                                           |
| `on_answer`, `on_error` | `on_answer(approval, approved)` and `on_error(error)`.                                                       |
| `tracer`                | An OpenTelemetry tracer, as `OpenTelemetry.tracer_provider.tracer("foreman-rails")`.                         |

With no `run_turn`, no `provider_for` and no `vault`, an agent turn fails.

## The runtime

The runtime has the session, turn and tool-call machines and the model loop. It has the same
rules as the [Node server](node.md): stop, `session-busy` (409), multi-agent turns, approvals
with `tool.resume`, and the budgets of the session (429 `budget-exceeded`). The model loop gives
the model the full history of the session.

`Foreman::Harness::AnthropicProvider` (the Messages API) and `Foreman::Harness::OpenAIProvider`
(Chat Completions, also for OpenAI-compatible servers and Ollama) speak HTTP. Each takes
`api_key:` and `base_url:`. A provider of your own has `chat(request, cancel) { |text| … }`. It
gives `{ "parts", "stopReason", "usage" }`.

The tracer gets the spans `invoke_agent <agent>`, `chat <model>` and `execute_tool <tool>`.

## The vault, webhooks and hooks

The vault seals and opens the same secrets as the vault of the Node server. `resolve` takes
`vault:` and `env:` references. A webhook call is a signed POST (`Foreman-Signature`) to a host
on the allow list. A `hook` resource gets `{ hook, event }` for each session event of its type.
See [tool execution](../features/tool-execution.md) and [safety](../features/safety.md).

## Lists and attachments

A list takes `page[size]` (1 to 1000) and `page[after]`. When more records exist, the answer has
`links.next`. A list with no page parameters gives each record. The filters run in SQL on the
`foreman_links` table.

`POST /foreman/attachments/{id}/content` takes the bytes of an attachment, up to 10 MiB. Give a
`contents` store on your file storage for more than one process.

`Foreman::Rails.bridge.emit(session_id, event)` sends a session event to the room of a session.

## Not done

After a restart, a turn that waited for an approval does not go on: the resources keep their
states.

The engine passes the conformance suite in process. See [the protocol](protocol.md).
