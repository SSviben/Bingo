import { NextFunction, Request, Response } from 'express';
import { AuthRequest } from '../interfaces';
import { BLOG_MEDIA_FILE, BLOG_MEDIA_PATH } from '../services/blog.service';
import { getPresignedUrl, uploadBlogImageToS3 } from '../services/s3.service';
import { AppError } from '../utils/error';

const MEDIA_URL_TTL_SECONDS = 3600;

const fail = (message: string, status: number) =>
  new AppError(new Error(message), status);

export const uploadPostImage = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.file) {
      return next(fail('Image is required', 400));
    }

    const file = await uploadBlogImageToS3(req.file);
    if (!file) {
      return next(fail('Use a JPG, PNG, WebP or GIF image', 400));
    }

    res.status(201).json({
      message: 'Image uploaded successfully',
      data: { path: `${BLOG_MEDIA_PATH}${file}` },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const getMedia = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const file = req.params['file'] || '';
    if (!BLOG_MEDIA_FILE.test(file)) {
      return next(fail('Image not found', 404));
    }

    const url = await getPresignedUrl(`blog/${file}`, MEDIA_URL_TTL_SECONDS);
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    res.set('Cache-Control', 'no-store');
    res.redirect(302, url);
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};
