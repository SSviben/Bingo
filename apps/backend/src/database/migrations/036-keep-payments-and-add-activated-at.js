'use strict';

const replaceForeignKey = async (queryInterface, column, table, onDelete) => {
  await queryInterface.sequelize.query(
    `ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_${column}_fkey`
  );
  await queryInterface.sequelize.query(
    `ALTER TABLE payments ADD CONSTRAINT payments_${column}_fkey
       FOREIGN KEY (${column}) REFERENCES ${table}(id)
       ON UPDATE CASCADE ON DELETE ${onDelete}`
  );
};

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.sequelize.query(
      'ALTER TABLE payments ALTER COLUMN user_id DROP NOT NULL'
    );
    await replaceForeignKey(queryInterface, 'user_id', 'users', 'SET NULL');
    await replaceForeignKey(queryInterface, 'challenge_id', 'challenges', 'SET NULL');

    await queryInterface.addColumn('challenges', 'activated_at', {
      type: Sequelize.DATE,
      allowNull: true,
    });
  },

  down: async queryInterface => {
    await queryInterface.removeColumn('challenges', 'activated_at');

    await replaceForeignKey(queryInterface, 'challenge_id', 'challenges', 'CASCADE');
    await replaceForeignKey(queryInterface, 'user_id', 'users', 'CASCADE');
  },
};
