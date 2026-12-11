import dotenv from 'dotenv';
import type { ServiceAccount } from 'firebase-admin';

dotenv.config();

const raw = process.env;

export const env = {
  // General
  nodeEnv: raw['NODE_ENV'] || 'development',
  port: Number(raw['PORT'] || 3000),
  
  // Database
  databaseUrl: raw['DATABASE_URL'],
  
  // Authentication
  jwtSecret: raw['JWT_SECRET'],
  jwtExpiresIn: raw['JWT_EXPIRES_IN'] || '24h',
  refreshTokenSecret: raw['REFRESH_TOKEN_SECRET'],
  refreshTokenExpiresIn: raw['REFRESH_TOKEN_EXPIRES_IN'] || '7d',
  
  // Rate Limiting
  rateLimitWindowMs: parseInt(raw['RATE_LIMIT_WINDOW_MS'] || '900000', 10),
  rateLimitMaxRequests: parseInt(raw['RATE_LIMIT_MAX_REQUESTS'] || '100', 10),
  
  // Google
  googleClientId: raw['GOOGLE_CLIENT_ID'] || '',
  
  // Apple
  appleClientId: raw['APPLE_CLIENT_ID'] || 'com.healthbingo.app',
  appleServiceId: raw['APPLE_SERVICE_ID'] || 'com.healthbingo.signin',
  appleTeamId: raw['APPLE_TEAM_ID'],
  appleKeyId: raw['APPLE_KEY_ID'],
  applePrivateKey: raw['APPLE_PRIVATE_KEY']?.replace(/\\n/g, '\n'),
  appleRedirectUri:
    raw['APPLE_REDIRECT_URI'] || 'https://healthbingo.com.au/auth/apple/callback',
  appleIapSharedSecret: raw['APPLE_IAP_SHARED_SECRET'],
  appleIapPremiumId: raw['APPLE_IAP_PREMIUM_ID'],
  appleIapProId: raw['APPLE_IAP_PRO_ID'],
  appleIapUpgradeId: raw['APPLE_IAP_UPGRADE_ID'],
  appleIapPremiumDiscountedId: raw['APPLE_IAP_PREMIUM_DISCOUNTED_ID'],
  appleIapProDiscountedId: raw['APPLE_IAP_PRO_DISCOUNTED_ID'],
  appleIapUpgradeDiscountedId: raw['APPLE_IAP_UPGRADE_DISCOUNTED_ID'],
  
  // Email
  emailHost: raw['EMAIL_HOST'],
  emailPort: parseInt(raw['EMAIL_PORT'] || '587', 10),
  emailSecure: raw['EMAIL_SECURE'] === 'true',
  emailUser: raw['EMAIL_USER'],
  emailPassword: raw['EMAIL_PASSWORD'],
  emailFrom: raw['EMAIL_FROM'],
  
  // Stripe
  stripeSecretKey: raw['STRIPE_SECRET_KEY'] || '',
  stripePublishableKey: raw['STRIPE_PUBLISHABLE_KEY'],
  stripeWebhookSecret: raw['STRIPE_WEBHOOK_SECRET'],
  
  // Firebase
  firebaseDatabaseUrl: raw['FIREBASE_DATABASE_URL'],
  firebaseServiceAccount: {
    projectId: raw['FIREBASE_PROJECT_ID'],
    clientEmail: raw['FIREBASE_CLIENT_EMAIL'],
    privateKey: raw['FIREBASE_PRIVATE_KEY']?.replace(/\\n/g, '\n'),
  } as ServiceAccount,
  
  // AWS
  awsRegion: raw['AWS_REGION'] || 'ap-southeast-2',
  awsAccessKeyId: raw['AWS_ACCESS_KEY_ID'] || '',
  awsSecretAccessKey: raw['AWS_SECRET_ACCESS_KEY'] || '',
  awsS3BucketName: raw['AWS_S3_BUCKET_NAME'] || 'health-bingo',

  // Website
  webDeployHookUrl: raw['WEB_DEPLOY_HOOK_URL'],
};
