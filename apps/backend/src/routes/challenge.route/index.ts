import { Router } from 'express';
import {
  confirmChallengePlanUpgrade,
  createChallenge,
  finishChallenge,
  getChallengeByInvitationCode,
  getMyChallenges,
  getMyProfile,
  joinChallenge,
  rejectChallenge,
  updateChallenge,
  upgradeChallengeToPro,
} from '../../controllers/challenge.controller';
import { getLeaderboard } from '../../controllers/leaderboard.controller';
import { ParticipantRole, Role } from '../../interfaces';
import { authMiddleware } from '../../middleware/auth';
import {
  requireMember,
  requireParticipantRole,
  requireUserRole,
} from '../../middleware/permissionHandler';
import requestValidator from '../../middleware/requestValidator';
import {
  createChallengeSchema,
  invitationSchema,
  updateChallengeSchema,
} from '../../schemas';
import adminChallengeRoutes from './admin.route';
import bingoTaskRoutes from './bingoTask.route';
import measureRoutes from './measure.route';
import messageRoutes from './message.route';
import participantRoutes from './participant.route';
import progressRoutes from './progress.route';

const router = Router({ mergeParams: true });

// Challenge routes (specific routes first)
router.get('/me', authMiddleware, getMyChallenges);
router.get(
  '/invitation/:invitation_code',
  authMiddleware,
  getChallengeByInvitationCode
);
router.post(
  '/invitation/join',
  authMiddleware,
  requestValidator.body(invitationSchema),
  joinChallenge
);
router.post(
  '/invitation/reject',
  authMiddleware,
  requestValidator.body(invitationSchema),
  rejectChallenge
);
router.post(
  '/',
  authMiddleware,
  requestValidator.body(createChallengeSchema),
  createChallenge
);
router.get(
  '/:challenge_id/my-profile',
  authMiddleware,
  requireMember,
  getMyProfile
);
router.patch(
  '/:challenge_id',
  authMiddleware,
  requireParticipantRole([ParticipantRole.ORGANIZER]),
  requestValidator.body(updateChallengeSchema),
  updateChallenge
);
router.post(
  '/:challenge_id/finish',
  authMiddleware,
  requireParticipantRole([ParticipantRole.ORGANIZER]),
  finishChallenge
);
router.post(
  '/:challenge_id/upgrade',
  authMiddleware,
  requireParticipantRole([ParticipantRole.ORGANIZER]),
  upgradeChallengeToPro
);
router.post(
  '/:challenge_id/upgrade/confirm',
  authMiddleware,
  requireParticipantRole([ParticipantRole.ORGANIZER]),
  confirmChallengePlanUpgrade
);
router.get(
  '/:challenge_id/leaderboard/:week_number/:measure_type',
  authMiddleware,
  requireMember,
  getLeaderboard
);

// Challenge routes (broad pattern last)
router.use('/:challenge_id/bingo-task', bingoTaskRoutes);
router.use('/:challenge_id/progress', progressRoutes);
router.use('/:challenge_id/message', messageRoutes);
router.use('/:challenge_id/measure', measureRoutes);
router.use('/:challenge_id/participant', participantRoutes);
router.use('/admin', authMiddleware, requireUserRole([Role.ADMIN]), adminChallengeRoutes);

export default router;
