'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('payments', 'type', {
      type: Sequelize.STRING,
      allowNull: true,
    });

    // Add index for better query performance
    await queryInterface.addIndex('payments', ['type']);
  },

  down: async (queryInterface, Sequelize) => {
    // Remove index first
    await queryInterface.removeIndex('payments', ['type']);

    // Remove column
    await queryInterface.removeColumn('payments', 'type');
  },
};
