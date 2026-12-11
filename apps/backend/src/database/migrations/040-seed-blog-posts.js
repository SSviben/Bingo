'use strict';

const { randomUUID } = require('crypto');
const posts = require('../seed-data/blogPosts.json');

module.exports = {
  up: async queryInterface => {
    await queryInterface.bulkInsert(
      'blog_posts',
      posts.map(post => ({
        ...post,
        id: randomUUID(),
        draft: false,
        published_at: new Date(post.published_at),
        created_at: new Date(post.published_at),
        updated_at: new Date(post.published_at),
      }))
    );
  },

  down: async queryInterface => {
    await queryInterface.bulkDelete('blog_posts', {
      slug: posts.map(post => post.slug),
    });
  },
};
