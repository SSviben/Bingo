'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('bingo_cards', 'font_color', {
      type: Sequelize.STRING,
      allowNull: true,
    });

    await queryInterface.addColumn('bingo_cards', 'font_name', {
      type: Sequelize.STRING,
      allowNull: true,
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeColumn('bingo_cards', 'font_name');
    await queryInterface.removeColumn('bingo_cards', 'font_color');
  },
};
