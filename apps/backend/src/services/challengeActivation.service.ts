import { BingoTaskStatus, ChallengeStatus } from '../interfaces';
import { getTodayDayOfWeek } from '../utils/date';
import { getBingoTask, updateBingoTask } from './database.service';
import { activateUnpaidChallenge } from './database.service/challenge.service';
import { notifyChallengeUpdated } from './notification.service';
import { postWeighInPromptIfDue } from './systemMessage.service';

interface ActivatableChallenge {
  id: string;
  starting_day_of_week?: string;
}

// See docs/features/challenge-payments.md § "Activation".
export const activateChallengeAfterPayment = async (
  challenge: ActivatableChallenge
) => {
  const isStartingDayToday =
    challenge.starting_day_of_week === getTodayDayOfWeek();

  const updatedChallenge = await activateUnpaidChallenge(
    challenge.id,
    isStartingDayToday ? ChallengeStatus.ACTIVE : ChallengeStatus.PENDING
  );

  if (!updatedChallenge) {
    return undefined;
  }

  await notifyChallengeUpdated(challenge.id);

  if (updatedChallenge.status === ChallengeStatus.ACTIVE) {
    const firstBingoTask = await getBingoTask(updatedChallenge.id, 1);
    if (firstBingoTask && firstBingoTask.status === BingoTaskStatus.Ready) {
      await updateBingoTask(firstBingoTask.id, {
        status: BingoTaskStatus.InProgress,
      });
    }

    await postWeighInPromptIfDue({
      id: challenge.id,
      category_id: updatedChallenge.category_id,
      plan: updatedChallenge.plan,
    });
  }

  return updatedChallenge;
};
