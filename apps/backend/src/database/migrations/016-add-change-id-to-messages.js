'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('messages', 'challenge_id', {
      type: Sequelize.UUID,
      allowNull: true,
      references: {
        model: 'challenges',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });

    // Create index for challenge_id
    await queryInterface.addIndex('messages', ['challenge_id'], {
      name: 'messages_challenge_id_index',
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeIndex('messages', 'messages_challenge_id_index');
    await queryInterface.removeColumn('messages', 'challenge_id');
  },
};
