import { NextFunction, Response } from 'express';
import { PaymentPlans } from '../constants/plan';
import { ChallengeCategory, Participant, User } from '../database/models';
import { PRIVATE_USER_FIELDS } from '../database/models/User';
import {
  AuthRequest,
  BingoCardAttributes,
  BingoCardType,
  BingoTaskStatus,
  CategoryPlan,
  ChallengeStatus,
  IBase,
  ParticipantCreationAttributes,
  ParticipantStatus,
  PricingTier,
  Role,
} from '../interfaces';
import {
  createBingoCards,
  createBingoTask,
  createChallenge as createChallengeService,
  createParticipants,
  getBingoTask,
  getChallengeById,
  getChallengeByInvitationCode as getChallengeByInvitationCodeService,
  getChallengeCategoryById,
  getCurrentBingoTask,
  getLatestBingoTask,
  getMyProgress,
  getParticipantByEmailAndChallengeId,
  getParticipantByUserIdAndChallengeId,
  getParticipants,
  getUserByEmailAndRole,
  removeParticipantById,
  updateBingoTask,
  updateChallenge as updateChallengeService,
  updateParticipant
} from '../services/database.service';
import { sendChallengeCompletionMessage } from '../jobs/notification';
import { calculatePointsForBingoTask } from '../jobs/pointCalculator';
import {
  checkPlanCapacity,
  checkPlanDuration,
  repricePlanChange,
} from '../services/challengePlan.service';
import { emailService } from '../services/email.service';
import { notifyChallengeUpdated } from '../services/notification.service';
import { cancelPaymentIntentQuietly } from '../services/paymentIntent.service';
import {
  getPlanPrice,
  getUpgradePrice,
  resolvePricingTier,
} from '../services/pricingTier.service';
import { stripeService } from '../services/stripe.service';
import { postWeighInPromptIfDue } from '../services/systemMessage.service';
import { getTodayDayOfWeek } from '../utils/date';
import { requestCurrency } from '../utils/currency';
import { AppError } from '../utils/error';
import { generateCode, shuffleArray } from '../utils/random';

const RUNNABLE_STATUSES: string[] = [
  ChallengeStatus.PENDING,
  ChallengeStatus.ACTIVE,
  ChallengeStatus.INACTIVE,
];

// Get my challenges
export const getMyChallenges = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user?.id;

    const participants = await getParticipants(userId || '', undefined);

    const challenges = await Promise.all(
      participants
        .filter(p => p.challenge && p.status !== ParticipantStatus.PENDING)
        .map(async p => {
          const latestBingoTask = await getLatestBingoTask(p.challenge_id);

          return {
            ...p.challenge,
            is_organizer: p.is_organizer,
            current_week: latestBingoTask?.week_number || 0,
          };
        })
    );

    res.status(200).json({
      message: 'Challenges fetched successfully',
      data: challenges,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

// Get a challenge by invitation code
export const getChallengeByInvitationCode = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const user = req.user;
    const invitation_code = req.params['invitation_code'] || '';

    const challenge = await getChallengeByInvitationCodeService(
      invitation_code,
      {
        include: [
          { model: ChallengeCategory, as: 'category' },
          { model: User, as: 'organizer', attributes: { exclude: PRIVATE_USER_FIELDS } },
          { model: Participant, as: 'participants', where: { status: ParticipantStatus.JOINED } },
        ],
      }
    );

    if (!challenge) {
      return next(new AppError(new Error('Challenge not found'), 404));
    }

    const participant = await getParticipantByEmailAndChallengeId(user?.email || '', challenge.id);
    if (participant?.status === ParticipantStatus.PENDING) {
      res.status(200).json({
        message: 'Challenge fetched successfully',
        data: challenge,
      });
    } else {
      return next(new AppError(new Error('You are not invited to this challenge'), 404));
    }
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

// Join a challenge
export const joinChallenge = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const invitation_code = req.body['invitation_code'] || '';
    const userId = req.user?.id || '';
    const challenge = await getChallengeByInvitationCodeService(invitation_code);

    if (!challenge || challenge.status === ChallengeStatus.FINISH) {
      return next(new AppError(new Error('Challenge not found'), 404));
    }

    const participant = await getParticipantByEmailAndChallengeId(
      req.user?.email || '',
      challenge.id
    );

    if (!participant || participant.status !== ParticipantStatus.PENDING) {
      return next(new AppError(new Error('You are not a participant'), 404));
    }

    await updateParticipant(participant.id, {
      user_id: userId,
      status: ParticipantStatus.JOINED,
      joined_at: new Date(),
    });

    res.status(200).json({
      message: 'Challenge joined successfully',
      data: challenge,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

// Reject a challenge
export const rejectChallenge = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const invitation_code = req.body['invitation_code'] || '';
    const userId = req.user?.id || '';

    const challenge = await getChallengeByInvitationCodeService(
      invitation_code,
    );

    if (!challenge) {
      return next(new AppError(new Error('Challenge not found'), 404));
    }

    const participant = await getParticipantByUserIdAndChallengeId(
      userId,
      challenge.id
    );

    if (!participant) {
      return next(new AppError(new Error('You are not a participant'), 404));
    }

    await removeParticipantById(participant.id);

    res.status(200).json({
      message: 'Challenge rejected successfully',
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

// Create a challenge
export const createChallenge = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const {
      category_id,
      default_cards,
      custom_cards,
      participants,
      start_immediately,
      ...challengeData
    } = req.body;
    const user = req.user;

    // Restrict custom cards to Premium and Pro plans
    if (
      custom_cards &&
      custom_cards.length > 0 &&
      challengeData.plan === CategoryPlan.FREE
    ) {
      return next(
        new AppError(
          new Error('Custom bingo cards are not available on the Free plan'),
          403
        )
      );
    }

    const plan = PaymentPlans.find(p => p.id === challengeData.plan);
    if (!plan) {
      return next(new AppError(new Error('Plan not found'), 404));
    }

    const durationError = checkPlanDuration(plan.id, challengeData.duration);
    if (durationError) {
      return next(durationError);
    }

    const invitedEmails: string[] = participants || [];
    const seatCount = invitedEmails.includes(user?.email || '')
      ? invitedEmails.length
      : invitedEmails.length + 1;

    const capacityError = checkPlanCapacity(plan.id, seatCount);
    if (capacityError) {
      return next(capacityError);
    }

    // Create custom bingo cards
    const bingoCards = await createBingoCards(
      (custom_cards || []).map((card: IBase) => ({
        name: card['title'],
        color: card['color'],
        ...(card['font_color'] ? { font_color: card['font_color'] } : {}),
        ...(card['font_name'] ? { font_name: card['font_name'] } : {}),
        type: BingoCardType.CUSTOM,
        category_ids: [category_id],
        created_by: user?.id,
      }))
    );

    // Create challenge
    const invitationCode = generateCode();
    const category = await getChallengeCategoryById(category_id);
    if (!category) {
      return next(new AppError(new Error('Category not found'), 404));
    }

    const isPaidPlan = challengeData.plan !== CategoryPlan.FREE;
    const pricingTier = isPaidPlan
      ? await resolvePricingTier(user?.id || '')
      : PricingTier.STANDARD;
    const currency = requestCurrency(req);
    const price = getPlanPrice(plan.id, pricingTier, currency);

    let paymentIntent = undefined;
    if (price > 0) {
      paymentIntent = await stripeService.createPaymentIntent({
        amount: price,
        currency,
        user_id: req.user?.id || '',
        metadata: {
          planType: challengeData.plan,
        },
      });
    }

    const todayDayOfWeek = getTodayDayOfWeek();
    const isStartingDayToday = start_immediately === true || challengeData.starting_day_of_week === todayDayOfWeek;

    let challengeStatus: ChallengeStatus;
    if (price <= 0) {
      challengeStatus = isStartingDayToday ? ChallengeStatus.ACTIVE : ChallengeStatus.PENDING;
    } else {
      challengeStatus = ChallengeStatus.UNPAID;
    }

    const challenge = await createChallengeService({
      ...challengeData,
      starting_day_of_week: start_immediately === true ? todayDayOfWeek : challengeData.starting_day_of_week,
      category_id,
      organizer_id: user?.id,
      status: challengeStatus,
      invitation_code: invitationCode,
      payment_intent_id: paymentIntent?.payment_intent_id,
      ...(isPaidPlan && { pricing_tier: pricingTier }),
      ...(price <= 0 && { activated_at: new Date() }),
    });

    // Send Invitation emails to participants and create participants
    if (user?.email && !invitedEmails.includes(user.email)) {
      invitedEmails.push(user.email);
    }
    const participantRecords: ParticipantCreationAttributes[] = [];

    for (const email of invitedEmails) {
      const isOrganizer = email === user?.email;
      if (!isOrganizer) {
        try {
          await emailService.sendInvitationEmail(email, {
            challengeTitle: challengeData.title,
            organizerName: `${user?.first_name} ${user?.last_name}`,
            invitationCode,
          });
        } catch (error) {
          console.error(`Failed to send invitation email to ${email}:`, error);
        }
      }

      const userRecord = await getUserByEmailAndRole(email, Role.USER);
      participantRecords.push({
        user_id: userRecord?.id,
        email,
        challenge_id: challenge.id,
        is_organizer: isOrganizer,
        status: isOrganizer
          ? ParticipantStatus.JOINED
          : ParticipantStatus.PENDING,
        locked: false,
        points: 0,
        wild_cards: 0,
      } as ParticipantCreationAttributes);
    }
    try {
      await createParticipants(participantRecords);
    } catch (error) {
      console.error('Failed to create participants:', error);
    }

    // Create bingo task
    const customCardTasks: string[] = bingoCards.flatMap(
      (card: BingoCardAttributes) => {
        const count = (custom_cards || []).find(
          (c: IBase) => c['title'] === card.name
        )?.count;
        return Array(count).fill(card.id);
      }
    );

    const cardTask: string[] = shuffleArray([
      ...(default_cards || []),
      ...customCardTasks,
    ]);

    await createBingoTask({
      card_ids: cardTask,
      week_number: 1,
      challenge_id: challenge.id,
      status:
        challengeStatus === ChallengeStatus.ACTIVE ? BingoTaskStatus.InProgress :
          cardTask.length === challengeData.card_size
            ? BingoTaskStatus.Ready
            : BingoTaskStatus.NotReady,
    });

    if (challengeStatus === ChallengeStatus.ACTIVE) {
      await postWeighInPromptIfDue({
        id: challenge.id,
        category_id,
        plan: challengeData.plan,
      });
    }

    res.status(201).json({
      message: 'Challenge created successfully.',
      data: { ...challenge, client_secret: paymentIntent?.client_secret },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

export const getMyProfile = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const challengeId = req.params['challenge_id'] || '';
    const userId = req.user?.id || '';

    const challenge = await getChallengeById(challengeId);

    if (!challenge) {
      return next(new AppError(new Error('Challenge not found'), 404));
    }

    const myProgress = await getMyProgress(challengeId, userId);

    res.status(200).json({
      message: 'My profile fetched successfully',
      data: myProgress,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

// Update challenge
export const updateChallenge = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const challengeId = req.params['challenge_id'] || '';
    const updateData = req.body;

    const challenge = await getChallengeById(challengeId);

    if (!challenge) {
      return next(new AppError(new Error('Challenge not found'), 404));
    }

    if (updateData.plan !== undefined || updateData.duration !== undefined) {
      const effectivePlan = updateData.plan ?? challenge.plan;

      const durationError = checkPlanDuration(
        effectivePlan,
        updateData.duration ?? challenge.duration
      );
      if (durationError) {
        return next(durationError);
      }

      // A downgrade can leave the challenge over the new plan's seat count.
      const seats = await getParticipants(undefined, challengeId);
      const capacityError = checkPlanCapacity(effectivePlan, seats.length);
      if (capacityError) {
        return next(capacityError);
      }
    }

    let supersededIntentId: string | undefined;

    if (updateData.plan !== undefined && updateData.plan !== challenge.plan) {
      const repriced = await repricePlanChange(
        challenge,
        updateData.plan,
        requestCurrency(req)
      );

      if (repriced.error) {
        return next(repriced.error);
      }

      if (repriced.payment_intent_id) {
        updateData.payment_intent_id = repriced.payment_intent_id;
        supersededIntentId = challenge.payment_intent_id;
      }
      updateData.pricing_tier = repriced.pricing_tier;
    }

    const todayDayOfWeek = getTodayDayOfWeek();

    const canStartToday = RUNNABLE_STATUSES.includes(challenge.status);

    if (canStartToday && updateData.starting_day_of_week === todayDayOfWeek) {
      const latestBingoTask = await getLatestBingoTask(challengeId);
      const nextBingoTask = await getBingoTask(challengeId, (latestBingoTask?.week_number ?? 0) + 1);

      if (nextBingoTask && nextBingoTask.status === BingoTaskStatus.Ready) {
        if (latestBingoTask?.status === BingoTaskStatus.InProgress) {
          await updateBingoTask(latestBingoTask.id, { status: BingoTaskStatus.Finished });
        }
        await Promise.all([
          updateBingoTask(nextBingoTask.id, { status: BingoTaskStatus.InProgress }),
          updateChallengeService(challengeId, { status: ChallengeStatus.ACTIVE }),
        ]);

        await postWeighInPromptIfDue({
          id: challenge.id,
          category_id: challenge.category_id,
          plan: challenge.plan,
        });

        updateData.status = ChallengeStatus.ACTIVE;
      }
    }

    const updatedChallenge = await updateChallengeService(challengeId, updateData);

    await cancelPaymentIntentQuietly(supersededIntentId);

    await notifyChallengeUpdated(challengeId);

    res.status(200).json({
      message: 'Challenge updated successfully',
      data: updatedChallenge,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

// Organizer ends a challenge early — marks it finished so it can no longer be
// played. Lets a host clear a live challenge (e.g. before account deletion).
export const finishChallenge = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const challengeId = req.params['challenge_id'] || '';

    const challenge = await getChallengeById(challengeId);
    if (!challenge) {
      return next(new AppError(new Error('Challenge not found'), 404));
    }

    if (challenge.status === ChallengeStatus.FINISH) {
      return next(new AppError(new Error('Challenge is already finished'), 400));
    }

    const currentBingoTask = await getCurrentBingoTask(challengeId);
    if (currentBingoTask) {
      await calculatePointsForBingoTask(currentBingoTask);
      await updateBingoTask(currentBingoTask.id, {
        status: BingoTaskStatus.Finished,
      });
    }

    const updatedChallenge = await updateChallengeService(challengeId, {
      status: ChallengeStatus.FINISH,
    });

    await notifyChallengeUpdated(challengeId);

    if (
      challenge.status === ChallengeStatus.ACTIVE ||
      challenge.status === ChallengeStatus.INACTIVE
    ) {
      await sendChallengeCompletionMessage(challengeId, challenge.title);
    }

    res.status(200).json({
      message: 'Challenge ended successfully',
      data: updatedChallenge,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

// Initiate upgrade from Premium to Pro
export const upgradeChallengeToPro = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const challengeId = req.params['challenge_id'] || '';
    const user = req.user;

    const challenge = await getChallengeById(challengeId);
    if (!challenge) {
      return next(new AppError(new Error('Challenge not found'), 404));
    }

    if (challenge.plan !== CategoryPlan.PREMIUM) {
      return next(
        new AppError(
          new Error('Only Premium challenges can be upgraded to Pro'),
          400
        )
      );
    }

    const currency = requestCurrency(req);
    const upgradeCost = getUpgradePrice(
      await resolvePricingTier(challenge.organizer_id),
      currency
    );

    if (upgradeCost <= 0) {
      return next(
        new AppError(new Error('No payment is required for this upgrade'), 409)
      );
    }

    const paymentIntent = await stripeService.createPaymentIntent({
      amount: upgradeCost,
      currency,
      user_id: user?.id || '',
      metadata: {
        planType: CategoryPlan.PRO,
        upgrade: 'true',
        challenge_id: challengeId,
      },
    });

    res.status(200).json({
      message: 'Upgrade payment intent created',
      data: {
        payment_intent_id: paymentIntent.payment_intent_id,
        client_secret: paymentIntent.client_secret,
        amount: upgradeCost,
        currency,
      },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

// Confirm upgrade from Premium to Pro after payment
export const confirmChallengePlanUpgrade = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const challengeId = req.params['challenge_id'] || '';
    const { payment_intent_id } = req.body;

    if (!payment_intent_id) {
      return next(
        new AppError(new Error('Payment intent ID is required'), 400)
      );
    }

    const challenge = await getChallengeById(challengeId);
    if (!challenge) {
      return next(new AppError(new Error('Challenge not found'), 404));
    }

    if (challenge.plan !== CategoryPlan.PREMIUM) {
      return next(
        new AppError(
          new Error('Only Premium challenges can be upgraded to Pro'),
          400
        )
      );
    }

    if (challenge.status === ChallengeStatus.UNPAID) {
      return next(
        new AppError(new Error('Pay for the challenge before upgrading it'), 400)
      );
    }

    const paymentIntent = await stripeService.confirmPayment(payment_intent_id);

    const isThisUpgrade =
      paymentIntent.metadata?.['upgrade'] === 'true' &&
      paymentIntent.metadata?.['challenge_id'] === challengeId;

    if (!isThisUpgrade) {
      return next(
        new AppError(
          new Error('This payment is not an upgrade for this challenge'),
          400
        )
      );
    }

    const success =
      paymentIntent.status === 'succeeded' ||
      paymentIntent.status === 'processing';

    if (!success) {
      return res.status(200).json({
        data: { success: false, error: `Payment not confirmed: ${paymentIntent.status}` },
      });
    }

    await updateChallengeService(challengeId, { plan: CategoryPlan.PRO });

    await notifyChallengeUpdated(challengeId);

    res.status(200).json({
      data: { success: true },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};
