# frozen_string_literal: true

module Foreman
  module Rails
    # One related id of a resource in the `foreman_links` table (ADR 0132).
    class Link < ActiveRecord::Base
      self.table_name = "foreman_links"
    end
  end
end
