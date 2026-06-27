'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Then add the column with the ENUM type
    await queryInterface.addColumn('progress', 'awards', {
      type: Sequelize.ARRAY(Sequelize.STRING),
      allowNull: true,
      defaultValue: [],
    });
  },

  down: async (queryInterface, Sequelize) => {
    // Remove the column first
    await queryInterface.removeColumn('progress', 'awards');
  },
};
