import Joi from 'joi';

export const checkDisplayNameSchema = Joi.object({
  display_name: Joi.string().required().messages({
    'any.required': 'Display name is required',
  }),
});

// Update profile schema
export const updateProfileSchema = Joi.object({
  first_name: Joi.string().optional(),
  last_name: Joi.string().optional(),
  display_name: Joi.string().optional(),
  country: Joi.string().optional(),
  timezone: Joi.string().optional(),
  marketing_consent: Joi.boolean().optional(),
});


export const createAdminSchema = Joi.object({
  email: Joi.string().email().required().messages({
    'string.email': 'Please provide a valid email address',
    'any.required': 'Email is required',
  }),
  password: Joi.string().required().messages({
    'any.required': 'Password is required',
  }),
  first_name: Joi.string().required().messages({
    'any.required': 'First name is required',
  }),
  last_name: Joi.string().required().messages({
    'any.required': 'Last name is required',
  }),
});
