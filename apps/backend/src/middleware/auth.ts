import { NextFunction, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config';
import { AuthRequest, JwtPayload } from '../interfaces';
import { getUserById } from '../services/database.service';
import { AppError } from '../utils/error';

export async function authMiddleware(
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');

    if (!token) {
      return next(
        new AppError(new Error('Access denied. No token provided.'), 401)
      );
    }

    const secret = env.jwtSecret;
    if (!secret) {
      return next(new AppError(new Error('JWT secret not configured'), 500));
    }

    const decoded = jwt.verify(token, secret) as JwtPayload;

    // Fetch full user object from database
    const user = await getUserById(decoded.id);

    if (!user) {
      return next(
        new AppError(new Error('Invalid token. User not found.'), 401)
      );
    }

    if (!user.activated) {
      return next(new AppError(new Error('User not activated.'), 403));
    }

    const { password: _password, fcm_token: _fcmToken, ...safeUser } =
      user as typeof user & { fcm_token?: string };
    req.user = safeUser;

    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      next(new AppError(new Error('Invalid token.'), 401));
    } else {
      next(error);
    }
  }
}

export async function validateRefreshToken(
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (!token) {
      return next(
        new AppError(new Error('Access denied. No token provided.'), 401)
      );
    }

    const secret = env.jwtSecret;
    if (!secret) {
      return next(new AppError(new Error('JWT secret not configured'), 500));
    }
    const decoded = jwt.decode(token) as JwtPayload;

    const refreshToken = req.header('Refresh-Token');
    if (!refreshToken) {
      return next(
        new AppError(
          new Error('Access denied. No refresh token provided.'),
          401
        )
      );
    }

    const refreshSecret = env.refreshTokenSecret;
    if (!refreshSecret) {
      return next(
        new AppError(new Error('Refresh token secret not configured'), 500)
      );
    }
    const refreshTokenDecoded = jwt.verify(
      refreshToken,
      refreshSecret
    ) as JwtPayload;

    if (refreshTokenDecoded.id !== decoded?.id) {
      return next(new AppError(new Error('Invalid refresh token.'), 401));
    }

    const user = await getUserById(refreshTokenDecoded.id);

    if (!user) {
      return next(new AppError(new Error('Invalid refresh token.'), 401));
    }

    req.user = user;
    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      next(new AppError(new Error('Invalid refresh token.'), 401));
    } else {
      next(error);
    }
  }
}
