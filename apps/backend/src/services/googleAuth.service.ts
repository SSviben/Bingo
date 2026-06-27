import { OAuth2Client } from 'google-auth-library';

const clientId = process.env['GOOGLE_CLIENT_ID'] as string;

const googleClient = new OAuth2Client(clientId);

export const verifyGoogleToken = async (idToken: string) => {
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: clientId,
    });

    return ticket.getPayload();
  } catch (error) {
    // Handle token expiration and other validation errors
    if (error instanceof Error) {
      if (error.message.includes('Token used too late')) {
        console.log('Google token has expired. Please sign in again.');
        throw new Error('Google token has expired. Please sign in again.');
      }
      if (error.message.includes('Invalid token signature')) {
        console.log('Invalid Google token signature.');
        throw new Error('Invalid Google token signature.');
      }
      if (error.message.includes('Invalid audience')) {
        console.log('Invalid Google client configuration.');
        throw new Error('Invalid Google client configuration.');
      }
    }
    throw error;
  }
};
