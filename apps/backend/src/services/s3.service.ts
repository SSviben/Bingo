import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { randomUUID } from 'crypto';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config';
import { AppError } from '../utils/error';

const s3Client = new S3Client({
  region: env.awsRegion,
  credentials: {
    accessKeyId: env.awsAccessKeyId,
    secretAccessKey: env.awsSecretAccessKey,
  },
});

const BUCKET_NAME = env.awsS3BucketName;

export const uploadImageToS3 = async (
  file: Express.Multer.File,
  type: 'profile' | 'chat',
  challengeId?: string,
  userId?: string
): Promise<string> => {
  try {
    if (!BUCKET_NAME) {
      throw new AppError(new Error('S3 bucket name is not configured'), 500);
    }
    if (!file.buffer) {
      throw new AppError(new Error('File buffer is missing'), 400);
    }

    let folder = '';
    let fileName = '';

    if (type === 'profile') {
      folder = 'profile';
      if (!userId) {
        throw new AppError(
          new Error('userId is required for profile image upload'),
          400
        );
      }
      fileName = `${folder}/${userId}-${Date.now()}-${Math.random()
        .toString(36)
        .substring(7)}`;
    } else if (type === 'chat') {
      folder = 'chats';
      if (!challengeId || !userId) {
        throw new AppError(
          new Error(
            'challengeId and userId are required for chat image upload'
          ),
          400
        );
      }
      fileName = `${folder}/${challengeId}/${userId}-${Date.now()}-${Math.random()
        .toString(36)
        .substring(7)}`;
    } else {
      throw new AppError(new Error('Invalid image type'), 400);
    }
    const command = new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: fileName,
      Body: file.buffer,
      ContentType: file.mimetype,
    });
    await s3Client.send(command);

    return fileName;
  } catch (error) {
    throw new AppError(error as Error, 500);
  }
};

const BLOG_IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export const uploadBlogImageToS3 = async (
  file: Express.Multer.File
): Promise<string | null> => {
  const extension = BLOG_IMAGE_EXTENSIONS[file.mimetype];
  if (!extension) return null;

  const fileName = `${randomUUID()}.${extension}`;
  await s3Client.send(
    new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: `blog/${fileName}`,
      Body: file.buffer,
      ContentType: file.mimetype,
    })
  );
  return fileName;
};

export const getPresignedUrl = async (
  s3Key: string,
  expiresIn: number = 3600
): Promise<string> => {
  try {
    if (!BUCKET_NAME) {
      throw new AppError(new Error('S3 bucket name is not configured'), 500);
    }

    if (!s3Key) {
      throw new AppError(new Error('S3 key is required'), 400);
    }

    const command = new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: s3Key,
    });

    const url = await getSignedUrl(s3Client, command, { expiresIn });
    return url;
  } catch (error) {
    throw new AppError(error as Error, 500);
  }
};

export const deleteImageFromS3 = async (s3Key: string): Promise<void> => {
  try {
    if (!BUCKET_NAME) {
      throw new AppError(new Error('S3 bucket name is not configured'), 500);
    }

    if (!s3Key) {
      throw new AppError(new Error('S3 key is required'), 400);
    }

    const command = new DeleteObjectCommand({
      Bucket: BUCKET_NAME,
      Key: s3Key,
    });

    await s3Client.send(command);
  } catch (error) {
    throw new AppError(error as Error, 500);
  }
};

export const isS3Key = (value: string | null | undefined): boolean => {
  if (!value) return false;
  return value.startsWith('profile/') || value.startsWith('chats/');
};

export const getUserWithPresignedImage = async <T extends { image?: string | null }>(
  user: T,
  expiresIn?: number
): Promise<T> => {
  if (!user.image || !isS3Key(user.image)) {
    return user;
  }

  try {
    const presignedUrl = await getPresignedUrl(user.image, expiresIn);
    return {
      ...user,
      image: presignedUrl,
    };
  } catch (error) {
    return user;
  }
};

export const getUsersWithPresignedImages = async <T extends { image?: string | null }>(
  users: T[]
): Promise<T[]> => {
  return Promise.all(users.map((user) => getUserWithPresignedImage(user)));
};
