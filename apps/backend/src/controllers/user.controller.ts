import { NextFunction, Request, Response } from 'express';
import { AuthProvider, AuthRequest, Role, UserAttributes, UserCreationAttributes } from '../interfaces';
import {
  countLiveChallengesByOrganizer,
  createUser,
  deleteUser,
  getUserByDisplayName,
  getUserById,
  getUsers,
  GetUsersQueryParams,
  updateUser
} from '../services/database.service';
import { parseUserFilters } from './userExport.controller';
import {
  deleteImageFromS3,
  getPresignedUrl,
  getUserWithPresignedImage,
  getUsersWithPresignedImages,
  uploadImageToS3,
} from '../services/s3.service';
import {
  getAppleToken,
  revokeAppleAccess,
  storeAppleRefreshTokenFromCredential,
} from '../services/appleAuth.service';
import { AppError } from '../utils/error';

export const checkDisplayName = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const displayName = req.body.display_name;

    const displayNameExists = await getUserByDisplayName(displayName);
    res.status(200).json({
      message: displayNameExists
        ? 'Display name is already taken'
        : 'Display name is available',
      data: {
        available: !displayNameExists,
      },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

// Get user profile
export const getProfile = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const user = req.user;
    const userWithPresignedImage = await getUserWithPresignedImage(user as UserAttributes);
    res.status(200).json({
      message: 'User profile fetched successfully',
      data: userWithPresignedImage,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

// Get all users
export const getAllUsers = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const sort = req.query['sort'] as string | undefined;
    const descParam = req.query['desc'];
    const desc =
      typeof descParam === 'string'
        ? descParam === 'true' || descParam === '1'
        : Boolean(descParam);
    const pageNumberParam = req.query['pageNumber'];
    const pageNumber = pageNumberParam
      ? parseInt(pageNumberParam as string, 10)
      : undefined;
    const pageSizeParam = req.query['pageSize'];
    const pageSize = pageSizeParam
      ? parseInt(pageSizeParam as string, 10)
      : undefined;
    const queryParams: GetUsersQueryParams = parseUserFilters(req.query);

    if (sort) queryParams.sort = sort;
    if (desc !== undefined) queryParams.desc = desc;
    if (pageNumber !== undefined && !isNaN(pageNumber)) {
      queryParams.pageNumber = pageNumber;
    }
    if (pageSize !== undefined && !isNaN(pageSize)) {
      queryParams.pageSize = pageSize;
    }

    const result = await getUsers(queryParams);

    const usersWithPresignedImages = await getUsersWithPresignedImages(result.users);

    res.status(200).json({
      message: 'Users fetched successfully',
      data: {
        users: usersWithPresignedImages,
        pagination: {
          total: result.total,
          pageNumber: result.pageNumber,
          pageSize: result.pageSize,
          totalPages: result.totalPages,
        },
      },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

// Search users by display name
export const searchUser = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { username } = req.query;

    if (!username || typeof username !== 'string') {
      return next(new AppError(new Error('Username is required'), 400));
    }

    const user = await getUserByDisplayName(username);

    if (!user) {
      res.status(200).json({
        message: 'User not found',
        data: null,
      });
      return;
    }

    const userWithPresignedImage = await getUserWithPresignedImage(user);

    res.status(200).json({
      message: 'User found successfully',
      data: {
        email: userWithPresignedImage.email,
        first_name: userWithPresignedImage.first_name,
        last_name: userWithPresignedImage.last_name,
        display_name: userWithPresignedImage.display_name,
        image: userWithPresignedImage.image,
      },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

// Update user profile
export const updateProfile = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user?.id;
    const { marketing_consent, ...profile } = req.body;

    if (!userId) {
      return next(new AppError(new Error('Unauthorized'), 401));
    }

    const consentChanged =
      typeof marketing_consent === 'boolean' &&
      marketing_consent !== Boolean(req.user?.marketing_consent);

    const updatedUser = await updateUser(userId, {
      ...profile,
      ...(consentChanged && {
        marketing_consent,
        marketing_consent_at: new Date(),
      }),
    });
    if (!updatedUser) {
      return next(new AppError(new Error('User not found'), 404));
    }

    const userWithPresignedImage = await getUserWithPresignedImage(updatedUser);

    res.status(200).json({
      message: 'User profile updated successfully',
      data: userWithPresignedImage,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const uploadImage = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return next(new AppError(new Error('Unauthorized'), 401));
    }

    const image = req.file;

    if (!image) {
      return next(new AppError(new Error('Image is required'), 400));
    }

    const s3Key = await uploadImageToS3(image, 'profile', undefined, userId);
    const updatedUser = await updateUser(userId, {
      image: s3Key,
    } as unknown as UserAttributes);
    if (!updatedUser) {
      return next(new AppError(new Error('User not found'), 404));
    }

    const presignedUrl = await getPresignedUrl(s3Key);

    res.status(200).json({
      message: 'Image uploaded successfully',
      data: { image_url: presignedUrl },
    });
  } catch (error) {
    return next(new AppError(error as Error, 500));
  }
};

export const removeImage = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user?.id || '';
    const user = await getUserById(userId);

    if (!user?.image) {
      return next(new AppError(new Error('User has no profile image'), 404));
    }

    await deleteImageFromS3(user.image);
    await updateUser(userId, {
      image: null,
    } as unknown as UserAttributes);

    res.status(200).json({
      message: 'Image removed successfully',
    });
  } catch (error) {
    return next(new AppError(error as Error, 500));
  }
};

export const getImageUrl = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const user = req.user;

    if (!user?.image) {
      return res.status(200).json({
        message: 'User has no profile image',
        data: { image_url: null },
      });
    }

    const isS3Key = (value: string | null | undefined): boolean => {
      if (!value) return false;
      return value.startsWith('profile/') || value.startsWith('chats/');
    };

    if (!isS3Key(user.image)) {
      return res.status(200).json({
        message: 'Image URL retrieved successfully',
        data: { image_url: user.image },
      });
    }

    const presignedUrl = await getPresignedUrl(user.image);

    res.status(200).json({
      message: 'Image URL retrieved successfully',
      data: { image_url: presignedUrl },
    });
  } catch (error) {
    return next(new AppError(error as Error, 500));
  }
};

// Register FCM token
export const registerFCMToken = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user?.id;
    const { fcm_token } = req.body;

    if (!userId) {
      return next(new AppError(new Error('Unauthorized'), 401));
    }

    if (!fcm_token || typeof fcm_token !== 'string') {
      return next(new AppError(new Error('FCM token is required'), 400));
    }

    const updatedUser = await updateUser(userId, {
      fcm_token,
    } as unknown as UserAttributes);
    if (!updatedUser) {
      return next(new AppError(new Error('User not found'), 404));
    }

    res.status(200).json({
      message: 'FCM token registered successfully',
      data: { fcm_token },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const deleteUserById = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.params['id'];
    if (!userId) {
      return next(new AppError(new Error('User ID is required'), 400));
    }
    if (userId === req.user?.id) {
      return next(
        new AppError(new Error('You cannot delete your own account here'), 403)
      );
    }
    const user = await getUserById(userId);
    if (!user) {
      return next(new AppError(new Error('User not found'), 404));
    }
    const liveHostedChallenges = await countLiveChallengesByOrganizer(userId);
    if (liveHostedChallenges > 0) {
      return next(
        new AppError(
          new Error(
            'This user is hosting an active challenge. Finish or delete it before deleting the user.'
          ),
          409
        )
      );
    }
    const appleToken = await getAppleToken(userId);
    await deleteUser(userId);
    await revokeAppleAccess(appleToken);
    res.status(200).json({
      message: 'User deleted successfully',
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

// Self-service account deletion (Guideline 5.1.1) — the authenticated user
// deletes their own account. Blocked while they host a live challenge other
// participants may have joined; they must finish or cancel it first.
export const deleteMyAccount = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return next(new AppError(new Error('Unauthorized'), 401));
    }

    const user = await getUserById(userId);
    if (!user) {
      return next(new AppError(new Error('User not found'), 404));
    }

    const liveHostedChallenges = await countLiveChallengesByOrganizer(userId);
    if (liveHostedChallenges > 0) {
      return next(
        new AppError(
          new Error(
            'You are hosting an active challenge. Please finish or cancel it before deleting your account.'
          ),
          409
        )
      );
    }

    // Best-effort removal of the profile image from S3 before the row is gone.
    if (user.image) {
      try {
        await deleteImageFromS3(user.image);
      } catch (err) {
        console.log('Failed to delete profile image from S3:', err);
      }
    }

    // DB-level ON DELETE CASCADE removes the user's challenges, participants,
    // payments, progress, measures, bingo cards and verification codes.
    await storeAppleRefreshTokenFromCredential(
      user,
      req.body?.identityToken,
      req.body?.authorizationCode
    );
    const appleToken = await getAppleToken(userId);
    await deleteUser(userId);
    await revokeAppleAccess(appleToken);

    res.status(200).json({
      message: 'Account deleted successfully',
    });
  } catch (error) {
    return next(new AppError(error as Error, 500));
  }
};

export const createAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { email, password, first_name, last_name } = req.body;

    const adminData: UserCreationAttributes = {
      email,
      password,
      first_name,
      last_name,
      role: Role.ADMIN,
      activated: true,
      auth_provider: AuthProvider.EMAIL,
      push_reminders: true,
    };

    const { password: _password, ...admin } = await createUser(adminData);
    res.status(200).json({
      message: 'Admin created successfully',
      data: admin,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};
