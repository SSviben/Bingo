import Joi from 'joi';

export const adminChatRequestSchema = Joi.object({
  messages: Joi.array()
    .items(
      Joi.object({
        role: Joi.string()
          .valid('system', 'user', 'assistant')
          .required()
          .messages({
            'any.only': 'Message role must be system, user, or assistant',
            'any.required': 'Message role is required',
          }),
        content: Joi.string().trim().min(1).required().messages({
          'string.empty': 'Message content cannot be empty',
          'any.required': 'Message content is required',
        }),
      })
    )
    .min(1)
    .max(40)
    .required()
    .messages({
      'array.min': 'At least one message is required',
      'array.max': 'Message history cannot exceed 40 messages',
      'any.required': 'Messages are required',
    }),
}).prefs({ stripUnknown: true });
