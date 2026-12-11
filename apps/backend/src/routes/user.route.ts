import { RequestHandler, Router } from 'express';
import {
  checkDisplayName,
  createAdmin,
  deleteMyAccount,
  deleteUserById,
  getAllUsers,
  getImageUrl,
  getProfile,
  registerFCMToken,
  removeImage,
  searchUser,
  updateProfile,
  uploadImage
} from '../controllers/user.controller';
import { optOutUserOfMarketing } from '../controllers/userConsent.controller';
import { exportUserEmails } from '../controllers/userExport.controller';
import { Role } from '../interfaces';
import { authMiddleware } from '../middleware/auth';
import { requireUserRole } from '../middleware/permissionHandler';
import requestValidator from '../middleware/requestValidator';
import { upload } from '../middleware/upload';
import { checkDisplayNameSchema, createAdminSchema, updateProfileSchema } from '../schemas';

const router = Router();

router.post(
  '/check-display-name',
  requestValidator.body(checkDisplayNameSchema),
  checkDisplayName
);
router.post(
  '/upload-image',
  authMiddleware,
  upload.single('image') as unknown as RequestHandler,
  uploadImage
);
router.post('/fcm-token', authMiddleware, registerFCMToken);
router.post(
  '/:id/marketing-opt-out',
  authMiddleware,
  requireUserRole([Role.ADMIN]),
  optOutUserOfMarketing
);
router.post('/admin', authMiddleware, requireUserRole([Role.ADMIN]), requestValidator.body(createAdminSchema), createAdmin);

router.get('/profile', authMiddleware, getProfile);
router.get('/search', authMiddleware, searchUser);
router.get('/image-url', authMiddleware, getImageUrl);
router.get('/export', authMiddleware, requireUserRole([Role.ADMIN]), exportUserEmails);
router.get('/', authMiddleware, requireUserRole([Role.ADMIN]), getAllUsers);

router.patch(
  '/profile',
  authMiddleware,
  requestValidator.body(updateProfileSchema),
  updateProfile
);

router.delete('/remove-image', authMiddleware, removeImage);
router.delete('/me', authMiddleware, deleteMyAccount);
router.delete('/:id', authMiddleware, requireUserRole([Role.ADMIN]), deleteUserById);

export default router;
