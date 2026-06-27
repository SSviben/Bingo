import jwt from 'jsonwebtoken';
import { AppError } from './error';

export const generateToken = (id: string): string => {
  const secret = process.env['JWT_SECRET'];
  if (!secret) {
    throw new AppError(new Error('JWT secret not configured'), 500);
  }

  const expiresIn = process.env['JWT_EXPIRES_IN'] || '24h';

  return jwt.sign(
    {
      id,
    },
    secret,
    { expiresIn } as jwt.SignOptions
  );
};

export const generateRefreshToken = (id: string): string => {
  const secret = process.env['REFRESH_TOKEN_SECRET'];
  if (!secret) {
    throw new AppError(new Error('Refresh token secret not configured'), 500);
  }

  const expiresIn = process.env['REFRESH_TOKEN_EXPIRES_IN'] || '7d';

  return jwt.sign(
    {
      id,
    },
    secret,
    { expiresIn } as jwt.SignOptions
  );
};
