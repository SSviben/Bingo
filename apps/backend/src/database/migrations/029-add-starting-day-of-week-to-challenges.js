'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('challenges', 'starting_day_of_week', {
      type: Sequelize.ENUM(
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
        'friday',
        'saturday',
        'sunday'
      ),
      allowNull: false,
      defaultValue: 'monday',
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeColumn('challenges', 'starting_day_of_week');
  },
};
