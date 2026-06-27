import Joi from "joi";

// Create challenge category schema
export const createChallengeCategorySchema = Joi.object({
  name: Joi.string().required(),
  description: Joi.string().required(),
  is_premium: Joi.boolean().required(),
  image: Joi.string().optional(),
});

// Update challenge category schema
export const updateChallengeCategorySchema = Joi.object({
  name: Joi.string().optional(),
  description: Joi.string().optional(),
  is_premium: Joi.boolean().optional(),
  image: Joi.string().optional(),
});
