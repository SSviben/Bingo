import {
    CategoryPlan,
    APPLE_PRODUCT_IDS,
    APPLE_UPGRADE_PRODUCT_ID,
  } from '@healthbingo/domain';
  
  export {
    APP_ENV,
    API_BASE_URL,
    STRIPE_PUBLISHABLE_KEY,
    GOOGLE_WEB_CLIENT_ID,
    GOOGLE_IOS_CLIENT_ID,
  } from './env.generated';
  
  export const STRIPE_MERCHANT_IDENTIFIER = 'merchant.com.healthbingo.app';
  
  export const APPLE_SERVICE_ID = 'com.healthbingo.signin';
  export const APPLE_REDIRECT_URI =
    'https://healthbingo.com.au/auth/apple/callback';
  
  export const APPLE_IAP_PRODUCT_IDS: Record<string, string> = {
    [CategoryPlan.PREMIUM]: APPLE_PRODUCT_IDS[CategoryPlan.PREMIUM]!,
    [CategoryPlan.PRO]: APPLE_PRODUCT_IDS[CategoryPlan.PRO]!,
  };
  export const APPLE_IAP_UPGRADE_PRODUCT_ID = APPLE_UPGRADE_PRODUCT_ID;
  
  // Default Timezone
  export const DEFAULT_TIMEZONE = 'Australia/Sydney';
  