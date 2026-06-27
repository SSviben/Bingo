'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tableDescription = await queryInterface.describeTable('challenges');

    if (!tableDescription.payment_id) {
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

      // Create index for the payment_id column
      await queryInterface.addIndex('challenges', ['payment_id'], {
        unique: true,
        name: 'challenges_payment_id_unique',
      });
    }
  },

  down: async (queryInterface, Sequelize) => {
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
  },
};
