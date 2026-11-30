import { RequestHandler, Router } from 'express';
import { getMessages, sendMessage } from '../../controllers/message.controller';
import { authMiddleware } from '../../middleware/auth';
import { requireMember } from '../../middleware/permissionHandler';
import { default as requestValidator } from '../../middleware/requestValidator';
import { upload } from '../../middleware/upload';
import {
  createMessageSchema,
  getMessagesSchema,
} from '../../schemas/message.schema';

const router = Router({ mergeParams: true });

// Get all messages with pagination and optional filtering
router.get(
  '/',
  authMiddleware,
  requireMember,
  requestValidator.params(getMessagesSchema),
  getMessages
);

// Create a new message
router.post(
  '/',
  authMiddleware,
  requireMember,
  upload.single('image') as unknown as RequestHandler,
  requestValidator.body(createMessageSchema),
  sendMessage
);

export default router;
