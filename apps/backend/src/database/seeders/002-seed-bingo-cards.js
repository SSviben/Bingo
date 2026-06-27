'use strict';
const { randomUUID } = require('crypto');

// Bingo card definitions derived from provided table
const ITEMS = [
  {
    name: '30+ Min Exercise',
    color: '#EF476F',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Weight loss', 'Mind & Wellbeing', 'Fit & Strong'],
  },
  {
    name: 'Drink 2L Water',
    color: '#8A74ED',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: [
      'Weight loss',
      'Mind & Wellbeing',
      'Fit & Strong',
      'Nourish & Thrive',
    ],
  },
  {
    name: 'Carb FREE Meal',
    color: '#5DA9E9',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Weight loss', 'Nourish & Thrive'],
  },
  {
    name: 'No Sugar All Day',
    color: '#7ED957',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Weight loss', 'Nourish & Thrive'],
  },
  {
    name: 'No Food After 7pm',
    color: '#B7F4B9',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Weight loss'],
  },
  {
    name: 'SKIP a Meal',
    color: '#FFD700',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Weight loss'],
  },
  {
    name: '8 Hours Sleep',
    color: '#07901E',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Weight loss', 'Mind & Wellbeing', 'Nourish & Thrive'],
  },
  {
    name: 'SKIP Dinner',
    color: '#03264F',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Weight loss'],
  },
  {
    name: 'No Bread All Day',
    color: '#FFFFFF',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Weight loss', 'Nourish & Thrive'],
  },
  {
    name: 'FAST for 16 hours',
    color: '#000000',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Weight loss', 'Nourish & Thrive'],
  },
  {
    name: '60+ Min Exercise',
    color: '#EF476F',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Weight loss'],
  },
  {
    name: 'No SNACKS All Day',
    color: '#8A74ED',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Weight loss', 'Fit & Strong'],
  },
  {
    name: '8 Fruit & Veg',
    color: '#5DA9E9',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Weight loss', 'Nourish & Thrive'],
  },
  {
    name: 'FAST for 14 hours',
    color: '#7ED957',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Weight loss', 'Nourish & Thrive'],
  },
  {
    name: 'FAST for 18 hours',
    color: '#B7F4B9',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Weight loss'],
  },
  {
    name: '45+ Min Exercise',
    color: '#FFD700',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Weight loss'],
  },
  {
    name: 'No Food After 6pm',
    color: '#07901E',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Weight loss'],
  },
  {
    name: 'No Food After 5pm',
    color: '#03264F',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Weight loss'],
  },
  {
    name: 'Shake Meal Replace',
    color: '#FFFFFF',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Weight loss'],
  },
  {
    name: 'No CARBS All Day',
    color: '#000000',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Weight loss'],
  },
  {
    name: 'Eat Mindfully ( No Screens)',
    color: '#EF476F',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Weight loss', 'Mind & Wellbeing', 'Nourish & Thrive'],
  },
  {
    name: '15 Min Walk After Meal',
    color: '#8A74ED',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Weight loss', 'Mind & Wellbeing'],
  },
  {
    name: 'Black Coffee Only',
    color: '#5DA9E9',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Weight loss'],
  },
  {
    name: 'Message a Mate',
    color: '#7ED957',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'Call a Family Member',
    color: '#B7F4B9',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'Chat To Someone New',
    color: '#FFD700',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'Eat Lunch With a Friend',
    color: '#07901E',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'No Phone at Dinner',
    color: '#03264F',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'Stretch for 10 Mins',
    color: '#FFFFFF',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'Dance to 1 Song',
    color: '#000000',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: '30 Min Walk in Nature',
    color: '#EF476F',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'Do 10 Deep Breaths',
    color: '#8A74ED',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: '5 Min Mindfulness',
    color: '#5DA9E9',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: '1 Min Stillness',
    color: '#7ED957',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'Gratitude x 3',
    color: '#B7F4B9',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'Screen-Free Hour',
    color: '#FFD700',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'Notice 5 Beautiful Things',
    color: '#07901E',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'Read 5 Pages Of A Book',
    color: '#03264F',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'Listen to New Podcast',
    color: '#FFFFFF',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'Teach Someone Something',
    color: '#000000',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'Give a Compliment',
    color: '#EF476F',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'Check-In With Someone',
    color: '#8A74ED',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'Offer to Help',
    color: '#5DA9E9',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'Share a Postive Post',
    color: '#7ED957',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'Watch a Documentary',
    color: '#B7F4B9',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: 'Try a New Recipe',
    color: '#FFD700',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing'],
  },
  {
    name: '60 Min Upper Body Workout',
    color: '#07901E',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Fit & Strong'],
  },
  {
    name: '30 Min Lower Body Workout',
    color: '#03264F',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Fit & Strong'],
  },
  {
    name: '45 Min Full Body Weights',
    color: '#FFFFFF',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Mind & Wellbeing', 'Fit & Strong'],
  },
  {
    name: '3 Sets of 12 Deadlifts',
    color: '#000000',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Fit & Strong'],
  },
  {
    name: '100 Bodyweight Squats',
    color: '#EF476F',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Fit & Strong'],
  },
  {
    name: '50 Push-Ups (w break)',
    color: '#8A74ED',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Fit & Strong'],
  },
  {
    name: '3 x 10 Pull Ups',
    color: '#5DA9E9',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Fit & Strong'],
  },
  {
    name: '20 Min Core Circuit',
    color: '#7ED957',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Fit & Strong'],
  },
  {
    name: '3 Supersets of One Muscle Group',
    color: '#B7F4B9',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Fit & Strong'],
  },
  {
    name: '10 Min Glute Activiation',
    color: '#FFD700',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Fit & Strong'],
  },
  {
    name: '30 Min Cardio',
    color: '#07901E',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Fit & Strong'],
  },
  {
    name: '15 Min HIIT',
    color: '#03264F',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Fit & Strong'],
  },
  {
    name: '30 Mins Treadmill Incline',
    color: '#FFFFFF',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Fit & Strong'],
  },
  {
    name: '10K Steps',
    color: '#000000',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Fit & Strong'],
  },
  {
    name: '3 x 1-Min Jump Rope Session',
    color: '#EF476F',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Fit & Strong'],
  },
  {
    name: '30 Min Walk/Run',
    color: '#8A74ED',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Fit & Strong'],
  },
  {
    name: '15 Min Dance or Cardio',
    color: '#5DA9E9',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Fit & Strong'],
  },
  {
    name: '15 Min Stretch',
    color: '#7ED957',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Fit & Strong'],
  },
  {
    name: 'No Alchol Weekend',
    color: '#B7F4B9',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Fit & Strong'],
  },
  {
    name: 'No processed foods ALL DAY',
    color: '#FFD700',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Nourish & Thrive'],
  },
  {
    name: 'Eat 5+ Diff Vege',
    color: '#07901E',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Nourish & Thrive'],
  },
  {
    name: '2 Serves Fruit',
    color: '#03264F',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Nourish & Thrive'],
  },
  {
    name: 'Meat-Free Meal',
    color: '#FFFFFF',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Nourish & Thrive'],
  },
  {
    name: 'Start Day Lemon Water',
    color: '#000000',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Nourish & Thrive'],
  },
  {
    name: 'No Caffeine after 2pm',
    color: '#EF476F',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Nourish & Thrive'],
  },
  {
    name: 'No Cafeine AL DAY',
    color: '#8A74ED',
    font_color: '#FFFFFF',
    font_name: 'Nunito',
    cats: ['Nourish & Thrive'],
  },
  {
    name: 'Dinner before 7pm',
    color: '#5DA9E9',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Nourish & Thrive'],
  },
  {
    name: 'Dinner before 6pm',
    color: '#7ED957',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Nourish & Thrive'],
  },
  {
    name: 'Green Smoothie',
    color: '#B7F4B9',
    font_color: '#000000',
    font_name: 'Nunito',
    cats: ['Nourish & Thrive'],
  },
];

module.exports = {
  async up(queryInterface, Sequelize) {
    const categoryNames = Array.from(new Set(ITEMS.flatMap(i => i.cats)));

    let categories = [];
    if (categoryNames.length) {
      const placeholders = categoryNames.map(() => '?').join(',');
      const [rows] = await queryInterface.sequelize.query(
        `SELECT id, name FROM challenge_categories WHERE name IN (${placeholders})`,
        { replacements: categoryNames }
      );
      categories = rows;
    }

    const nameToId = Object.fromEntries(categories.map(c => [c.name, c.id]));

    const [users] = await queryInterface.sequelize.query(
      "SELECT id FROM users WHERE role = 'admin' AND email = 'qalab1991@gmail.com'"
    );
    if (!users || users.length === 0) {
      throw new Error(
        'No users found. Seed users first to provide created_by.'
      );
    }
    const createdByUserId = users[0].id;

    const rows = ITEMS.map(i => ({
      id: randomUUID(),
      name: i.name,
      color: i.color,
      font_color: i.font_color,
      font_name: i.font_name,
      type: 'default',
      category_ids: (i.cats || []).map(n => nameToId[n]).filter(Boolean),
      created_by: createdByUserId,
    }));

    await queryInterface.bulkInsert('bingo_cards', rows);
  },

  async down(queryInterface, Sequelize) {
    const Op = Sequelize.Op;
    const names = ITEMS.map(i => i.name);
    await queryInterface.bulkDelete('bingo_cards', {
      name: { [Op.in]: names },
    });
  },
};
