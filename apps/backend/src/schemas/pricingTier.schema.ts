import Joi from 'joi';
import { GRANTABLE_PRICING_TIERS } from '../interfaces';

const userIds = Joi.array().items(Joi.string().uuid()).min(1);

export const createPricingTierGrantSchema = Joi.object({
  applies_to_all: Joi.boolean(),
  user_ids: Joi.when('applies_to_all', {
    is: true,
    then: Joi.forbidden(),
    otherwise: userIds.required(),
  }),
  tier: Joi.string()
    .valid(...GRANTABLE_PRICING_TIERS)
    .required(),
  starts_at: Joi.date().iso(),
  duration_days: Joi.number().integer().min(1),
  note: Joi.string().allow('').max(255),
});

export const updatePricingTierGrantSchema = Joi.object({
  ends_at: Joi.date().iso().allow(null),
  note: Joi.string().allow('').max(255),
  user_ids: userIds,
}).min(1);
