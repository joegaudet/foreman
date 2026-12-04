# frozen_string_literal: true

require "json"
require "logger"
require "minitest/autorun"
require "rack/mock"
require "rails"
require "active_record/railtie"
require "action_cable/engine"
require "foreman/rails"

# The smallest Rails app for the tests: ActiveRecord on SQLite in memory, ActionCable, and the
# Foreman engine at /foreman.
class TestApp < Rails::Application
  config.load_defaults 7.1
  config.eager_load = false
  config.secret_key_base = "test"
  config.logger = Logger.new(nil)
  config.cache_store = :memory_store
  config.hosts.clear
  # The app is not the engine, as in a host app.
  config.root = __dir__
end

ENV["DATABASE_URL"] = "sqlite3::memory:"
TestApp.initialize!
ActiveRecord::Migration.verbose = false
ActionCable.server.config.cable = { "adapter" => "async" }
ActionCable.server.config.logger = Logger.new(nil)
TestApp.routes.draw { mount Foreman::Rails::Engine => "/foreman" }
require_relative "../db/migrate/20261204000000_create_foreman_records"
require_relative "../db/migrate/20261205000000_create_foreman_links"
CreateForemanRecords.migrate(:up)
CreateForemanLinks.migrate(:up)
# Each SQLite connection in memory is a new database, so the threads of the agent turns share
# the connection of the tests.
ActiveRecord::Base.connection_pool.pin_connection!(true)

# A wire in memory: it keeps each frame that the Dovetail server sends.
class Wire
  attr_reader :frames

  def initialize = @frames = []
  def send_text(text) = @frames << JSON.parse(text)
  def close(*) = nil
  def take = @frames.shift
end

module ForemanTest
  MEDIA = "application/vnd.api+json"
  PRINCIPALS = { "conformance" => { "id" => "conformance" }, "other" => { "id" => "other" } }.freeze

  # A new configuration, an empty table and a new Dovetail server before each test.
  # With `cable: true`, the members of a room are ActionCable streams, as in an app. Else they
  # are in memory, so a Wire gets the frames.
  def reset_foreman(cable: false, &)
    Foreman::Rails::Record.delete_all
    Foreman::Rails::Link.delete_all
    Foreman::Rails.reset!
    Dovetail::Rails.reset!
    Dovetail::Rails.configure { |c| c.fanout = Dovetail::LocalFanout.new } unless cable
    Foreman::Rails.configure do |config|
      config.authenticate = ->(token) { PRINCIPALS[token] }
      yield config if block_given?
    end
  end

  def request(method, path, body: nil, token: "conformance")
    env = { "HTTP_ACCEPT" => MEDIA }
    env["HTTP_AUTHORIZATION"] = "Bearer #{token}" if token
    unless body.nil?
      env["CONTENT_TYPE"] = MEDIA
      env[:input] = JSON.generate(body)
    end
    response = Rack::MockRequest.new(Rails.application).request(method, path, env)
    [response.status, response.headers, response.body.empty? ? nil : JSON.parse(response.body)]
  end

  def create(type, attributes, token: "conformance")
    plural = Foreman::Harness::Resources.plural(type)
    request("POST", "/foreman/#{plural}", body: { "data" => { "type" => type, "attributes" => attributes } }, token: token)
  end
end
