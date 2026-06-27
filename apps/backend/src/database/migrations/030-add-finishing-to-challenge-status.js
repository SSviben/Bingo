'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Add 'finishing' to the existing status enum
    await queryInterface.sequelize.query(`
      ALTER TYPE "enum_challenges_status" ADD VALUE 'finishing';
    `);
  },

  down: async (queryInterface, Sequelize) => {
    // Note: PostgreSQL doesn't support removing enum values directly
    // This would require recreating the enum type, which is complex
    // For now, we'll leave the down migration empty as removing enum values
    // is not straightforward in PostgreSQL
  },
};
