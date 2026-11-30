import { BingoTaskStatus, ChallengeStatus } from '../interfaces';
import {
  createBingoTask,
  getBingoTask,
  getCurrentBingoTask,
  getLatestBingoTask,
  updateBingoTask,
} from '../services/database.service/bingoTask.service';
import {
  addIdleWeek,
  getChallengesByStatuses,
  updateChallenge,
} from '../services/database.service/challenge.service';
import { notifyChallengeUpdated } from '../services/notification.service';
import { getTodayDayOfWeek } from '../utils/date';
import { sendChallengeCompletionMessage } from './notification';

type AdvancingChallenge = Awaited<
  ReturnType<typeof getChallengesByStatuses>
>[number];

const advanceChallenge = async (challenge: AdvancingChallenge) => {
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
      await addIdleWeek(challenge.id);
      return;
    }

    await notifyChallengeUpdated(challenge.id);
  } else if (challenge.status === ChallengeStatus.ACTIVE) {
    const currentBingoTask = await getCurrentBingoTask(challenge.id);
    if (!currentBingoTask) return;

    if (currentBingoTask.week_number === challenge.duration) {
      await Promise.all([
        updateBingoTask(currentBingoTask.id, {
          status: BingoTaskStatus.Finished,
        }),
        updateChallenge(challenge.id, {
          status: ChallengeStatus.FINISHING,
        }),
      ]);
      await notifyChallengeUpdated(challenge.id);
      await sendChallengeCompletionMessage(challenge.id, challenge.title);
      return;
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
        addIdleWeek(challenge.id),
      ]);
    }

    await notifyChallengeUpdated(challenge.id);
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
      await notifyChallengeUpdated(challenge.id);
    } else {
      await addIdleWeek(challenge.id);
    }
  }
};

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
    try {
      await advanceChallenge(challenge);
    } catch (error) {
      console.error(`Failed to advance challenge ${challenge.id}:`, error);
    }
  }
};

export default advanceToNextWeek;
