import { BingoTaskStatus, ChallengeStatus } from '../interfaces';
import {
  createBingoTask,
  getBingoTask,
  getCurrentBingoTask,
  getLatestBingoTask,
  updateBingoTask,
} from '../services/database.service/bingoTask.service';
import {
  getChallengesByStatuses,
  updateChallenge,
} from '../services/database.service/challenge.service';
import { firebaseService } from '../services/firebase.service';
import { getTodayDayOfWeek } from '../utils/date';
import { sendChallengeCompletionMessage } from './notification';

const advanceToNextWeek = async (): Promise<void> => {
  const todayDayOfWeek = getTodayDayOfWeek();

  const allChallenges = await getChallengesByStatuses([
    ChallengeStatus.PENDING,
    ChallengeStatus.ACTIVE,
    ChallengeStatus.INACTIVE,
  ]);

  const challenges = allChallenges.filter(
    (challenge) => challenge.starting_day_of_week === todayDayOfWeek
  );

  for (const challenge of challenges) {
    if (challenge.status === ChallengeStatus.INACTIVE) {
      const latestBingoTask = await getLatestBingoTask(challenge.id);
      const nextWeekNumber = (latestBingoTask?.week_number ?? 0) + 1;
      const nextBingoTask = await getBingoTask(challenge.id, nextWeekNumber);

      if (nextBingoTask && nextBingoTask.status === BingoTaskStatus.Ready) {
        await Promise.all([
          updateBingoTask(nextBingoTask.id, {
            status: BingoTaskStatus.InProgress,
          }),
          updateChallenge(challenge.id, {
            status: ChallengeStatus.ACTIVE,
          }),
        ]);
      } else if (!nextBingoTask && latestBingoTask?.card_ids?.length) {
        // Auto-rollover: no next week prepared — carry forward the same card
        await Promise.all([
          createBingoTask({
            challenge_id: challenge.id,
            week_number: nextWeekNumber,
            card_ids: latestBingoTask.card_ids,
            status: BingoTaskStatus.InProgress,
          }),
          updateChallenge(challenge.id, {
            status: ChallengeStatus.ACTIVE,
          }),
        ]);
      } else if (nextBingoTask && latestBingoTask?.card_ids?.length) {
        // nextBingoTask exists but isn't Ready — overwrite it with the previous card
        await Promise.all([
          updateBingoTask(nextBingoTask.id, {
            card_ids: latestBingoTask.card_ids,
            status: BingoTaskStatus.InProgress,
          }),
          updateChallenge(challenge.id, {
            status: ChallengeStatus.ACTIVE,
          }),
        ]);
      } else {
        continue;
      }

      try {
        await firebaseService.writeChallengeUpdateNotification(challenge.id);
      } catch (error) {
        // Continue even if Firebase notification fails
      }
    } else if (challenge.status === ChallengeStatus.ACTIVE) {
      const currentBingoTask = await getCurrentBingoTask(challenge.id);
      if (!currentBingoTask) continue;

      if (currentBingoTask.week_number === challenge.duration) {
        await Promise.all([
          updateBingoTask(currentBingoTask.id, {
            status: BingoTaskStatus.Finished,
          }),
          updateChallenge(challenge.id, {
            status: ChallengeStatus.FINISHING,
          }),
        ]);
        try {
          await firebaseService.writeChallengeUpdateNotification(challenge.id);
        } catch (error) {
          // Continue even if Firebase notification fails
        }
        await sendChallengeCompletionMessage(challenge.id, challenge.title);
        continue;
      }

      const nextBingoTask = await getBingoTask(challenge.id, currentBingoTask.week_number + 1);

      if (nextBingoTask && nextBingoTask.status === BingoTaskStatus.Ready) {
        await Promise.all([
          updateBingoTask(nextBingoTask.id, {
            status: BingoTaskStatus.InProgress,
          }),
          updateBingoTask(currentBingoTask.id, {
            status: BingoTaskStatus.Finished,
          }),
        ]);
      } else if (!nextBingoTask && currentBingoTask?.card_ids?.length) {
        // Auto-rollover: no next week prepared — carry forward the same card
        await Promise.all([
          updateBingoTask(currentBingoTask.id, {
            status: BingoTaskStatus.Finished,
          }),
          createBingoTask({
            challenge_id: challenge.id,
            week_number: (currentBingoTask.week_number ?? 0) + 1,
            card_ids: currentBingoTask.card_ids,
            status: BingoTaskStatus.InProgress,
          }),
        ]);
      } else if (nextBingoTask && currentBingoTask?.card_ids?.length) {
        // nextBingoTask exists but isn't Ready — overwrite it with the current card
        await Promise.all([
          updateBingoTask(currentBingoTask.id, {
            status: BingoTaskStatus.Finished,
          }),
          updateBingoTask(nextBingoTask.id, {
            card_ids: currentBingoTask.card_ids,
            status: BingoTaskStatus.InProgress,
          }),
        ]);
      } else {
        await Promise.all([
          updateBingoTask(currentBingoTask.id, {
            status: BingoTaskStatus.Finished,
          }),
          updateChallenge(challenge.id, {
            status: ChallengeStatus.INACTIVE,
          }),
        ]);
      }

      try {
        await firebaseService.writeChallengeUpdateNotification(challenge.id);
      } catch (error) {
        // Continue even if Firebase notification fails
      }
    } else {
      const firstBingoTask = await getBingoTask(challenge.id, 1);
      if (firstBingoTask && firstBingoTask.status === BingoTaskStatus.Ready) {
        await Promise.all([
          updateBingoTask(firstBingoTask.id, {
            status: BingoTaskStatus.InProgress,
          }),
          updateChallenge(challenge.id, {
            status: ChallengeStatus.ACTIVE,
          }),
        ]);
        try {
          await firebaseService.writeChallengeUpdateNotification(challenge.id);
        } catch (error) {
          // Continue even if Firebase notification fails
        }
      }
    }
  }
};

export default advanceToNextWeek;
