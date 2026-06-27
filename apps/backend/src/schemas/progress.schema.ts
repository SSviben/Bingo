import Joi from 'joi';

export const updateUserTaskProgressSchema = Joi.object({
  current_progress: Joi.object().optional(),
  points_earned: Joi.number().integer().min(0).optional(),
});

export const createUserTaskProgressSchema = Joi.object({
  user_id: Joi.string().uuid().required(),
  bingo_task_id: Joi.string().uuid().required(),
  current_progress: Joi.object().required(),
  points_earned: Joi.number().integer().min(0).default(0),
});
