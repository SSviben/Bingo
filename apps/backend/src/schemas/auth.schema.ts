import Joi from 'joi';
import { VerificationCodeType } from '../interfaces';

// Signup validation schema
export const signupSchema = Joi.object({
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
  marketing_consent: Joi.boolean().optional(),
});

// Signin validation schema
export const signinSchema = Joi.object({
  email: Joi.string().email().required().messages({
    'string.email': 'Please provide a valid email address',
    'any.required': 'Email is required',
  }),
  password: Joi.string().required().messages({
    'any.required': 'Password is required',
  }),
  role: Joi.string().valid('admin', 'user').optional().messages({
    'any.invalid': 'Invalid role',
  }),
});

// Social login validation schema
export const socialLoginSchema = Joi.object({
  idToken: Joi.string().required().messages({
    'any.required': 'Id token is required',
  }),
});

// Apple sends the user's name and (relay) email only on the FIRST authorization,
// so both are optional; the identity token always carries the email claim.
export const appleLoginSchema = Joi.object({
  identityToken: Joi.string().required().messages({
    'any.required': 'Identity token is required',
  }),
  fullName: Joi.object({
    givenName: Joi.string().allow('', null),
    familyName: Joi.string().allow('', null),
  }).optional(),
  email: Joi.string().email().allow('', null).optional(),
  authorizationCode: Joi.string().allow('', null).optional(),
});

// Resend verification code validation schema
export const resendVerificationCodeSchema = Joi.object({
  email: Joi.string().email().required().messages({
    'any.required': 'Email is required',
    'string.email': 'Please provide a valid email address',
  }),
  type: Joi.string()
    .valid(...Object.values(VerificationCodeType))
    .optional(),
});

// Verify code validation schema
export const verifyCodeSchema = Joi.object({
  email: Joi.string().email().required().messages({
    'any.required': 'Email is required',
    'string.email': 'Please provide a valid email address',
  }),
  code: Joi.string().required().messages({
    'any.required': 'Code is required',
  }),
  type: Joi.string()
    .valid(...Object.values(VerificationCodeType))
    .required()
    .messages({
      'any.only': 'Invalid type',
      'any.required': 'Type is required',
    }),
  password: Joi.string().optional(),
});
