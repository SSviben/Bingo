'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tableDescription = await queryInterface.describeTable('bingo_tasks');

    if (!tableDescription.status) {
      await queryInterface.addColumn('bingo_tasks', 'status', {
        type: Sequelize.ENUM('finished', 'in_progress', 'ready', 'not_ready'),
        allowNull: false,
        defaultValue: 'not_ready',
      });
    }
  },

  down: async (queryInterface, Sequelize) => {
    const tableDescription = await queryInterface.describeTable('bingo_tasks');

    if (tableDescription.status) {
      await queryInterface.removeColumn('bingo_tasks', 'status');
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_bingo_tasks_status";'
      );
    }
  },
};
