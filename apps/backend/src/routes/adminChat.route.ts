import { Router } from 'express';
import { sendAdminChatMessage } from '../controllers/adminChat.controller';
import { Role } from '../interfaces';
import { authMiddleware } from '../middleware/auth';
import { requireUserRole } from '../middleware/permissionHandler';
import requestValidator from '../middleware/requestValidator';
import { adminChatRequestSchema } from '../schemas/adminChat.schema';

const router = Router();

router.post(
  '/',
  authMiddleware,
  requireUserRole([Role.ADMIN]),
  requestValidator.body(adminChatRequestSchema),
  sendAdminChatMessage
);

export default router;
