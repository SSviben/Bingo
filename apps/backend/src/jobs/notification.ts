import { CategoryPlan, ChallengeStatus } from "../interfaces";
import { getChallengesByStatuses, getCurrentBingoTask, getWeightTrackingCategoryIds } from "../services/database.service";
import { WEIGH_IN_PROMPT, postSystemMessage } from "../services/systemMessage.service";
import { getDayOfWeek, getTodayDayOfWeek } from "../utils/date";

const AUTO_ROLLOVER_REMINDER =
  "Your challenge rolls into a new week tomorrow! Your bingo card will carry over, or your host can mix things up for the next round if you'd like a change.";

export const sendNotificationForWeighIn = async () => {
  try {
    const todayDayOfWeek = getTodayDayOfWeek();

    const allActiveChallenges = await getChallengesByStatuses([ChallengeStatus.ACTIVE]);
    const weightTrackingCategoryIds = await getWeightTrackingCategoryIds();

    const activeChallenges = allActiveChallenges.filter(
      (challenge) =>
        challenge.starting_day_of_week === todayDayOfWeek &&
        weightTrackingCategoryIds.has(challenge.category_id) &&
        challenge.plan === CategoryPlan.PRO
    );

    for (const challenge of activeChallenges) {
      const currentBingoTask = await getCurrentBingoTask(challenge.id);
      if (!currentBingoTask) {
        continue;
      }

      await postSystemMessage(challenge.id, WEIGH_IN_PROMPT);
    }
  } catch (error) {
    console.error('Failed to send notification:', error);
  }
};

const COMPLETION_MESSAGES = [
  (title: string) => `🎉 That's a wrap! The ${title} is complete – amazing effort everyone! Check out the leaderboard to see how you placed.`,
  (_title: string) => `👏 Challenge complete! You showed up, stayed consistent, and made it count. Head to the leaderboard for final results!`,
  (title: string) => `🔥 Boom! The ${title} has officially finished. Time to celebrate your wins and see the final standings!`,
];

export const sendChallengeCompletionMessage = async (challengeId: string, challengeTitle: string) => {
  try {
    const index = Math.floor(Math.random() * COMPLETION_MESSAGES.length);
    const content = COMPLETION_MESSAGES[index]!(challengeTitle);

    await postSystemMessage(challengeId, content);
  } catch (error) {
    console.error('Failed to send challenge completion message:', error);
  }
};

export const sendAutoRolloverReminder = async () => {
  try {
    const tomorrowDayOfWeek = getDayOfWeek(1);

    const challenges = await getChallengesByStatuses([ChallengeStatus.ACTIVE, ChallengeStatus.PENDING, ChallengeStatus.INACTIVE]);

    // Filter to challenges that roll over tomorrow and are not on their final week
    const rollingOverTomorrow = await Promise.all(
      challenges.map(async (challenge) => {
        if (challenge.starting_day_of_week !== tomorrowDayOfWeek) return null;
        const currentBingoTask = await getCurrentBingoTask(challenge.id);
        if ((currentBingoTask?.week_number ?? 0) >= challenge.duration) return null;
        return challenge;
      })
    );

    const qualifyingChallenges = rollingOverTomorrow.filter(Boolean);

    await Promise.all(
      qualifyingChallenges.map(async (challenge) =>
        postSystemMessage(challenge!.id, AUTO_ROLLOVER_REMINDER)
      )
    );
  } catch (error) {
    console.error('Failed to send auto-rollover reminder:', error);
  }
};
