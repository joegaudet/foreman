# frozen_string_literal: true

require_relative "test_helper"

class PolicyTest < Minitest::Test
  # A policy of the host, in the style of Pundit.
  class SessionPolicy < Foreman::Rails::Policy
    def index? = principal["id"] == "admin"
    def show? = resource["id"] != "secret"
    def destroy? = false
  end

  def authorize = Foreman::Rails::PolicyAuthorize.new(SessionPolicy)

  def test_each_action_goes_to_the_method_of_the_policy
    admin = { "id" => "admin" }
    assert authorize.call(admin, "list", { "type" => "session" })
    refute authorize.call({ "id" => "u" }, "list", { "type" => "session" })
    refute authorize.call(admin, "read", { "type" => "session", "id" => "secret" })
    refute authorize.call(admin, "delete", { "type" => "session", "id" => "s1" })
  end

  def test_the_base_policy_allows_each_action
    policy = Foreman::Rails::Policy.new({ "id" => "u" }, { "type" => "tool" })
    assert(%i[index? show? create? update? destroy? join? write?].all? { |name| policy.public_send(name) })
  end

  def test_the_actions_of_the_protocol
    assert_equal({ "list" => :index?, "read" => :show?, "create" => :create?, "update" => :update?,
                   "delete" => :destroy?, "join" => :join?, "send" => :write? }, Foreman::Rails::PolicyAuthorize::METHODS)
  end

  def test_a_policy_can_be_one_class_for_each_type
    policies = { "session" => SessionPolicy }
    authorize = Foreman::Rails::PolicyAuthorize.new(->(resource) { policies.fetch(resource["type"], Foreman::Rails::Policy) })
    refute authorize.call({ "id" => "u" }, "list", { "type" => "session" })
    assert authorize.call({ "id" => "u" }, "list", { "type" => "tool" })
  end
end
