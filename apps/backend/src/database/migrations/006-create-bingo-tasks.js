'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('bingo_tasks', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
      },
      card_ids: {
        type: Sequelize.ARRAY(Sequelize.STRING),
        allowNull: false,
      },
      week_number: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      challenge_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'challenges',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      participants: {
        type: Sequelize.ARRAY(Sequelize.STRING),
        allowNull: false,
        defaultValue: [],
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });

    // Create indexes
    await queryInterface.addIndex('bingo_tasks', ['challenge_id']);
    await queryInterface.addIndex('bingo_tasks', ['week_number']);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('bingo_tasks');
  },
}; 