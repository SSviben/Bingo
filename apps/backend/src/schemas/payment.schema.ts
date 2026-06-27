import Joi from 'joi';
import { CategoryPlan } from '../interfaces';

export const createPaymentIntentSchema = Joi.object({
  planType: Joi.string()
    .valid(...Object.values(CategoryPlan))
    .required(),
});

export const confirmPaymentSchema = Joi.object({
  challenge_id: Joi.string().required(),
  payment_intent_id: Joi.string().required(),
});

export const getClientSecretSchema = Joi.object({
  payment_intent_id: Joi.string().required(),
});

export const verifyApplePaymentSchema = Joi.object({
  challenge_id: Joi.string().required(),
  receipt: Joi.string().required(),
});
