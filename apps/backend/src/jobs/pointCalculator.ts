import { AwardType, AwardTypes } from "../constants/awards";
import { BingoTaskAttributes, ChallengeStatus, ParticipantStatus } from "../interfaces";
import { getBingoTask, getChallengeById, getChallengesByStatuses, getCurrentBingoTask, getMeasuresByWeekNumber, getParticipants, getProgress, getProgressesByBingoTask, updateParticipant, updateProgress } from "../services/database.service";
import { getTodayDayOfWeek } from "../utils/date";

interface PointCalculationResult {
  participantId: string;
  pointsEarned: number;
  awards: string[];
}

interface WeightLossData {
  userId: string;
  weightLoss: number;
  percentageLoss: number;
}

// Calculate points for first to complete bingo (+2 points)
const calculateBingoCompletionPoints = async (
  bingoTask: BingoTaskAttributes
): Promise<PointCalculationResult[]> => {
  const progresses = await getProgressesByBingoTask(bingoTask.id);

  // Find the earliest completion date
  const completedProgresses = progresses.filter(p => p.completion_date && p.current_progress.every(task => task !== 'mark' && task !== 'unmark'));
  if (completedProgresses.length === 0) return [];

  const firstCompletor = completedProgresses.reduce((earliest, current) =>
    new Date(current.completion_date!) < new Date(earliest.completion_date!) ? current : earliest
  );

  const result = completedProgresses.map(progress => {
    if (progress.user_id === firstCompletor.user_id) {
      return {
        participantId: progress.user_id,
        pointsEarned: 3,
        awards: [AwardTypes.BINGO_COMPLETE, AwardTypes.BINGO_WINNER]
      }
    } else {
      return {
        participantId: progress.user_id,
        pointsEarned: 1,
        awards: [AwardTypes.BINGO_COMPLETE]
      }
    }
  });

  return result;
};

const calculateWeightLossPoints = async (
  bingoTask: BingoTaskAttributes
) => {
  const challenge = await getChallengeById(bingoTask.challenge_id);
  if (challenge?.plan !== 'pro') return [];

  const measures = await getMeasuresByWeekNumber(bingoTask.challenge_id, bingoTask.week_number);

  const weightMeasures = measures.filter(m => m.type === 'weight' && m.value > 0);

  const weightLossData: WeightLossData[] = [];

  for (const measure of weightMeasures) {
    const previousWeekMeasures = await getMeasuresByWeekNumber(
      bingoTask.challenge_id,
      bingoTask.week_number - 1,
      measure.user_id
    );

    const previousWeight = previousWeekMeasures.find(m => m.type === 'weight');

    if (previousWeight && measure.value < previousWeight.value) {
      const weightLoss = previousWeight.value - measure.value;
      const percentageLoss = (weightLoss / previousWeight.value) * 100;

      weightLossData.push({
        userId: measure.user_id,
        weightLoss,
        percentageLoss
      });
    }
  }

  if (weightLossData.length === 0) return [];

  const topLoser = weightLossData.sort((a, b) => b.percentageLoss - a.percentageLoss)[0];

  return weightLossData.map(data => {
    if (data.userId === topLoser?.userId) {
      return {
        participantId: data.userId,
        pointsEarned: 3,
        awards: [AwardTypes.HIGHEST_WEIGHTLOSS, AwardTypes.WEIGHTLOSS_ANY]
      }
    } else {
      return {
        participantId: data.userId,
        pointsEarned: 1,
        awards: [AwardTypes.WEIGHTLOSS_ANY]
      }
    }
  });
};

const calculateStreakPoints = async (
  bingoTask: BingoTaskAttributes,
  userId: string
): Promise<{ hasStreak: boolean }> => {
  if (bingoTask.week_number < 2) {
    return { hasStreak: false };
  }

  const previousBingoTask = await getBingoTask(bingoTask.challenge_id, bingoTask.week_number - 1);

  if (!previousBingoTask) {
    return { hasStreak: false };
  }

  const previousProgress = await getProgress(userId, previousBingoTask.id);

  if (!previousProgress || !previousProgress.awards || previousProgress.awards.length === 0) {
    return { hasStreak: false };
  }

  return { hasStreak: true };
};


export const calculatePointsForBingoTask = async (bingoTask: BingoTaskAttributes) => {
  try {
    const [bingoCompletionPoints, weightLossPoints] = await Promise.all([
      calculateBingoCompletionPoints(bingoTask),
      calculateWeightLossPoints(bingoTask)
    ]);

    const participants = await getParticipants(undefined, bingoTask.challenge_id, ParticipantStatus.JOINED);
    const updatePromises: Promise<any>[] = [];

    for (const participant of participants) {
      const progress = await getProgress(participant?.user_id || '', bingoTask.id);

      if (!progress) {
        continue;
      }

      // Points are added to a running total, so scoring the same task twice
      // credits them twice. A non-zero points_earned is the record that this
      // participant was already scored for this task. A genuine zero recomputes
      // to zero from unchanged inputs, so re-running over it is harmless.
      if ((progress.points_earned ?? 0) > 0) {
        continue;
      }

      const bingoCompletionPoint = bingoCompletionPoints.find(p => p.participantId === participant.user_id);
      const weightLossPoint = weightLossPoints.find(p => p.participantId === participant.user_id);

      let pointsEarned = 0;
      const awards: string[] = [];

      if (bingoCompletionPoint) {
        pointsEarned += bingoCompletionPoint.pointsEarned;
        awards.push(...bingoCompletionPoint.awards);
      }

      if (weightLossPoint) {
        pointsEarned += weightLossPoint.pointsEarned;
        awards.push(...weightLossPoint.awards);
      }

      if (awards.length > 0) {
        const streakResult = await calculateStreakPoints(bingoTask, participant.user_id || '');
        if (streakResult.hasStreak) {
          pointsEarned += 1;
          awards.push(AwardTypes.STREAK_POINTS);
        }
      }
      updatePromises.push(
        updateParticipant(participant.id, { points: participant.points + pointsEarned }),
        updateProgress(progress?.id, { awards: awards as AwardType[], points_earned: pointsEarned })
      );
    }

    await Promise.all(updatePromises);
  } catch (error) {
    console.error('Error calculating points for bingo task:', error);
    throw error;
  }
};

export const calculatePoints = async () => {
  try {
    const todayDayOfWeek = getTodayDayOfWeek();

    const allActiveChallenges = await getChallengesByStatuses([ChallengeStatus.ACTIVE]);

    const activateChallenges = allActiveChallenges.filter(
      (challenge) => challenge.starting_day_of_week === todayDayOfWeek
    );

    for (const challenge of activateChallenges) {
      const currentBingoTask = await getCurrentBingoTask(challenge.id);

      if (!currentBingoTask) {
        continue;
      }

      await calculatePointsForBingoTask(currentBingoTask);
    }
  } catch (error) {
    console.error('Error calculating points:', error);
  }
};
