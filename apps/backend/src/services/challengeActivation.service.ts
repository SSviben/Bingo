import {
  BingoTaskStatus,
  CategoryPlan,
  ChallengeStatus,
  MessageCreationAttributes,
} from '../interfaces';
import { getTodayDayOfWeek } from '../utils/date';
import {
  getBingoTask,
  isWeightTrackingCategory,
  updateBingoTask,
} from './database.service';
import { updateChallenge } from './database.service/challenge.service';
import { createMessage } from './database.service/message.service';
import { firebaseService } from './firebase.service';
import { sendMessageNotification } from './notification.service';

const WEIGHT_LOG_MESSAGE =
  'Time to log your weight.\n\nTap the bathroom scales icon in the top-right corner.';

interface ActivatableChallenge {
  id: string;
  status?: string;
  starting_day_of_week?: string;
  category_id?: string;
  plan?: string;
}

// Activates a paid challenge after payment is confirmed — shared by the Stripe
// webhook (charge.succeeded) and the Apple IAP verification endpoint. Sets the
// status to ACTIVE (if starting today) or PENDING, starts the first bingo task,
// and posts the weigh-in prompt for weight-loss Pro challenges on first
// activation only. Safe to call more than once — see docs/features/challenge-payments.md.
export const activateChallengeAfterPayment = async (
  challenge: ActivatableChallenge
) => {
  const todayDayOfWeek = getTodayDayOfWeek();
  const isStartingDayToday = challenge.starting_day_of_week === todayDayOfWeek;
  const wasAlreadyActive = challenge.status === ChallengeStatus.ACTIVE;

  const updatedChallenge = await updateChallenge(challenge.id, {
    status: isStartingDayToday ? ChallengeStatus.ACTIVE : ChallengeStatus.PENDING,
  });

  try {
    await firebaseService.writeChallengeUpdateNotification(challenge.id);
  } catch (error) {
    // Continue even if Firebase notification fails
  }

  if (updatedChallenge?.status === ChallengeStatus.ACTIVE) {
    const firstBingoTask = await getBingoTask(updatedChallenge.id, 1);
    if (firstBingoTask && firstBingoTask.status === BingoTaskStatus.Ready) {
      await updateBingoTask(firstBingoTask.id, {
        status: BingoTaskStatus.InProgress,
      });
    }

    if (
      !wasAlreadyActive &&
      (await isWeightTrackingCategory(updatedChallenge.category_id)) &&
      updatedChallenge.plan === CategoryPlan.PRO
    ) {
      const messageData: MessageCreationAttributes = {
        content: WEIGHT_LOG_MESSAGE,
        challenge_id: challenge.id,
        sent_time: new Date(),
      };

      const message = await createMessage(messageData);

      firebaseService.writeMessageNotification(challenge.id, message.id, {
        id: message.id,
        challenge_id: challenge.id,
        sent_by: 'System',
        sent_time:
          message.sent_time?.toISOString() || new Date().toISOString(),
      });

      sendMessageNotification(
        challenge.id,
        message.id,
        'System',
        WEIGHT_LOG_MESSAGE
      );
    }
  }

  return updatedChallenge;
};
