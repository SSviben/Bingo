'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('users', 'marketing_consent', {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    });
    await queryInterface.addColumn('users', 'marketing_consent_at', {
      type: Sequelize.DATE,
      allowNull: true,
    });
  },

  down: async queryInterface => {
    await queryInterface.removeColumn('users', 'marketing_consent_at');
    await queryInterface.removeColumn('users', 'marketing_consent');
  },
};
