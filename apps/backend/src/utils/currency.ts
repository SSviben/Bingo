import { Request } from 'express';
import {
  AuthRequest,
  Currency,
  currencyForCountry,
  DEFAULT_CURRENCY,
  LOCAL_CURRENCY_HEADER,
} from '../interfaces';

// See docs/features/pricing-tiers.md § "Currency".
export const requestCurrency = (req: AuthRequest): Currency =>
  (req as Request).header(LOCAL_CURRENCY_HEADER)
    ? currencyForCountry(req.user?.country)
    : DEFAULT_CURRENCY;
