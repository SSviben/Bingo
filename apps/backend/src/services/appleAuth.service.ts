import appleSignin from 'apple-signin-auth';

// For native "Sign in with Apple", the identity token's `aud` claim is the iOS
// app's bundle identifier. Defaults to the known bundle id but can be overridden
// (e.g. to also accept a Services ID) via APPLE_CLIENT_ID.
const clientId = process.env['APPLE_CLIENT_ID'] || 'com.healthbingo.app';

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
      audience: clientId,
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
