import { PROMO_CODE_LENGTH } from '@healthbingo/domain';
import { useCallback, useEffect, useRef, useState } from 'react';
import { validatePromoCode } from '../services';

const AUTO_VALIDATE_DELAY_MS = 400;

interface UsePromoCodeOptions {
  onInvalid?: (message: string) => void;
}

export const usePromoCode = ({ onInvalid }: UsePromoCodeOptions = {}) => {
  const [promoCode, setPromoCode] = useState('');
  const [isValid, setIsValid] = useState(false);
  const [isValidating, setIsValidating] = useState(false);

  const requestId = useRef(0);
  const onInvalidRef = useRef(onInvalid);
  onInvalidRef.current = onInvalid;

  const runValidation = useCallback(async (code: string) => {
    const id = ++requestId.current;
    setIsValidating(true);

    try {
      const result = await validatePromoCode(code);
      if (requestId.current !== id) {
        return;
      }

      setIsValid(result.success);
      if (!result.success) {
        onInvalidRef.current?.(result.error || 'Invalid promo code');
      }
    } catch (error) {
      if (requestId.current !== id) {
        return;
      }
      setIsValid(false);
      onInvalidRef.current?.('Failed to validate promo code');
    } finally {
      if (requestId.current === id) {
        setIsValidating(false);
      }
    }
  }, []);

  // Any edit invalidates the previous verdict and discards an in-flight request.
  const changePromoCode = useCallback((text: string) => {
    requestId.current += 1;
    setPromoCode(text.toUpperCase());
    setIsValid(false);
    setIsValidating(false);
  }, []);

  const validateNow = useCallback(() => {
    const code = promoCode.trim();
    if (!code || isValidating) {
      return;
    }
    runValidation(code);
  }, [promoCode, isValidating, runValidation]);

  const reset = useCallback(() => {
    requestId.current += 1;
    setPromoCode('');
    setIsValid(false);
    setIsValidating(false);
  }, []);

  useEffect(() => {
    const code = promoCode.trim();
    if (code.length !== PROMO_CODE_LENGTH) {
      return;
    }

    const timer = setTimeout(() => {
      runValidation(code);
    }, AUTO_VALIDATE_DELAY_MS);

    return () => clearTimeout(timer);
  }, [promoCode, runValidation]);

  return {
    promoCode,
    setPromoCode: changePromoCode,
    isValid,
    isValidating,
    validateNow,
    reset,
  };
};
