'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addConstraint('payments', {
      fields: ['stripe_payment_id', 'type'],
      type: 'unique',
      name: 'payments_stripe_payment_id_type_unique',
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeConstraint(
      'payments',
      'payments_stripe_payment_id_type_unique'
    );
  },
};
