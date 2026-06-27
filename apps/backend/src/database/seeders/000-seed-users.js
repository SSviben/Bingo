'use strict';
const { randomUUID } = require('crypto');
const bcrypt = require('bcryptjs');

module.exports = {
  async up(queryInterface, Sequelize) {
    const hashedPassword = await bcrypt.hash('P@ssw0rd!', 12);

    const users = [
      {
        id: randomUUID(),
        email: 'seniordev55@gmail.com',
        first_name: 'Jordan',
        last_name: 'Chinn',
        display_name: 'jordan',
        auth_provider: 'email',
        role: 'user',
        activated: true,
        password: hashedPassword,
        push_reminders: true,
        created_at: new Date(),
        updated_at: new Date(),
      },
      {
        id: randomUUID(),
        email: 'qalab1991@gmail.com',
        first_name: 'Jonas',
        last_name: 'Fu',
        display_name: 'admin',
        auth_provider: 'email',
        role: 'admin',
        activated: true,
        password: hashedPassword,
        push_reminders: true,
        created_at: new Date(),
        updated_at: new Date(),
      },
    ];

    await queryInterface.bulkInsert('users', users);
  },

  async down(queryInterface, Sequelize) {
    // Remove only the seeded admin and user accounts by email and role
    await queryInterface.bulkDelete('users', {
      [Sequelize.Op.or]: [
        { email: 'seniordev55@gmail.com', role: 'admin' },
        { email: 'supervenus204@gmail.com', role: 'user' },
      ],
    });
  },
};
