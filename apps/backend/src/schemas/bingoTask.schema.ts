import Joi from 'joi';

export const createBingoTaskSchema = Joi.object({
  default_cards: Joi.array().items(Joi.string()).optional(),
  custom_cards: Joi.array()
    .items(
      Joi.object({
        title: Joi.string().required(),
        color: Joi.string().required(),
        font_color: Joi.string().allow('', null).optional(),
        font_name: Joi.string().allow('', null).optional(),
        count: Joi.number().integer().min(1).max(24).required(),
      })
    )
    .optional(),
});

export const updateBingoTaskSchema = Joi.object({
  card_ids: Joi.array().items(Joi.string()).optional(),
  week_number: Joi.number().optional(),
  challenge_id: Joi.string().uuid().optional(),
});
