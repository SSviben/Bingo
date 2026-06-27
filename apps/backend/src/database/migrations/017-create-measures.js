'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('measures', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
      },
      user_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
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
      week_number: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      type: {
        type: Sequelize.STRING,
        allowNull: false,
      },
      value: {
        type: Sequelize.FLOAT,
        allowNull: false,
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

    await queryInterface.addIndex(
      'measures',
      ['user_id', 'challenge_id', 'week_number', 'type'],
      {
        unique: true,
        name: 'measures_user_challenge_week_type_unique',
      }
    );

    await queryInterface.addIndex('measures', ['user_id']);
    await queryInterface.addIndex('measures', ['challenge_id']);
    await queryInterface.addIndex('measures', ['week_number']);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('measures');
  },
};
