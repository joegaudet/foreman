# frozen_string_literal: true

require_relative "test_helper"

class WebhooksTest < Minitest::Test
  H = Foreman::Harness
  NOW = 1_764_800_000

  def setup
    @calls = []
    @answer = [200, '{"ok":true}']
  end

  def webhooks(**options)
    transport = lambda do |url, headers, body|
      @calls << { url: url, headers: headers, body: body }
      @answer
    end
    H::Webhooks.new(allow: ["tools.example.com", "*.hooks.test"], secret: "s3cret", transport: transport,
                    clock: -> { NOW }, **options)
  end

  def test_a_call_is_a_signed_post_of_json
    assert_equal({ "ok" => true }, webhooks.call("https://tools.example.com/run", { "a" => 1 }))
    call = @calls.first
    assert_equal '{"a":1}', call[:body]
    assert_equal "application/json", call[:headers]["content-type"]
    signature = call[:headers]["foreman-signature"]
    assert_match(/\At=#{NOW},v1=\h{64}\z/o, signature)
    assert H::Webhooks.verify("s3cret", signature, call[:body], now: NOW + 300)
    refute H::Webhooks.verify("s3cret", signature, call[:body], now: NOW + 301)
    refute H::Webhooks.verify("other", signature, call[:body], now: NOW)
    refute H::Webhooks.verify("s3cret", signature, '{"a":2}', now: NOW)
  end

  def test_the_signature_is_the_signature_of_node
    # signWebhook("s3cret", 1764800000000, '{"a":1}') in @foreman-ts/server.
    expected = OpenSSL::HMAC.hexdigest("SHA256", "s3cret", "#{NOW}.{\"a\":1}")
    assert_equal "t=#{NOW},v1=#{expected}", H::Webhooks.sign("s3cret", NOW, '{"a":1}')
  end

  def test_the_allow_list_and_the_url_rules_stop_ssrf
    hooks = webhooks
    ["https://evil.test/x", "https://169.254.169.254/latest", "http://tools.example.com/x",
     "https://user:pw@tools.example.com/x", "https://tools.example.com.evil.test/x", "https://hooks.test/x",
     "not a url", "file:///etc/passwd"].each do |url|
      assert_raises(H::WebhookError, url) { hooks.call(url, {}) }
    end
    assert_empty @calls
    hooks.call("https://a.b.hooks.test/x", {})
    webhooks(allow_http: true).call("http://tools.example.com/x", {})
    assert_equal 2, @calls.length
  end

  def test_the_answer_must_be_2xx_json_of_1_mib_or_less
    @answer = [302, ""]
    assert_raises(H::WebhookError) { webhooks.call("https://tools.example.com/x", {}) }
    @answer = [200, "nope"]
    assert_raises(H::WebhookError) { webhooks.call("https://tools.example.com/x", {}) }
    @answer = [200, "\"#{'x' * (1024 * 1024)}\""]
    assert_raises(H::WebhookError) { webhooks.call("https://tools.example.com/x", {}) }
  end

  def test_hooks_send_each_matching_event_to_each_enabled_hook
    resources = H::Resources.new
    hook = ->(name, event, enabled = true) do
      resources.insert("hook", { "attributes" => { "name" => name, "event" => event, "url" => "https://tools.example.com/#{name}",
                                                   "enabled" => enabled } })
    end
    hook.call("all", "*")
    hook.call("done", "notification.run-done")
    hook.call("machines", "machine")
    hook.call("off", "*", false)
    errors = []
    hooks = H::Hooks.new(resources: resources, webhooks: webhooks, spawn: ->(&work) { work.call },
                         on_error: ->(error) { errors << error })
    hooks.dispatch({ "type" => "notification", "kind" => "run-done", "title" => "Done" })
    assert_equal %w[all done], @calls.map { |call| call[:url].split("/").last }
    assert_equal({ "hook" => "all", "event" => { "type" => "notification", "kind" => "run-done", "title" => "Done" } },
                 JSON.parse(@calls.first[:body]))
    @answer = [500, ""]
    hooks.dispatch({ "type" => "machine" })
    assert_equal 2, errors.length
  end

  # A store that counts its lists of hooks.
  class CountingStore < H::MemoryStore
    attr_reader :hook_lists

    def initialize
      super
      @hook_lists = 0
    end

    def list(type)
      @hook_lists += 1 if type == "hook"
      super
    end
  end

  def test_hooks_do_not_list_the_hooks_for_each_token_and_see_a_changed_hook
    store = CountingStore.new
    resources = H::Resources.new(store: store)
    hooks = H::Hooks.new(resources: resources, webhooks: webhooks, spawn: ->(&work) { work.call })
    50.times { |index| hooks.dispatch({ "type" => "token.delta", "text" => index.to_s }) }
    assert_operator store.hook_lists, :<=, 1
    hook = resources.insert("hook", { "attributes" => { "name" => "deltas", "event" => "token.delta",
                                                        "url" => "https://tools.example.com/deltas" } })
    hooks.dispatch({ "type" => "token.delta", "text" => "x" })
    assert_equal 1, @calls.length
    resources.patch("hook", hook["id"], { "enabled" => false })
    hooks.dispatch({ "type" => "token.delta", "text" => "y" })
    assert_equal 1, @calls.length
  end
end
