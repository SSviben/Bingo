import Joi from 'joi';

const fields = {
  title: Joi.string().trim().min(1).max(200),
  slug: Joi.string()
    .pattern(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .max(120),
  description: Joi.string().trim().min(1).max(300),
  body: Joi.string().min(1).max(500000),
  tags: Joi.array().items(Joi.string().trim().min(1).max(40)).max(10),
  cover_image: Joi.string().max(255).allow(null, ''),
  author: Joi.string().trim().min(1).max(100),
  draft: Joi.boolean().strict(),
};

export const createBlogPostSchema = Joi.object({
  ...fields,
  title: fields.title.required(),
  description: fields.description.required(),
  body: fields.body.required(),
});

export const updateBlogPostSchema = Joi.object(fields).min(1);
