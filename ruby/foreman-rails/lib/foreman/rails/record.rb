# frozen_string_literal: true

module Foreman
  module Rails
    # One resource in the `foreman_records` table. `payload` has the attributes and the
    # relationships as JSON.
    class Record < ActiveRecord::Base
      self.table_name = "foreman_records"
    end
  end
end
