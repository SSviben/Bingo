import jwt from 'jsonwebtoken';
import { env } from '../config';
import { AppError } from './error';

export const generateToken = (id: string): string => {
  const secret = env.jwtSecret;
  if (!secret) {
    throw new AppError(new Error('JWT secret not configured'), 500);
  }

  const expiresIn = env.jwtExpiresIn;

  return jwt.sign(
    {
      id,
    },
    secret,
    { expiresIn } as jwt.SignOptions
  );
};

export const generateRefreshToken = (id: string): string => {
  const secret = env.refreshTokenSecret;
  if (!secret) {
    throw new AppError(new Error('Refresh token secret not configured'), 500);
  }

  const expiresIn = env.refreshTokenExpiresIn;

  return jwt.sign(
    {
      id,
    },
    secret,
    { expiresIn } as jwt.SignOptions
  );
};
