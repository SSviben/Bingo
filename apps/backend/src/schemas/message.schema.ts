import Joi from 'joi';

export const createMessageSchema = Joi.object({
  content: Joi.string().optional().allow('').max(1000),
});

export const updateMessageSchema = Joi.object({
  content: Joi.string().required().min(1).max(1000),
});

export const getMessagesSchema = Joi.object({
  page: Joi.number().integer().min(1).optional(),
  limit: Joi.number().integer().min(1).max(100).optional(),
  challenge_id: Joi.string().uuid().optional(),
});
