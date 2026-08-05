import { BingoTaskStatus, ChallengeStatus } from '../interfaces';
import { getTodayDayOfWeek } from '../utils/date';
import { getBingoTask, updateBingoTask } from './database.service';
import { updateChallenge } from './database.service/challenge.service';
import { notifyChallengeUpdated } from './notification.service';
import { postWeighInPromptIfDue } from './systemMessage.service';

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

  await notifyChallengeUpdated(challenge.id);

  if (updatedChallenge?.status === ChallengeStatus.ACTIVE) {
    const firstBingoTask = await getBingoTask(updatedChallenge.id, 1);
    if (firstBingoTask && firstBingoTask.status === BingoTaskStatus.Ready) {
      await updateBingoTask(firstBingoTask.id, {
        status: BingoTaskStatus.InProgress,
      });
    }

    if (!wasAlreadyActive) {
      await postWeighInPromptIfDue({
        id: challenge.id,
        category_id: updatedChallenge.category_id,
        plan: updatedChallenge.plan,
      });
    }
  }

  return updatedChallenge;
};
