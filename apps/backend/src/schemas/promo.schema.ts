import Joi from 'joi';

export const generatePromoSchema = Joi.object({
  expiration_duration: Joi.number().required().min(1).messages({
    'number.min': 'Expiration duration must be greater than 0',
  }),
  usage_limit: Joi.number().required().min(1).messages({
    'number.min': 'Usage limit must be greater than 0',
  }),
});

export const validatePromoSchema = Joi.object({
  code: Joi.string().required().messages({
    'string.empty': 'Code is required',
  }),
});

export const payWithPromoSchema = Joi.object({
  challenge_id: Joi.string().uuid().required().messages({
    'string.empty': 'Challenge ID is required',
    'string.guid': 'Challenge ID must be a valid UUID',
  }),
  code: Joi.string().required().messages({
    'string.empty': 'Code is required',
  }),
});

export const updatePromoSchema = Joi.object({
  expiration_duration: Joi.number().optional().min(1).messages({
    'number.min': 'Expiration duration must be greater than 0',
  }),
  usage_limit: Joi.number().optional().min(1).messages({
    'number.min': 'Usage limit must be greater than 0',
  }),
});
