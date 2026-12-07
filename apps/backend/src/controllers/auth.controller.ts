import bcrypt from 'bcryptjs';
import { NextFunction, Request, Response } from 'express';
import {
  AuthProvider,
  AuthRequest,
  Role,
  UserCreationAttributes,
  VerificationCodeType,
} from '../interfaces';
import {
  createUser,
  findOrCreateUser,
  generateVerificationCode,
  getUserByEmailAndRole,
  updateUser,
  verifyCode as verifyCodeService,
} from '../services/database.service';
import {
  storeAppleRefreshToken,
  verifyAppleToken,
} from '../services/appleAuth.service';
import { emailService } from '../services/email.service';
import { verifyGoogleToken } from '../services/googleAuth.service';
import { getUserWithPresignedImage } from '../services/s3.service';
import { generateUniqueDisplayName } from '../utils/displayName';
import { AppError } from '../utils/error';
import { generateRefreshToken, generateToken } from '../utils/jwt';

// Sign up new user
export const signup = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const {
      email,
      password,
      first_name,
      last_name,
      auth_provider = AuthProvider.EMAIL,
      marketing_consent = false,
    } = req.body;

    // Check if user already exists
    const existingUser = await getUserByEmailAndRole(email, Role.USER);

    if (existingUser) {
      throw new AppError(new Error('User already exists with this email'), 409);
    }

    // Create user data
    const userData: UserCreationAttributes = {
      email,
      password, // Will be hashed by model hook
      first_name,
      last_name,
      auth_provider: auth_provider as AuthProvider,
      role: Role.USER,
      push_reminders: true,
      activated: false,
      marketing_consent: marketing_consent === true,
      marketing_consent_at: marketing_consent === true ? new Date() : null,
    };

    // Create user
    const newUser = await createUser(userData);

    // Generate verification code
    const verificationCode = await generateVerificationCode(
      newUser.email,
      VerificationCodeType.ACCOUNT_ACTIVATION,
      newUser.id
    );

    // Send verification email
    emailService.sendVerificationEmail(newUser.email, {
      code: verificationCode.code,
      type: VerificationCodeType.ACCOUNT_ACTIVATION,
      userName: `${newUser.first_name} ${newUser.last_name}`,
    });

    // Remove password from response
    const { password: _, ...userWithoutPassword } = newUser;
    const userWithPresignedImage = await getUserWithPresignedImage(userWithoutPassword);

    res.status(201).json({
      message: 'User registered successfully',
      data: userWithPresignedImage,
    });
  } catch (error) {
    console.log('error: ', error);
    next(new AppError(error as Error, 500));
  }
};

// Sign in user
export const signin = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { email, password, role = Role.USER } = req.body;

    // Find user by email
    const user = await getUserByEmailAndRole(email, role);

    if (!user) {
      return next(new AppError(new Error('User not found'), 404));
    }

    // Check password
    const isPasswordValid = await bcrypt.compare(password, user.password || '');
    if (!isPasswordValid) {
      return next(new AppError(new Error('Invalid password'), 401));
    }

    // Remove password from response
    const { password: _, ...userWithoutPassword } = user;
    const userWithPresignedImage = await getUserWithPresignedImage(userWithoutPassword);

    // If user is not activated, return
    if (!user.activated) {
      const verificationCode = await generateVerificationCode(
        user.email,
        VerificationCodeType.ACCOUNT_ACTIVATION,
        user.id
      );

      emailService.sendVerificationEmail(user.email, {
        code: verificationCode.code,
        type: VerificationCodeType.ACCOUNT_ACTIVATION,
        userName: `${user.first_name} ${user.last_name}`,
      });

      return res.json({
        message: 'User not activated',
        data: {
          user: userWithPresignedImage,
        },
      });
    }

    // Generate JWT token
    const token = generateToken(user.id);
    const refreshToken = generateRefreshToken(user.id);

    res.json({
      message: 'Login successful',
      data: {
        user: userWithPresignedImage,
        token,
        refreshToken,
      },
    });
  } catch (error) {
    console.log(error);
    next(new AppError(error as Error, 500));
  }
};

const claimUnverifiedAccount = async (
  user: { id: string; activated: boolean },
  provider: AuthProvider
) => {
  if (user.activated) {
    return;
  }

  await updateUser(user.id, {
    activated: true,
    auth_provider: provider,
    password: null,
  } as never);
  user.activated = true;
};

// Sign in with google
export const signinWithGoogle = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { idToken } = req.body;

    const googleUser = await verifyGoogleToken(idToken);

    if (!googleUser?.email) {
      return next(new AppError(new Error('Google user email not found'), 400));
    }

    // Ensure email is a string
    const email = String(googleUser.email);

    // Generate unique username
    const uniqueDisplayName = await generateUniqueDisplayName(
      googleUser.given_name || '',
      googleUser.family_name || '',
      email
    );

    const { user } = await findOrCreateUser(email, Role.USER, {
      email,
      first_name: googleUser.given_name || '',
      last_name: googleUser.family_name || '',
      display_name: uniqueDisplayName,
      image: googleUser.picture || '',
      auth_provider: AuthProvider.GOOGLE,
      role: Role.USER,
      push_reminders: true,
      activated: true,
    });
    await claimUnverifiedAccount(user, AuthProvider.GOOGLE);

    const token = generateToken(user.id);
    const refreshToken = generateRefreshToken(user.id);
    const userWithPresignedImage = await getUserWithPresignedImage(user);

    res.json({
      message: 'Google sign in successful',
      data: {
        user: userWithPresignedImage,
        token,
        refreshToken,
      },
    });
  } catch (error) {
    console.log(error);
    next(new AppError(error as Error, 500));
  }
};

// Sign in with apple
export const signinWithApple = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { identityToken, fullName, authorizationCode } = req.body;

    const applePayload = await verifyAppleToken(identityToken);

    const email = String(applePayload?.email || '');

    if (!email) {
      return next(
        new AppError(new Error('Apple account email not available'), 400)
      );
    }

    // Name only arrives on the first authorization.
    const givenName = fullName?.givenName || '';
    const familyName = fullName?.familyName || '';

    const uniqueDisplayName = await generateUniqueDisplayName(
      givenName,
      familyName,
      email
    );

    const { user } = await findOrCreateUser(email, Role.USER, {
      email,
      first_name: givenName,
      last_name: familyName,
      display_name: uniqueDisplayName,
      image: '',
      auth_provider: AuthProvider.APPLE,
      role: Role.USER,
      push_reminders: true,
      activated: true,
    });
    await claimUnverifiedAccount(user, AuthProvider.APPLE);
    await storeAppleRefreshToken(user.id, authorizationCode, applePayload.aud);

    const token = generateToken(user.id);
    const refreshToken = generateRefreshToken(user.id);
    const userWithPresignedImage = await getUserWithPresignedImage(user);

    res.json({
      message: 'Apple sign in successful',
      data: {
        user: userWithPresignedImage,
        token,
        refreshToken,
      },
    });
  } catch (error) {
    console.log(error);
    next(new AppError(error as Error, 500));
  }
};

// Resend verification code
export const resendVerificationCode = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { email, type } = req.body;

    const user = await getUserByEmailAndRole(email, Role.USER);
    if (!user) {
      return next(new AppError(new Error('User not found'), 404));
    }

    const generatedCode = await generateVerificationCode(
      user.email,
      type,
      user.id
    );

    emailService.sendVerificationEmail(user.email, {
      code: generatedCode.code,
      type,
      userName: `${user.first_name} ${user.last_name}`,
    });

    res.json({
      message: 'Verification code resent successfully',
    });
  } catch (error) {
    console.log(error);
    next(new AppError(error as Error, 500));
  }
};

// Verify  code
export const verifyCode = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { email, code, type, password } = req.body;

    const isVerified = await verifyCodeService(code, type, email);

    const user = await getUserByEmailAndRole(email, Role.USER);
    if (!user) {
      return next(new AppError(new Error('User not found'), 404));
    }

    if (!isVerified) {
      return next(new AppError(new Error('Invalid code'), 400));
    }

    if (type === VerificationCodeType.PASSWORD_RESET && password) {
      const hashedPassword = await bcrypt.hash(password, 12);
      await updateUser(user.id, { password: hashedPassword });
    } else {
      await updateUser(user.id, { activated: true });
    }
    const { password: _, ...userWithoutPassword } = user;
    const userWithPresignedImage = await getUserWithPresignedImage(userWithoutPassword);

    const token = generateToken(user.id);
    const refreshToken = generateRefreshToken(user.id);

    res.json({
      message: 'Code verified successfully',
      data: {
        token,
        refreshToken,
        user: userWithPresignedImage,
      },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const refreshToken = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user?.id || '';

    const token = generateToken(userId);
    const refreshToken = generateRefreshToken(userId);

    res.json({
      message: 'Token refreshed successfully',
      data: { token, refreshToken },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};
