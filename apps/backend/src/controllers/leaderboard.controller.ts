import { NextFunction, Response } from 'express';
import { AwardTypes } from '../constants/awards';
import {
  AuthRequest,
  MeasureAttributes,
  ParticipantStatus,
  ProgressAttributes
} from '../interfaces';
import {
  getBingoTask,
  getChallengeById,
  getMeasuresByChallenge,
  getMeasuresByWeekNumber,
  getParticipants,
  getProgressesByBingoTask,
  isWeightTrackingCategory
} from '../services/database.service';
import { getPresignedUrl, isS3Key } from '../services/s3.service';
import { AppError } from '../utils/error';

type LeaderboardUser = {
  image?: string | null;
  [key: string]: any;
};

type ProgressWithUser = ProgressAttributes & {
  user?: LeaderboardUser;
};

type MeasureWithUser = MeasureAttributes & {
  user?: LeaderboardUser;
  toJSON?: () => MeasureWithUser;
};

type LeaderboardEntryWithUser = ProgressWithUser | MeasureWithUser;

const resolveUserProfileImage = async <T extends LeaderboardEntryWithUser>(
  entry: T
): Promise<T> => {
  const profileImage = entry.user?.image || null;
  if (profileImage && isS3Key(profileImage)) {
    const profileImageUrl = await getPresignedUrl(profileImage);
    return {
      ...entry,
      user: entry.user
        ? {
          ...entry.user,
          image: profileImageUrl,
        }
        : entry.user,
    };
  }
  return entry;
};

// Get challenge leaderboard
export const getLeaderboard = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const challenge_id = req.params['challenge_id'] || '';
    const measure_type = req.params['measure_type'] || '';
    const week_number = Number(req.params['week_number']) || null;

    if (!week_number || week_number < 1 || !challenge_id || !measure_type) {
      return next(new AppError(new Error('Invalid parameters'), 400));
    }

    const challenge = await getChallengeById(challenge_id);
    if (!challenge) {
      return next(new AppError(new Error('Challenge not found'), 404));
    }

    let challengeLeaderboard: any =
      [];
    if (measure_type === 'points') {
      const participants = await getParticipants(
        undefined,
        challenge_id,
        ParticipantStatus.JOINED
      );

      const sortedParticipants = participants.sort((a, b) => b.points - a.points);
      challengeLeaderboard = await Promise.all(
        sortedParticipants.map(async (p: any) => {
          const profileImage = p.user?.image || null;
          let profileImageUrl = null;
          if (profileImage && isS3Key(profileImage)) {
            profileImageUrl = await getPresignedUrl(profileImage);
          } else {
            profileImageUrl = profileImage;
          }
          return {
            ...p,
            user: {
              ...p.user,
              image: profileImageUrl,
            },
          };
        })
      );
    } else if (measure_type === 'weight') {
      const measures = await getMeasuresByChallenge(challenge_id);

      const tempChallengeLeaderboard: any = [];
      for (const user_id of Object.keys(measures)) {
        const weightMeasures = measures[user_id]?.filter(m => m.type === 'weight') ?? [];
        if (weightMeasures.length > 1) {
          const sortedWeightMeasures = weightMeasures.sort((a, b) => a.week_number - b.week_number);
          const firstWeight = sortedWeightMeasures[0]?.value ?? 0;
          const lastWeight = sortedWeightMeasures[sortedWeightMeasures.length - 1]?.value ?? 0;
          const loss = (firstWeight - lastWeight) / firstWeight * 100;

          const profileImage = weightMeasures[0]?.user?.image || null;
          let profileImageUrl = null;
          if (profileImage && isS3Key(profileImage)) {
            profileImageUrl = await getPresignedUrl(profileImage);
          } else {
            profileImageUrl = profileImage;
          }

          tempChallengeLeaderboard.push({
            id: user_id,
            user_id,
            loss: Math.round(loss * 10) / 10,
            user: {
              ...weightMeasures[0]?.user,
              image: profileImageUrl,
            },
          });
        }
      }
      challengeLeaderboard = tempChallengeLeaderboard.sort((a: any, b: any) => b.loss - a.loss);
    }

    let weekLeaderboard: LeaderboardEntryWithUser[] = [];

    const bingoTask = await getBingoTask(challenge_id, week_number);
    if (!bingoTask) {
      return next(new AppError(new Error('Bingo task not found'), 404));
    }
    const progresses = await getProgressesByBingoTask(bingoTask.id);
    const progressesPlain: ProgressWithUser[] = progresses.map(p => p.toJSON());

    if (measure_type === 'points') {
      weekLeaderboard = progressesPlain.sort((a, b) => {
        if (b.points_earned !== a.points_earned) {
          return b.points_earned - a.points_earned;
        }
        if (a.completion_date && b.completion_date) {
          return a.completion_date.getTime() - b.completion_date.getTime();
        }
        // If points_earned are equal, sort by number of completed tasks
        const aCompleted = Array.isArray(a.current_progress)
          ? a.current_progress.filter(
            item => item !== 'unmark' && item !== 'mark'
          ).length
          : 0;
        const bCompleted = Array.isArray(b.current_progress)
          ? b.current_progress.filter(
            item => item !== 'unmark' && item !== 'mark'
          ).length
          : 0;
        return bCompleted - aCompleted;
      });
    } else if (measure_type === 'weight') {
      const highestWeightLoser = progressesPlain.find(p =>
        p.awards?.includes(AwardTypes.HIGHEST_WEIGHTLOSS)
      );

      if (highestWeightLoser) {
        const measure = await getMeasuresByWeekNumber(
          challenge_id,
          week_number,
          highestWeightLoser.user_id
        );
        const previousMeasure = await getMeasuresByWeekNumber(
          challenge_id,
          week_number - 1,
          highestWeightLoser.user_id
        );
        const previousValue = previousMeasure?.[0]?.value || 0;
        const currentValue = measure?.[0]?.value || 0;
        const loss = previousValue
          ? -((previousValue - currentValue) / previousValue) * 100
          : 0;
        weekLeaderboard = [
          {
            ...highestWeightLoser,
            loss,
          },
        ];
      }
    }

    const weekLeaderboardWithImages = await Promise.all(
      weekLeaderboard.map(entry => resolveUserProfileImage(entry))
    );

    const isWeightLossChallenge = await isWeightTrackingCategory(
      challenge.category_id
    );

    res.status(200).json({
      message: 'Leaderboard fetched successfully',
      data: {
        challengeLeaderboard: challengeLeaderboard,
        weekLeaderboard: weekLeaderboardWithImages.slice(0, 3),
        challenge: {
          id: challenge.id,
          category_id: challenge.category_id,
          is_weight_loss_challenge: isWeightLossChallenge,
        },
      },
    });
  } catch (error) {
    console.log(error);
    next(new AppError(error as Error, 500));
  }
};
