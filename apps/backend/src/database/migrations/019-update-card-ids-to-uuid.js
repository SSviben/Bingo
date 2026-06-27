'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // First, we need to drop the existing column and recreate it with the new type
    // This is necessary because PostgreSQL doesn't allow direct type changes for ARRAY columns

    // Remove the existing column
    await queryInterface.removeColumn('bingo_tasks', 'card_ids');

    // Add the column back with UUID array type
    await queryInterface.addColumn('bingo_tasks', 'card_ids', {
      type: Sequelize.ARRAY(Sequelize.UUID),
      allowNull: false,
      defaultValue: [],
    });
  },

  down: async (queryInterface, Sequelize) => {
    // Revert back to string array
    await queryInterface.removeColumn('bingo_tasks', 'card_ids');

    await queryInterface.addColumn('bingo_tasks', 'card_ids', {
      type: Sequelize.ARRAY(Sequelize.STRING),
      allowNull: false,
      defaultValue: [],
    });
  },
};
