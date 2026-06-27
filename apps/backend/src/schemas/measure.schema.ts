import Joi from 'joi';

export const createMeasureSchema = Joi.object({
  type: Joi.string().required(),
  value: Joi.number().required(),
});
