import Joi from 'joi';

// Create participant schema
export const createParticipantSchema = Joi.object({
  emails: Joi.array().items(Joi.string().email()).required(),
});
