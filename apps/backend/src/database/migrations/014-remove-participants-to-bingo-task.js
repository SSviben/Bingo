'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tableDescription = await queryInterface.describeTable('bingo_tasks');

    if (tableDescription.participants) {
      await queryInterface.removeColumn('bingo_tasks', 'participants');
    }
  },

  down: async (queryInterface, Sequelize) => {
    const tableDescription = await queryInterface.describeTable('bingo_tasks');

    if (!tableDescription.participants) {
      await queryInterface.addColumn('bingo_tasks', 'participants', {
        type: Sequelize.ARRAY(Sequelize.STRING),
        allowNull: false,
        defaultValue: [],
      });
    }
  },
};
