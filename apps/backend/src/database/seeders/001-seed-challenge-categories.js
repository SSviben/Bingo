'use strict';
const { randomUUID } = require('crypto');

module.exports = {
  async up(queryInterface, Sequelize) {
    // Create challenge categories that are referenced in bingo cards
    const categories = [
      {
        id: randomUUID(),
        name: 'Weight loss',
        description:
          'Activities and habits focused on weight management and healthy weight loss',
        is_premium: true,
        tracks_weight: true,
        color: '#8B5EDF',
        image: 'scale',
        created_at: new Date(),
        updated_at: new Date(),
      },
      {
        id: randomUUID(),
        name: 'Mind & Wellbeing',
        description:
          'Activities that promote mental wellness, mindfulness, and emotional health',
        is_premium: false,
        tracks_weight: false,
        color: '#65B0EB',
        image: 'self-improvement',
        created_at: new Date(),
        updated_at: new Date(),
      },
      {
        id: randomUUID(),
        name: 'Fit & Strong',
        description:
          'Exercise, fitness activities, and physical movement challenges',
        is_premium: false,
        tracks_weight: false,
        color: '#E93B6E',
        image: 'fitness-center',
        created_at: new Date(),
        updated_at: new Date(),
      },
      {
        id: randomUUID(),
        name: 'Nourish & Thrive',
        description: 'Nutrition-focused activities and healthy eating habits',
        is_premium: false,
        tracks_weight: false,
        color: '#3BA13F',
        image: 'local-dining',
        created_at: new Date(),
        updated_at: new Date(),
      },
    ];

    await queryInterface.bulkInsert('challenge_categories', categories);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('challenge_categories', {
      name: [
        'Weight loss',
        'Mind & Wellbeing',
        'Fit & Strong',
        'Nourish & Thrive',
      ],
    });
  },
};
