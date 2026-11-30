import Joi from 'joi';

// Create challenge schema
export const createChallengeSchema = Joi.object({
  title: Joi.string().required(),
  plan: Joi.string().required(),
  payment_intent_id: Joi.string().optional(),
  category_id: Joi.string().required(),
  is_organizer_participant: Joi.boolean().required(),
  duration: Joi.number().integer().min(1).required(),
  card_size: Joi.number().required(),
  starting_day_of_week: Joi.string()
    .valid('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday')
    .required(),
  start_immediately: Joi.boolean().optional(),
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
  participants: Joi.array().items(Joi.string()).optional(),
  image: Joi.string().optional(),
});

// Join challenge schema
export const invitationSchema = Joi.object({
  invitation_code: Joi.string().required(),
});

// Update challenge schema
export const updateChallengeSchema = Joi.object({
  title: Joi.string().optional(),
  plan: Joi.string().optional(),
  is_organizer_participant: Joi.boolean().optional(),
  duration: Joi.number().integer().min(1).optional(),
  card_size: Joi.number().optional(),
  starting_day_of_week: Joi.string()
    .valid('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday')
    .optional(),
});

// Update challenge status schema
export const updateChallengeStatusSchema = Joi.object({
  status: Joi.string()
    .valid('active', 'inactive', 'finish', 'finishing', 'pending', 'unpaid')
    .required(),
});
