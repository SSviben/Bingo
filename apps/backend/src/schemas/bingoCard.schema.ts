import Joi from "joi";

export const createBingoCardSchema = Joi.object({
  name: Joi.string().required(),
  color: Joi.string().required(),
  category_ids: Joi.array().items(Joi.string()).required(),
  font_color: Joi.string().required(),
  font_name: Joi.string().required(),
});

export const updateBingoCardSchema = Joi.object({
  name: Joi.string().optional(),
  color: Joi.string().optional(),
  category_ids: Joi.array().items(Joi.string()).optional(),
  font_color: Joi.string().optional(),
  font_name: Joi.string().optional(),
});

export const getBingoCardSchema = Joi.object({
  id: Joi.string().uuid().required(),
});
