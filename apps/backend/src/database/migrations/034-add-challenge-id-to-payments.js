'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('payments', 'challenge_id', {
      type: Sequelize.UUID,
      allowNull: true,
      references: {
        model: 'challenges',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    });

    await queryInterface.addIndex('payments', ['challenge_id']);

    // Backfill Stripe rows from the existing payment_intent link. Apple IAP rows
    // never carried one, so they stay null and are attributed going forward.
    await queryInterface.sequelize.query(`
      UPDATE payments p
      SET challenge_id = c.id
      FROM challenges c
      WHERE p.payment_intent IS NOT NULL
        AND c.payment_intent_id = p.payment_intent
    `);
  },

  down: async (queryInterface) => {
    await queryInterface.removeIndex('payments', ['challenge_id']);
    await queryInterface.removeColumn('payments', 'challenge_id');
  },
};
