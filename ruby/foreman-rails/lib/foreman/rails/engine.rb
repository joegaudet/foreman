# frozen_string_literal: true

module Foreman
  module Rails
    # The engine. Mount it at /foreman. Each request goes to the Rack app of the API
    # (Foreman::Harness::Api) on the ActiveRecord store.
    class Engine < ::Rails::Engine
      engine_name "foreman"
      endpoint ->(env) { Foreman::Rails.api.call(env) }

      # The app gets the migration of the `foreman_records` table.
      initializer "foreman.migrations" do |app|
        unless app.root.to_s == root.to_s
          config.paths["db/migrate"].expanded.each { |path| app.config.paths["db/migrate"] << path }
        end
      end

      config.after_initialize do
        config = Foreman::Rails.config
        Foreman::Rails.install_dovetail if config.install_dovetail && config.authenticate
      end
    end
  end
end
