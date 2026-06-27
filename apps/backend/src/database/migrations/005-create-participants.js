'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('participants', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
      },
      user_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: {
          model: 'users',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      email: {
        type: Sequelize.STRING,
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
      joined_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      is_organizer: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      status: {
        type: Sequelize.ENUM('joined', 'left', 'rejected', 'pending', 'banned', 'finished'),
        allowNull: false,
        defaultValue: 'pending',
      },
      locked: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      points: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      wild_cards: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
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

    // Create unique index for email and challenge_id combination
    await queryInterface.addIndex('participants', ['email', 'challenge_id'], {
      unique: true,
      name: 'participants_email_challenge_unique',
    });

    // Create additional indexes
    await queryInterface.addIndex('participants', ['challenge_id']);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable('participants');
  },
}; 