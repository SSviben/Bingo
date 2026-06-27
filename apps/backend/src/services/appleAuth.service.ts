import appleSignin from 'apple-signin-auth';

// The identity token's `aud` claim differs by platform:
//  - iOS native flow  → the app bundle id (APPLE_CLIENT_ID, default below)
//  - Android/web flow → the Apple "Services ID" (APPLE_SERVICE_ID)
// Accept both so a single endpoint serves iOS and Android.
const bundleId = process.env['APPLE_CLIENT_ID'] || 'com.healthbingo.app';
const serviceId = process.env['APPLE_SERVICE_ID'] || 'com.healthbingo.signin';
const audience = [bundleId, serviceId].filter(Boolean) as string[];

export interface AppleTokenPayload {
  sub: string;
  email?: string;
  email_verified?: boolean | string;
  is_private_email?: boolean | string;
}

// Verifies an Apple identity token against Apple's public JWKS and validates the
// issuer (`https://appleid.apple.com`) and audience (our bundle id).
export const verifyAppleToken = async (
  identityToken: string
): Promise<AppleTokenPayload> => {
  try {
    const payload = (await appleSignin.verifyIdToken(identityToken, {
      audience,
      ignoreExpiration: false,
    })) as AppleTokenPayload;

    return payload;
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.includes('jwt expired')) {
        console.log('Apple token has expired. Please sign in again.');
        throw new Error('Apple token has expired. Please sign in again.');
      }
      if (error.message.includes('jwt audience invalid')) {
        console.log('Invalid Apple client configuration.');
        throw new Error('Invalid Apple client configuration.');
      }
    }
    console.log('Failed to verify Apple token:', error);
    throw error;
  }
};
