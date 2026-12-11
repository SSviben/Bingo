import { RequestHandler, Router } from 'express';
import {
  createPost,
  deletePost,
  getAllPosts,
  getPublishedPosts,
  rebuildWebsite,
  updatePost,
} from '../controllers/blog.controller';
import { getMedia, uploadPostImage } from '../controllers/blogMedia.controller';
import { Role } from '../interfaces';
import { authMiddleware } from '../middleware/auth';
import { requireUserRole } from '../middleware/permissionHandler';
import requestValidator from '../middleware/requestValidator';
import { upload } from '../middleware/upload';
import { createBlogPostSchema, updateBlogPostSchema } from '../schemas';

const router = Router();
const adminRouter = Router();

router.get('/posts', getPublishedPosts);
router.get('/media/:file', getMedia);

adminRouter.use(authMiddleware, requireUserRole([Role.ADMIN]));
adminRouter.get('/posts', getAllPosts);
adminRouter.post(
  '/posts',
  requestValidator.body(createBlogPostSchema),
  createPost
);
adminRouter.patch(
  '/posts/:id',
  requestValidator.body(updateBlogPostSchema),
  updatePost
);
adminRouter.delete('/posts/:id', deletePost);
adminRouter.post(
  '/images',
  upload.single('image') as unknown as RequestHandler,
  uploadPostImage
);

adminRouter.post('/rebuild', rebuildWebsite);

router.use('/admin', adminRouter);

export default router;
