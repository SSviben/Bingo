'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.changeColumn('users', 'password', {
      type: Sequelize.STRING,
      allowNull: true,
    });
  },

  down: async (queryInterface, Sequelize) => {
    // First, update any null passwords to a placeholder for rollback
    await queryInterface.sequelize.query(
      "UPDATE users SET password = 'PLACEHOLDER_PASSWORD' WHERE password IS NULL"
    );

    await queryInterface.changeColumn('users', 'password', {
      type: Sequelize.STRING,
      allowNull: false,
    });
  },
};
