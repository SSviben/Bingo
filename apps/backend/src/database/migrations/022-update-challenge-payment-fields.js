'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Remove payment_id column and its index
    const tableDescription = await queryInterface.describeTable('challenges');

    if (tableDescription.payment_id) {
      try {
        await queryInterface.removeIndex(
          'challenges',
          'challenges_payment_id_unique'
        );
      } catch (error) {
        // Index might not exist, continue with column removal
      }
      await queryInterface.removeColumn('challenges', 'payment_id');
    }

    // Add payment_intent_id column
    await queryInterface.addColumn('challenges', 'payment_intent_id', {
      type: Sequelize.UUID,
      allowNull: true,
    });

    // Add promo_code column
    await queryInterface.addColumn('challenges', 'promo_code', {
      type: Sequelize.STRING,
      allowNull: true,
    });

    // Create indexes
    await queryInterface.addIndex('challenges', ['payment_intent_id']);
    await queryInterface.addIndex('challenges', ['promo_code']);
  },

  down: async (queryInterface, Sequelize) => {
    // Remove new columns
    await queryInterface.removeColumn('challenges', 'payment_intent_id');
    await queryInterface.removeColumn('challenges', 'promo_code');

    // Re-add payment_id column
    await queryInterface.addColumn('challenges', 'payment_id', {
      type: Sequelize.UUID,
      allowNull: true,
      unique: true,
      references: {
        model: 'payments',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });

    // Re-create index for payment_id
    await queryInterface.addIndex('challenges', ['payment_id'], {
      unique: true,
      name: 'challenges_payment_id_unique',
    });
  },
};
