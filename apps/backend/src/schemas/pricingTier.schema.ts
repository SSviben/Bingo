import Joi from 'joi';
import { GRANTABLE_PRICING_TIERS } from '../interfaces';

const userIds = Joi.array().items(Joi.string().uuid()).min(1);

export const createPricingTierGrantSchema = Joi.object({
  applies_to_all: Joi.boolean().strict(),
  user_ids: Joi.when('applies_to_all', {
    is: true,
    then: Joi.forbidden(),
    otherwise: userIds.required(),
  }),
  tier: Joi.string()
    .valid(...GRANTABLE_PRICING_TIERS)
    .required(),
  starts_at: Joi.date().iso(),
  duration_days: Joi.number().integer().min(1).max(3650),
  note: Joi.string().allow('').max(255),
});

export const updatePricingTierGrantSchema = Joi.object({
  ends_at: Joi.date().iso().allow(null),
  end_now: Joi.boolean().strict().valid(true),
  note: Joi.string().allow('').max(255),
  user_ids: userIds,
})
  .min(1)
  .nand('ends_at', 'end_now');
