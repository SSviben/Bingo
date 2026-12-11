import { NextFunction, Request, Response } from 'express';
import { AuthRequest } from '../interfaces';
import {
  requestWebRebuild,
  sanitizePostBody,
  slugify,
  stripMediaHost,
} from '../services/blog.service';
import {
  createBlogPost,
  deleteBlogPost,
  getBlogPostById,
  getBlogPostBySlug,
  listBlogPosts,
  listPublishedBlogPosts,
  updateBlogPost,
} from '../services/database.service/blogPost.service';
import { AppError } from '../utils/error';

const fail = (message: string, status: number) =>
  new AppError(new Error(message), status);

export const getPublishedPosts = async (
  _req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    res.status(200).json({
      message: 'Blog posts fetched successfully',
      data: await listPublishedBlogPosts(),
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const getAllPosts = async (
  _req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    res.status(200).json({
      message: 'Blog posts fetched successfully',
      data: await listBlogPosts(),
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const createPost = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { title, description, body, tags, cover_image, author, draft } = req.body;

    const slug = req.body.slug || slugify(title);
    if (!slug) {
      return next(fail('The title needs at least one letter or number', 400));
    }
    if (await getBlogPostBySlug(slug)) {
      return next(fail('Another post already uses this web address', 409));
    }

    const isDraft = draft !== false;
    const post = await createBlogPost({
      title,
      slug,
      description,
      body: sanitizePostBody(body),
      tags: tags ?? [],
      cover_image: cover_image ? stripMediaHost(cover_image) : null,
      author: author || 'Health Bingo',
      draft: isDraft,
      published_at: isDraft ? null : new Date(),
    });

    res.status(201).json({
      message: 'Blog post created successfully',
      data: post,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const updatePost = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const id = req.params['id'] || '';
    const { body, cover_image, draft, slug, ...rest } = req.body;

    const post = await getBlogPostById(id);
    if (!post) {
      return next(fail('Blog post not found', 404));
    }

    if (slug && slug !== post.slug && (await getBlogPostBySlug(slug))) {
      return next(fail('Another post already uses this web address', 409));
    }

    const isDraft = draft ?? post.draft;
    await updateBlogPost(id, {
      ...rest,
      ...(slug && { slug }),
      ...(body !== undefined && { body: sanitizePostBody(body) }),
      ...(cover_image !== undefined && {
        cover_image: cover_image ? stripMediaHost(cover_image) : null,
      }),
      draft: isDraft,
      ...(!isDraft && !post.published_at && { published_at: new Date() }),
    });

    res.status(200).json({
      message: 'Blog post updated successfully',
      data: await getBlogPostById(id),
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const deletePost = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const id = req.params['id'] || '';

    const post = await getBlogPostById(id);
    if (!post) {
      return next(fail('Blog post not found', 404));
    }

    await deleteBlogPost(id);

    res.status(200).json({ message: 'Blog post deleted successfully' });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const rebuildWebsite = async (
  _req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const outcome = await requestWebRebuild();
    if (outcome === 'not_configured') {
      return next(fail('Website updates are not set up on this server yet', 409));
    }
    if (outcome === 'failed') {
      return next(fail('The website host did not accept the update request', 424));
    }

    res.status(202).json({ message: 'Website update started' });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};
