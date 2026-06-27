import { getPromoByCode } from '../services/database.service';
import { AppError } from './error';

export interface PromoValidationResult {
  isValid: boolean;
  promo?: any;
  error?: AppError;
}

export const validatePromoCode = async (
  code: string
): Promise<PromoValidationResult> => {
  try {
    const promo = await getPromoByCode(code);

    if (!promo) {
      return {
        isValid: false,
        error: new AppError(new Error('Promo code not found'), 404),
      };
    }

    if (promo.expiration_date && promo.expiration_date < new Date()) {
      return {
        isValid: false,
        error: new AppError(new Error('Promo code expired'), 400),
      };
    }

    if (promo.usage_limit && promo.usage_limit <= 0) {
      return {
        isValid: false,
        error: new AppError(new Error('Promo code usage limit reached'), 400),
      };
    }

    return {
      isValid: true,
      promo,
    };
  } catch (error) {
    return {
      isValid: false,
      error: new AppError(error as Error, 500),
    };
  }
};
