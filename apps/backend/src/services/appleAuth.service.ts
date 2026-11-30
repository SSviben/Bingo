import appleSignin from 'apple-signin-auth';
import { env } from '../config';
import { AppleToken } from '../database/models';

// The identity token's `aud` claim differs by platform:
//  - iOS native flow  → the app bundle id (APPLE_CLIENT_ID, default below)
//  - Android/web flow → the Apple "Services ID" (APPLE_SERVICE_ID)
// Accept both so a single endpoint serves iOS and Android.
const bundleId = env.appleClientId;
const serviceId = env.appleServiceId;
const audience = [bundleId, serviceId].filter(Boolean) as string[];

export interface AppleTokenPayload {
  sub: string;
  aud?: string;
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

const clientSecretFor = (clientId: string): string | null => {
  if (!env.appleTeamId || !env.appleKeyId || !env.applePrivateKey) {
    return null;
  }

  return appleSignin.getClientSecret({
    clientID: clientId,
    teamID: env.appleTeamId,
    keyIdentifier: env.appleKeyId,
    privateKey: env.applePrivateKey,
  });
};

// See docs/features/user-auth.md § "Revoking Sign in with Apple".
export const storeAppleRefreshToken = async (
  userId: string,
  authorizationCode: string | undefined,
  clientId: string | undefined
) => {
  if (!authorizationCode || !clientId) {
    return;
  }

  try {
    const clientSecret = clientSecretFor(clientId);
    if (!clientSecret) {
      return;
    }

    const tokens = await appleSignin.getAuthorizationToken(authorizationCode, {
      clientID: clientId,
      clientSecret,
      redirectUri: clientId === serviceId ? env.appleRedirectUri : '',
    });

    if (tokens.refresh_token) {
      await AppleToken.upsert({
        user_id: userId,
        refresh_token: tokens.refresh_token,
        client_id: clientId,
      });
    }
  } catch (error) {
    console.error('Failed to store the Apple refresh token:', error);
  }
};

export const storeAppleRefreshTokenFromCredential = async (
  user: { id: string; email: string },
  identityToken: string | undefined,
  authorizationCode: string | undefined
) => {
  if (!identityToken || !authorizationCode) {
    return;
  }

  try {
    const payload = await verifyAppleToken(identityToken);
    if (payload.email?.toLowerCase() !== user.email.toLowerCase()) {
      return;
    }

    await storeAppleRefreshToken(user.id, authorizationCode, payload.aud);
  } catch (error) {
    console.error('Could not use the Apple credential sent with deletion:', error);
  }
};

export const getAppleToken = async (userId: string) => {
  const token = await AppleToken.findByPk(userId);
  return token?.get() ?? null;
};

export const revokeAppleAccess = async (
  token: { refresh_token: string; client_id: string } | null
) => {
  if (!token) {
    return;
  }

  try {
    const clientSecret = clientSecretFor(token.client_id);
    if (!clientSecret) {
      return;
    }

    await appleSignin.revokeAuthorizationToken(token.refresh_token, {
      clientID: token.client_id,
      clientSecret,
      tokenTypeHint: 'refresh_token',
    });
  } catch (error) {
    console.error('Failed to revoke the Apple token:', error);
  }
};
