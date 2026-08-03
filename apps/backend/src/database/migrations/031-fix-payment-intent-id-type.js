'use strict';

const UUID_PATTERN =
  '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';

module.exports = {
  up: async queryInterface => {
    // Stripe payment intent ids are 'pi_...' strings, not UUIDs. Migration 022
    // typed this column UUID, so every paid-plan insert failed with 22P02.
    await queryInterface.sequelize.query(`
      ALTER TABLE challenges
      ALTER COLUMN payment_intent_id TYPE VARCHAR(255)
      USING payment_intent_id::text;
    `);
  },

  down: async queryInterface => {
    // Only values that are already UUID-shaped can survive the reverse cast.
    await queryInterface.sequelize.query(`
      UPDATE challenges
      SET payment_intent_id = NULL
      WHERE payment_intent_id IS NOT NULL
        AND payment_intent_id !~ '${UUID_PATTERN}';
    `);

    await queryInterface.sequelize.query(`
      ALTER TABLE challenges
      ALTER COLUMN payment_intent_id TYPE UUID
      USING payment_intent_id::uuid;
    `);
  },
};
