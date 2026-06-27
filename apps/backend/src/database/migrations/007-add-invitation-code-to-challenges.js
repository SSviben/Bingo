'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('challenges', 'invitation_code', {
      type: Sequelize.STRING,
      allowNull: true,
      unique: true,
    });

    // Create unique index for better performance
    await queryInterface.addIndex('challenges', ['invitation_code'], {
      unique: true,
      name: 'challenges_invitation_code_unique',
    });
  },

  down: async (queryInterface, Sequelize) => {
    // Remove the index first
    await queryInterface.removeIndex(
      'challenges',
      'challenges_invitation_code_unique'
    );

    // Remove the column
    await queryInterface.removeColumn('challenges', 'invitation_code');
  },
};
