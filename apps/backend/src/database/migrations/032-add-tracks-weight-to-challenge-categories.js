'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('challenge_categories', 'tracks_weight', {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    });

    await queryInterface.sequelize.query(
      `UPDATE challenge_categories SET tracks_weight = true WHERE name = 'Weight loss'`
    );
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeColumn('challenge_categories', 'tracks_weight');
  },
};
